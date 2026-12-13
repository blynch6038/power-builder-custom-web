create schema if not exists power_custom_private;
revoke all on schema power_custom_private from public, anon;
grant usage on schema power_custom_private to authenticated;
alter function public.power_custom_is_owner() set schema power_custom_private;
