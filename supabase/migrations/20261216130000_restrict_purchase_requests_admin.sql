begin;

alter policy "allow admin read" on public.purchase_requests
  using ((select auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin');

alter policy "allow admin update" on public.purchase_requests
  using ((select auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin')
  with check ((select auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin');

alter policy "allow admin delete" on public.purchase_requests
  using ((select auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin');

alter policy "allow public insert" on public.purchase_requests
  with check (
    coalesce(status, 'pending') = 'pending'
    and paykings_order_id is null
    and paykings_transaction_id is null
  );

commit;
