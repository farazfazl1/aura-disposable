begin;

create table public.aura_catalog_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug <> 'sample'),
  status text not null check (status in ('draft','active','inactive','archived')),
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (coalesce(length(body->>'name'), 0) between 1 and 100),
  check (coalesce(body->>'type','') in ('indica','sativa','hybrid')),
  check (coalesce((body->>'priceCents')::integer, 0) between 1 and 10000000),
  check (body->>'discountPercent' is null or (body->>'discountPercent')::numeric between 0 and 100),
  check (coalesce(jsonb_typeof(body->'formats'), '') = 'array'),
  check (coalesce(jsonb_typeof(body->'colors'), '') = 'array')
);

create index aura_catalog_status_created_idx on public.aura_catalog_products(status, created_at, id);

create table public.aura_catalog_audit (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.aura_catalog_products(id),
  actor uuid,
  changed_at timestamptz not null default now(),
  before_record jsonb,
  after_record jsonb not null
);

alter table public.aura_catalog_products enable row level security;
alter table public.aura_catalog_audit enable row level security;
revoke all on public.aura_catalog_products, public.aura_catalog_audit from anon, authenticated;
grant select on public.aura_catalog_products to anon, authenticated;
grant insert, update on public.aura_catalog_products to authenticated;
grant select on public.aura_catalog_audit to authenticated;
grant select on public.aura_catalog_products to service_role;

create policy "catalog published read" on public.aura_catalog_products
  for select using (status = 'active' or (select auth.jwt())->'app_metadata'->>'role' = 'admin');
create policy "catalog admin insert" on public.aura_catalog_products
  for insert to authenticated with check ((select auth.jwt())->'app_metadata'->>'role' = 'admin');
create policy "catalog admin update" on public.aura_catalog_products
  for update to authenticated using ((select auth.jwt())->'app_metadata'->>'role' = 'admin')
  with check ((select auth.jwt())->'app_metadata'->>'role' = 'admin');
create policy "catalog admin audit read" on public.aura_catalog_audit
  for select to authenticated using ((select auth.jwt())->'app_metadata'->>'role' = 'admin');

create function public.aura_catalog_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.slug <> old.slug then
    raise exception 'Product identity and slug are immutable';
  end if;
  new.revision := old.revision + 1;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;
create trigger aura_catalog_revision before update on public.aura_catalog_products
  for each row execute function public.aura_catalog_revision();

create function public.aura_catalog_record_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.aura_catalog_audit(product_id, actor, before_record, after_record)
    values (new.id, auth.uid(), case when tg_op = 'UPDATE' then to_jsonb(old) else null end, to_jsonb(new));
  return new;
end;
$$;
revoke execute on function public.aura_catalog_record_change() from public, anon, authenticated;
create trigger aura_catalog_record_change after insert or update on public.aura_catalog_products
  for each row execute function public.aura_catalog_record_change();

create table public.aura_catalog_media (
  key text primary key check (key ~ '^[a-f0-9-]{36}\.(jpg|png|webp)$'),
  name text not null,
  kind text not null check (kind in ('listing','hero')),
  mime text not null check (mime in ('image/jpeg','image/png','image/webp')),
  width integer not null check (width between 1 and 5000),
  height integer not null check (height between 1 and 5000),
  created_at timestamptz not null default now()
);
alter table public.aura_catalog_media enable row level security;
revoke all on public.aura_catalog_media from anon, authenticated;
grant select, insert on public.aura_catalog_media to authenticated;
create policy "catalog admin media read" on public.aura_catalog_media
  for select to authenticated using ((select auth.jwt())->'app_metadata'->>'role' = 'admin');
create policy "catalog admin media insert" on public.aura_catalog_media
  for insert to authenticated with check ((select auth.jwt())->'app_metadata'->>'role' = 'admin');

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('aura-product-media','aura-product-media',false,4194304,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "catalog media published read" on storage.objects for select
using (
  bucket_id = 'aura-product-media' and (
    (select auth.jwt())->'app_metadata'->>'role' = 'admin' or exists (
      select 1 from public.aura_catalog_products product where product.status = 'active'
      and (
        product.body->>'listingImage' = '/api/catalog/media/' || storage.objects.name
        or product.body->>'heroImage' = '/api/catalog/media/' || storage.objects.name
        or exists (select 1 from jsonb_array_elements(product.body->'colors') color
          where color->>'image' = '/api/catalog/media/' || storage.objects.name)
      )
    )
  )
);
create policy "catalog media admin upload" on storage.objects for insert to authenticated
with check (bucket_id = 'aura-product-media' and (select auth.jwt())->'app_metadata'->>'role' = 'admin');
-- The admin route may clean up an unfinished upload, but never replaces a referenced file.
create policy "catalog media admin orphan cleanup" on storage.objects for delete to authenticated
using (
  bucket_id = 'aura-product-media' and (select auth.jwt())->'app_metadata'->>'role' = 'admin'
  and not exists (select 1 from public.aura_catalog_media media where media.key = storage.objects.name)
);

-- Preserve the existing purchase_requests grants and INSERT policy. Storefronts
-- loaded before this migration can still submit orders during the rollout.
-- The new storefront validates manual orders through the Edge Function.

-- Seed rows are inserted below in the same migration.

insert into public.aura_catalog_products(id, slug, status, body) values
  ('00000000-0000-4000-8000-000000000001', 'sweet-island', 'active', '{"name":"Sweet Island","type":"sativa","description":"Elevate your session with Sweet Island - a vibrant sativa profile infused with lush tropical sweetness and classic skunk depth. Bright fruit layers meet crisp herbal undertones, delivering a clean cerebral lift and an effortlessly happy vibe. Designed for daytime momentum, creativity, and social flow.","taste":["Coconut","Guava","Mango","Pineapple"],"effects":["Creative Energy","Uplifted","Happy","Focused"],"terpenes":["Limonene","Pinene","Myrcene"],"priceCents":4000,"discountPercent":null,"listingImage":"/images/listing/sweet-island.webp","heroImage":"/images/cutouts/sweet-island.png","formats":[{"value":"1ml","enabled":false},{"value":"2ml","enabled":true}],"colors":[]}'::jsonb),
  ('00000000-0000-4000-8000-000000000002', 'blue-dream', 'active', '{"name":"Blue Dream","type":"sativa","description":"Blue Dream is a vibrant berry-forward strain profile inspired by the classic fusion of Blueberry and Haze. Juicy blueberry sweetness opens the experience, layered with subtle citrus brightness and fresh pine undertones. Smooth on the inhale and clean on the finish — designed for daytime creativity, mental clarity, and an elevated social rhythm.","taste":["Sweet Blueberry"],"effects":["Creative","Energy","Focus","Uplift"],"terpenes":["Limonene","Pinene","Myrcene","Ocimene"],"priceCents":4000,"discountPercent":null,"listingImage":"/images/listing/blue-dream.webp","heroImage":"/images/cutouts/blue-dream-full.png","formats":[{"value":"1ml","enabled":false},{"value":"2ml","enabled":true}],"colors":[]}'::jsonb),
  ('00000000-0000-4000-8000-000000000003', 'og', 'active', '{"name":"OG","type":"indica","description":"OG is a rich, dessert-inspired indica profile blending sweet berry notes with nostalgic bubble gum and smooth earthy depth. Creamy on the inhale and grounding on the finish, this strain is crafted for evening wind-down, body ease, and tranquil rest.","taste":["Berry","Bubble Gum","Earthy"],"effects":["Calm","Rest","Deep Relaxation"],"terpenes":[],"priceCents":4000,"discountPercent":null,"listingImage":"/images/listing/og.webp","heroImage":"/images/cutouts/og.png","formats":[{"value":"1ml","enabled":true},{"value":"2ml","enabled":false}],"colors":[]}'::jsonb),
  ('00000000-0000-4000-8000-000000000004', 'og-mint', 'active', '{"name":"OG Mint","type":"indica","description":"OG Mint is a cool, earthy indica profile layered with crisp mint and classic OG depth. Smooth on the inhale with a refreshing herbal finish, this strain settles into a soothing full-body calm. Crafted for evening wind-down, quiet moments, and deep restorative rest.","taste":["Cool Mint","Earthy OG","Pine"],"effects":["Deep Relaxation","Body Calm","Restful"],"terpenes":[],"priceCents":4000,"discountPercent":null,"listingImage":"/images/listing/og-mint.webp","heroImage":"/images/cutouts/og-mint.png","formats":[{"value":"1ml","enabled":false},{"value":"2ml","enabled":true}],"colors":[]}'::jsonb),
  ('00000000-0000-4000-8000-000000000005', 'persian-gold', 'active', '{"name":"Persian Gold","type":"sativa","description":"Persian Gold is a rare, spice-forward sativa profile inspired by the warmth and elegance of golden saffron threads. Delicate floral sweetness blends with subtle citrus brightness and a smooth herbal finish. Light on the body yet vibrant in the mind - crafted for daytime clarity, elevated mood, and creative momentum.","taste":["Exotic Spice","Floral","Sweet Citrus"],"effects":["Uplifted","Creative Energy","Focus","Euphoric"],"terpenes":[],"priceCents":4000,"discountPercent":null,"listingImage":"/images/listing/persian-gold.webp","heroImage":"/images/cutouts/persian-gold.png","formats":[{"value":"1ml","enabled":false},{"value":"2ml","enabled":true}],"colors":[]}'::jsonb),
  ('00000000-0000-4000-8000-000000000006', 'blueberry', 'active', '{"name":"Blueberry","type":"sativa","description":"Blueberry is a vibrant fruit-forward sativa bursting with juicy berry sweetness and a subtle citrus lift. Smooth and clean on the inhale, it delivers a bright cerebral buzz with steady focus and feel-good energy - perfect for daytime creativity and social flow.","taste":["Sweet Blueberry","Light Citrus"],"effects":["Uplifted","Creative Energy","Focus","Happy"],"terpenes":["Limonene","Pinene","Myrcene"],"priceCents":4000,"discountPercent":null,"listingImage":"/images/listing/blueberry.webp","heroImage":"/images/cutouts/blueberry.png","formats":[{"value":"1ml","enabled":false},{"value":"2ml","enabled":true}],"colors":[]}'::jsonb),
  ('00000000-0000-4000-8000-000000000007', 'jealousy', 'active', '{"name":"Jealousy","type":"hybrid","description":"Elevate your experience with Jealousy - a refined hybrid that blends earthy richness with vibrant fruit undertones. Designed for smooth mental uplift and relaxed body ease, this strain delivers social warmth, giggly euphoria, and effortless clarity.","taste":["Earthy","Fruity","Kush"],"effects":["Creative Boost","Euphoria","Talkative","Social Energy"],"terpenes":[],"priceCents":4000,"discountPercent":null,"listingImage":"/images/listing/jealousy.webp","heroImage":"/images/cutouts/jealousy.png","formats":[{"value":"1ml","enabled":false},{"value":"2ml","enabled":true}],"colors":[]}'::jsonb),
  ('00000000-0000-4000-8000-000000000008', 'laughing-buddha', 'active', '{"name":"Laughing Buddha","type":"sativa","description":"Step into a brighter state with Laughing Buddha - a vibrant sativa expression infused with earthy depth, light gassy character, and fresh pine clarity. Its balanced profile creates an energetic and uplifting headspace designed for daytime movement, positive mood, and sharp creative flow.","taste":["Earthy","Gas","Pine"],"effects":["Energetic","Uplifted","Euphoric","Focused"],"terpenes":[],"priceCents":4000,"discountPercent":null,"listingImage":"/images/listing/laughing-buddha.webp","heroImage":"/images/cutouts/laughing-buddha.png","formats":[{"value":"1ml","enabled":false},{"value":"2ml","enabled":true}],"colors":[{"id":"black","name":"Black","image":"/images/cutouts/laughing-buddha.png","swatch":"#1b1a19","enabledFormats":["1ml","2ml"]},{"id":"ivory","name":"Ivory","image":"/images/cutouts/laughing-buddha-ivory.png","swatch":"#e7e5da","enabledFormats":["1ml","2ml"]}]}'::jsonb)
on conflict (slug) do nothing;

commit;
