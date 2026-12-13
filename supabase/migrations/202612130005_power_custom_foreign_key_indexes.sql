create index if not exists power_custom_workouts_owner_idx on public.power_custom_workouts(owner_id);
create index if not exists power_custom_plans_owner_idx on public.power_custom_plans(owner_id);
create index if not exists power_custom_assignments_plan_version_idx on public.power_custom_assignments(plan_id, plan_version);
create index if not exists power_custom_assignments_assigner_idx on public.power_custom_assignments(assigned_by);
