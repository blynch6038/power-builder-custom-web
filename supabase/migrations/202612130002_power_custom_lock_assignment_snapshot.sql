-- Membership roles are provisioned by the auth trigger; clients may read but cannot grant access or change roles.
drop policy if exists power_custom_owner_membership_manage on public.power_custom_memberships;
revoke insert, update, delete on public.power_custom_memberships from authenticated;
-- Assignments pin the plan JSON and version at assignment time. They cannot be edited in place.
drop policy if exists power_custom_assignments_update on public.power_custom_assignments;
revoke update on public.power_custom_assignments from authenticated;
create or replace function public.power_custom_protect_session_snapshot()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id <> old.user_id or new.assignment_id is distinct from old.assignment_id or new.workout_snapshot is distinct from old.workout_snapshot then
    raise exception 'Session ownership and workout prescription are immutable';
  end if;
  return new;
end;
$$;
revoke all on function public.power_custom_protect_session_snapshot() from public, anon, authenticated;
drop trigger if exists power_custom_session_snapshot_immutable on public.power_custom_sessions;
create trigger power_custom_session_snapshot_immutable before update on public.power_custom_sessions for each row execute function public.power_custom_protect_session_snapshot();
