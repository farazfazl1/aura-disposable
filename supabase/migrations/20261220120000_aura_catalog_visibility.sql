begin;

-- Inactive products used to be hidden and could be saved before completing
-- their public fields. Keep any incomplete records as drafts.
update public.aura_catalog_products
set status = 'draft'
where status = 'inactive' and (
  coalesce(btrim(body->>'description'), '') = ''
  or coalesce(body->>'listingImage', '') = ''
  or jsonb_array_length(body->'formats') = 0
  or (jsonb_array_length(body->'colors') = 0 and coalesce(body->>'heroImage', '') = '')
  or exists (
    select 1 from jsonb_array_elements(body->'colors') color
    where coalesce(color->>'image', '') = ''
  )
);

alter policy "catalog published read" on public.aura_catalog_products
  using (status in ('active', 'inactive') or (select auth.jwt())->'app_metadata'->>'role' = 'admin');

alter policy "catalog media published read" on storage.objects
  using (
    bucket_id = 'aura-product-media' and (
      (select auth.jwt())->'app_metadata'->>'role' = 'admin' or exists (
        select 1 from public.aura_catalog_products product
        where product.status in ('active', 'inactive') and (
          product.body->>'listingImage' = '/api/catalog/media/' || storage.objects.name
          or product.body->>'heroImage' = '/api/catalog/media/' || storage.objects.name
          or exists (select 1 from jsonb_array_elements(product.body->'colors') color
            where color->>'image' = '/api/catalog/media/' || storage.objects.name)
        )
      )
    )
  );

-- 'archived' is the recoverable soft-delete state. The existing update policy
-- and revision/audit trigger handle hiding and restoring products.
commit;
