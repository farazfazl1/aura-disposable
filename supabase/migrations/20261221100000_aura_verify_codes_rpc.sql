begin;

-- The storefront can verify one submitted code without permission to list the
-- table. Keep the underlying codes and the current verification state intact.
create function public.verify_aura_product_code(p_code text)
returns table (product_name text, image_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.product_name::text, c.image_url::text
  from public.product_codes as c
  where c.code = btrim(p_code)
    and length(btrim(p_code)) between 1 and 100
  limit 1;
$$;

revoke all on function public.verify_aura_product_code(text) from public, anon, authenticated;
grant execute on function public.verify_aura_product_code(text) to anon, authenticated, service_role;

commit;
