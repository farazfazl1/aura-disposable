begin;

create table public.aura_store_settings (
  id smallint primary key check (id = 1),
  minimum_order_quantity integer not null check (minimum_order_quantity between 1 and 1000),
  revision integer not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now()
);

insert into public.aura_store_settings (id, minimum_order_quantity) values (1, 6);

alter table public.aura_store_settings enable row level security;
revoke all on public.aura_store_settings from anon, authenticated;
grant select on public.aura_store_settings to anon, authenticated, service_role;
grant update (minimum_order_quantity) on public.aura_store_settings to authenticated;

create policy "store settings read" on public.aura_store_settings for select using (true);
create policy "store settings admin update" on public.aura_store_settings
  for update to authenticated using ((select auth.jwt())->'app_metadata'->>'role' = 'admin')
  with check ((select auth.jwt())->'app_metadata'->>'role' = 'admin');

create function public.aura_store_settings_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;

create trigger aura_store_settings_revision before update on public.aura_store_settings
  for each row execute function public.aura_store_settings_revision();

commit;
