begin;

-- Apply after the storefront uses verify_aura_product_code(). Keep code
-- management available to the existing application administrators.
alter policy "allow public read" on public.product_codes
  to authenticated
  using ((select auth.jwt())->'app_metadata'->>'role' = 'admin');

alter policy "allow admin insert" on public.product_codes
  with check ((select auth.jwt())->'app_metadata'->>'role' = 'admin');

alter policy "allow admin update" on public.product_codes
  using ((select auth.jwt())->'app_metadata'->>'role' = 'admin')
  with check ((select auth.jwt())->'app_metadata'->>'role' = 'admin');

alter policy "allow admin delete" on public.product_codes
  using ((select auth.jwt())->'app_metadata'->>'role' = 'admin');

revoke all on table public.product_codes from public, anon;
revoke truncate, references, trigger on table public.product_codes from authenticated;

commit;
