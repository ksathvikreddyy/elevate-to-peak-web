import type { ReactNode } from 'react'
import { Navigate } from 'react-router'

import { ModeToggle } from '@/components/mode-toggle'
import { useSession } from '@/hooks/use-session'

/** Centered layout for the sign-in and sign-up forms (as in the Supabase UI examples). */
export function AuthLayout({ children }: { children: ReactNode }) {
  const session = useSession()

  if (session === undefined) return null
  if (session) return <Navigate to="/dashboard" replace />

  return (
    <div className="relative flex min-h-svh w-full items-center justify-center bg-muted p-6 md:p-10">
      <div className="absolute top-4 right-4">
        <ModeToggle />
      </div>
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="text-center">
          <h1 className="text-xl font-semibold">Elevate to PEAK</h1>
          <p className="text-sm text-muted-foreground">SAS India revenue tracker</p>
        </div>
        {children}
      </div>
    </div>
  )
}
