import Products from "@/components/admin/Products"

export default function Page({ searchParams }: { searchParams: { status?: string } }) {
  return <Products key={searchParams.status ?? "all"} initialStatus={searchParams.status} />
}
