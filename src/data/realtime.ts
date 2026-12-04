import { useEffect } from 'react'

import { createClient } from '@/lib/client'
import { queryClient } from '@/lib/query-client'

/** Which cached queries depend on which table (views join names from customers / profiles). */
const DEPENDENTS: Record<string, string[]> = {
  projects: ['projects', 'expenses'],
  customers: ['customers', 'projects', 'expenses'],
  profiles: ['profiles', 'projects', 'expenses', 'profile'],
  project_roles: ['roles', 'projects'],
  revenue_months: ['revenue'],
  fiscal_months: ['fiscal'],
  revenue_targets: ['targets'],
  expenses: ['expenses'],
  expense_attachments: ['attachments', 'expenses'],
  comments: ['comments'],
}

/** Live updates: refetch affected queries whenever anyone changes a table (Supabase Realtime). */
export function useRealtimeSync() {
  useEffect(() => {
    const supabase = createClient()
    const pending = new Set<string>()
    let timer: ReturnType<typeof setTimeout> | undefined
    const flush = () => {
      pending.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }))
      pending.clear()
    }
    const channel = supabase.channel('db-changes')
    for (const table of Object.keys(DEPENDENTS)) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
        DEPENDENTS[table].forEach((k) => pending.add(k))
        // Bulk saves send many events; refetch once they settle.
        clearTimeout(timer)
        timer = setTimeout(flush, 300)
      })
    }
    channel.subscribe()
    return () => {
      clearTimeout(timer)
      supabase.removeChannel(channel)
    }
  }, [])
}
