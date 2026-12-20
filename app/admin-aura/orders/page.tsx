import OrdersPage from "@/components/admin/Orders"

export default function Page({ searchParams }: { searchParams: { status?: string } }) {
  return <OrdersPage key={searchParams.status ?? "all"} initialStatus={searchParams.status} />
}
