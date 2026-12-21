import Products from "@/components/admin/Products"

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams
  return <Products key={status ?? "all"} initialStatus={status} />
}
