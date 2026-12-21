import OrdersPage from "@/components/admin/Orders"

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams
  return <OrdersPage key={status ?? "all"} initialStatus={status} />
}
