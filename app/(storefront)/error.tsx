"use client"

import { Button } from "@/components/ui/button"

export default function StorefrontError({ reset }: { reset: () => void }) {
  return <main className="grid min-h-screen place-items-center px-6 text-center">
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">The store is temporarily unavailable.</h1>
      <p className="text-sm text-muted-foreground">Please try loading the catalog again.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  </main>
}
