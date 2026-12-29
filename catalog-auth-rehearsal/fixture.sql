\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database() <> 'pb_auth_fixture' THEN RAISE EXCEPTION 'Synthetic test only'; END IF; END $$;
-- Test-only schema mimics the public client contract. No production schema or data.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
 nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
CREATE TABLE public.members(user_id uuid PRIMARY KEY);
CREATE TABLE public.power_custom_memberships(user_id uuid PRIMARY KEY);
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.power_custom_memberships ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.members,public.power_custom_memberships TO authenticated;
CREATE POLICY fixture_member ON public.members FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
CREATE POLICY fixture_custom ON public.power_custom_memberships FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()));
CREATE TABLE public.pb_catalog_releases(release_id text PRIMARY KEY,contract_version integer,snapshot_sha256 text,counts jsonb,state text);
CREATE TABLE public.pb_catalog_channels(product text,platform text,enabled boolean,active_release text,min_contract integer,PRIMARY KEY(product,platform));
CREATE TABLE public.pb_catalog_exercises(release_id text,catalog_id text,name text,family text,category text,equipment text,primary_muscles jsonb,secondary_muscles jsonb,tracking text,load_basis text,distance_unit text,status text,reason text,PRIMARY KEY(release_id,catalog_id));
CREATE TABLE public.pb_catalog_aliases(release_id text,normalized_alias text,catalog_id text,PRIMARY KEY(release_id,normalized_alias));
CREATE TABLE public.pb_catalog_legacy_map(release_id text,product text,source_type text,external_key text,context text,catalog_id text,PRIMARY KEY(release_id,product,source_type,external_key,context));
CREATE TABLE public.pb_catalog_edges(release_id text,from_id text,to_id text,decision text,reason text,requires_prescription boolean,PRIMARY KEY(release_id,from_id,to_id));
DO $$ DECLARE t text; m text := '(exists(select 1 from public.members where user_id=(select auth.uid())) OR exists(select 1 from public.power_custom_memberships where user_id=(select auth.uid())))';
BEGIN
 FOREACH t IN ARRAY ARRAY['channels','releases','exercises','aliases','legacy_map','edges'] LOOP
  EXECUTE format('ALTER TABLE public.pb_catalog_%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.pb_catalog_%I FROM public,anon,authenticated,service_role',t);
  EXECUTE format('GRANT SELECT ON public.pb_catalog_%I TO authenticated',t);
  EXECUTE format('CREATE POLICY fixture_read ON public.pb_catalog_%I FOR SELECT TO authenticated USING (%s%s)',t,m,
   CASE WHEN t='channels' THEN '' WHEN t='releases' THEN ' AND state=''published''' ELSE format(' AND EXISTS(SELECT 1 FROM public.pb_catalog_releases r WHERE r.release_id=pb_catalog_%I.release_id AND r.state=''published'')',t) END);
 END LOOP;
END $$;
INSERT INTO public.pb_catalog_channels VALUES ('original','web',false,null,1),('original','ios',false,null,1),('custom','web',false,null,1),('custom','ios',false,null,1);
