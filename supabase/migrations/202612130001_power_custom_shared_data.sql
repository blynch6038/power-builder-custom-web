create table if not exists public.power_custom_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'member' check (role in ('owner','member')),
  created_at timestamptz not null default now()
);

create table if not exists public.power_custom_workouts (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  definition jsonb not null,
  archived boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.power_custom_plans (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  version integer not null default 1 check (version > 0),
  definition jsonb not null,
  archived boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (id, version)
);

create table if not exists public.power_custom_assignments (
  id uuid primary key,
  plan_id uuid not null,
  plan_version integer not null,
  assigned_by uuid not null references auth.users(id),
  assigned_to uuid not null references auth.users(id),
  starts_on date not null,
  status text not null default 'active' check (status in ('active','completed','cancelled')),
  plan_snapshot jsonb not null,
  created_at timestamptz not null default now(),
  foreign key (plan_id, plan_version) references public.power_custom_plans(id, version),
  check (assigned_by <> assigned_to)
);

create table if not exists public.power_custom_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  assignment_id uuid references public.power_custom_assignments(id) on delete set null,
  workout_snapshot jsonb not null,
  results jsonb not null default '[]'::jsonb,
  notes text not null default '',
  status text not null default 'in_progress' check (status in ('in_progress','paused','completed','abandoned')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists power_custom_assignments_assignee_idx on public.power_custom_assignments(assigned_to, starts_on);
create index if not exists power_custom_sessions_assignment_idx on public.power_custom_sessions(assignment_id, started_at desc);
create index if not exists power_custom_sessions_user_idx on public.power_custom_sessions(user_id, started_at desc);

create or replace function public.power_custom_is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.power_custom_memberships m where m.user_id = auth.uid() and m.role = 'owner');
$$;
revoke all on function public.power_custom_is_owner() from public, anon;
grant execute on function public.power_custom_is_owner() to authenticated;

create or replace function public.power_custom_provision_member()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.power_custom_memberships(user_id, email, role)
  values (new.id, lower(new.email), case when lower(new.email) = 'brandon@lynchnetwork.com' then 'owner' else 'member' end)
  on conflict (user_id) do update set email = excluded.email;
  return new;
end;
$$;
revoke all on function public.power_custom_provision_member() from public, anon, authenticated;
drop trigger if exists power_custom_new_auth_user on auth.users;
create trigger power_custom_new_auth_user after insert on auth.users for each row execute function public.power_custom_provision_member();

insert into public.power_custom_memberships(user_id,email,role)
select id, lower(email), case when lower(email) = 'brandon@lynchnetwork.com' then 'owner' else 'member' end
from auth.users where lower(email) in ('brandon@lynchnetwork.com','cole@lynchnetwork.com')
on conflict (user_id) do update set email=excluded.email, role=excluded.role;

alter table public.power_custom_memberships enable row level security;
alter table public.power_custom_workouts enable row level security;
alter table public.power_custom_plans enable row level security;
alter table public.power_custom_assignments enable row level security;
alter table public.power_custom_sessions enable row level security;

drop policy if exists power_custom_membership_read on public.power_custom_memberships;
create policy power_custom_membership_read on public.power_custom_memberships for select to authenticated using (user_id = auth.uid() or public.power_custom_is_owner());
drop policy if exists power_custom_owner_membership_manage on public.power_custom_memberships;
create policy power_custom_owner_membership_manage on public.power_custom_memberships for all to authenticated using (public.power_custom_is_owner()) with check (public.power_custom_is_owner());

drop policy if exists power_custom_workouts_own on public.power_custom_workouts;
create policy power_custom_workouts_own on public.power_custom_workouts for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and exists(select 1 from public.power_custom_memberships m where m.user_id = auth.uid()));
drop policy if exists power_custom_plans_own on public.power_custom_plans;
create policy power_custom_plans_own on public.power_custom_plans for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and exists(select 1 from public.power_custom_memberships m where m.user_id = auth.uid()));

drop policy if exists power_custom_assignments_read on public.power_custom_assignments;
create policy power_custom_assignments_read on public.power_custom_assignments for select to authenticated using (assigned_to = auth.uid() or (public.power_custom_is_owner() and assigned_by = auth.uid()));
drop policy if exists power_custom_assignments_insert on public.power_custom_assignments;
create policy power_custom_assignments_insert on public.power_custom_assignments for insert to authenticated with check (public.power_custom_is_owner() and assigned_by = auth.uid() and exists(select 1 from public.power_custom_memberships m where m.user_id = assigned_to and m.role = 'member') and exists(select 1 from public.power_custom_plans p where p.id = plan_id and p.version = plan_version and p.owner_id = auth.uid()));
drop policy if exists power_custom_assignments_update on public.power_custom_assignments;
create policy power_custom_assignments_update on public.power_custom_assignments for update to authenticated using (public.power_custom_is_owner() and assigned_by = auth.uid()) with check (public.power_custom_is_owner() and assigned_by = auth.uid() and exists(select 1 from public.power_custom_memberships m where m.user_id = assigned_to and m.role = 'member'));
drop policy if exists power_custom_assignments_delete on public.power_custom_assignments;
create policy power_custom_assignments_delete on public.power_custom_assignments for delete to authenticated using (public.power_custom_is_owner() and assigned_by = auth.uid());

drop policy if exists power_custom_sessions_read on public.power_custom_sessions;
create policy power_custom_sessions_read on public.power_custom_sessions for select to authenticated using (user_id = auth.uid() or (assignment_id is not null and exists(select 1 from public.power_custom_assignments a where a.id = assignment_id and a.assigned_by = auth.uid())));
drop policy if exists power_custom_sessions_insert on public.power_custom_sessions;
create policy power_custom_sessions_insert on public.power_custom_sessions for insert to authenticated with check (user_id = auth.uid() and exists(select 1 from public.power_custom_memberships m where m.user_id = auth.uid()) and (assignment_id is null or exists(select 1 from public.power_custom_assignments a where a.id = assignment_id and a.assigned_to = auth.uid())));
drop policy if exists power_custom_sessions_update on public.power_custom_sessions;
create policy power_custom_sessions_update on public.power_custom_sessions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and (assignment_id is null or exists(select 1 from public.power_custom_assignments a where a.id = assignment_id and a.assigned_to = auth.uid())));
drop policy if exists power_custom_sessions_delete on public.power_custom_sessions;
create policy power_custom_sessions_delete on public.power_custom_sessions for delete to authenticated using (user_id = auth.uid());

grant select on public.power_custom_memberships to authenticated;
grant insert, update, delete on public.power_custom_memberships to authenticated;
grant select, insert, update, delete on public.power_custom_workouts, public.power_custom_plans, public.power_custom_assignments, public.power_custom_sessions to authenticated;
