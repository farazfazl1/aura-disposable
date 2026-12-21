-- Integration regression test. Run with psql from the repository root against
-- an empty, disposable PostgreSQL database. Never run this against a deployed project.
\set ON_ERROR_STOP on
do $$ begin
  if to_regclass('public.product_codes') is not null or exists(select from pg_roles where rolname in ('anon','authenticated','service_role')) then
    raise exception 'This test requires an empty disposable database';
  end if;
end $$;
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.jwt() to anon, authenticated;
create table public.product_codes(code text primary key, product_name text, image_url text, is_verified boolean default false);
alter table public.product_codes enable row level security;
grant all on public.product_codes to anon, authenticated, service_role;
create policy "allow public read" on public.product_codes for select using (true);
create policy "allow admin insert" on public.product_codes for insert to authenticated with check (true);
create policy "allow admin update" on public.product_codes for update to authenticated using (true);
create policy "allow admin delete" on public.product_codes for delete to authenticated using (true);
insert into public.product_codes values ('AURA-QA-ONE','Fixture one','/one.png',false),('AURA-QA-TWO','Fixture two',null,true);
set role anon;
do $$ begin if (select count(*) from public.product_codes) <> 2 then raise exception 'Fixture fails to reproduce public listing'; end if; end $$;
reset role;
\i supabase/migrations/20261221100000_aura_verify_codes_rpc.sql
set role anon;
do $$ begin
  if (select count(*) from public.verify_aura_product_code(' AURA-QA-ONE ')) <> 1 then raise exception 'Valid code missing'; end if;
  if (select product_name from public.verify_aura_product_code('AURA-QA-TWO')) <> 'Fixture two' then raise exception 'Wrong verification result'; end if;
  if exists(select from public.verify_aura_product_code('AURA-QA-NOT-SET')) or exists(select from public.verify_aura_product_code('%')) or exists(select from public.verify_aura_product_code('')) or exists(select from public.verify_aura_product_code(null)) then raise exception 'Invalid verification unexpectedly returned rows'; end if;
end $$;
reset role;
\i supabase/migrations/20261221100100_aura_restrict_verification_codes.sql
set role anon;
do $$ begin
  begin perform count(*) from public.product_codes; raise exception 'Anonymous direct read allowed'; exception when insufficient_privilege then null; end;
  if not exists(select from public.verify_aura_product_code('AURA-QA-ONE')) then raise exception 'RPC broken by closed table'; end if;
end $$;
reset role;
set request.jwt.claims='{"app_metadata":{"role":"customer"}}';
set role authenticated;
do $$ begin
  if exists(select from public.product_codes) then raise exception 'Non-admin read allowed'; end if;
  begin insert into public.product_codes(code,product_name) values ('NONADMIN','Blocked'); raise exception 'Non-admin insert allowed'; exception when insufficient_privilege then null; end;
  update public.product_codes set product_name='Tampered'; if found then raise exception 'Non-admin update allowed'; end if;
  delete from public.product_codes; if found then raise exception 'Non-admin removal allowed'; end if;
  if not exists(select from public.verify_aura_product_code('AURA-QA-TWO')) then raise exception 'Authenticated verification broken'; end if;
end $$;
reset role;
set request.jwt.claims='{"app_metadata":{"role":"admin"}}';
set role authenticated;
do $$ begin
  if (select count(*) from public.product_codes) <> 2 then raise exception 'Admin access lost'; end if;
  insert into public.product_codes(code,product_name) values ('QA-ADMIN','Admin fixture');
  update public.product_codes set product_name='Updated admin fixture' where code='QA-ADMIN'; if not found then raise exception 'Admin update blocked'; end if;
  delete from public.product_codes where code='QA-ADMIN'; if not found then raise exception 'Admin removal blocked'; end if;
end $$;
reset role;
do $$ begin if (select count(*) from public.product_codes) <> 2 or not exists(select 1 from public.product_codes where code='AURA-QA-TWO' and is_verified) then raise exception 'Existing data changed'; end if; end $$;
\echo PASS: exact-code RPC, invalid-code rejection, no anonymous enumeration, non-admin writes blocked, admin code management and original rows preserved
