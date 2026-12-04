import { createClient as createSupabaseClient } from '@supabase/supabase-js'

import type { Database } from '@/lib/database.types'

declare global {
  interface Window {
    /** Written by the container at start-up (public/config.js, docker/40-app-config.sh). */
    __APP_CONFIG__?: { supabaseUrl?: string; supabaseAnonKey?: string }
  }
}

// Container settings win over build-time VITE_ variables. An empty URL means "same address as the app":
// in production nginx forwards /auth, /rest, /storage and /realtime to Supabase.
const runtime = window.__APP_CONFIG__ ?? {}
const supabaseUrl = runtime.supabaseUrl || import.meta.env.VITE_SUPABASE_URL || window.location.origin
const supabaseKey = runtime.supabaseAnonKey || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// One shared client: separate clients would each keep their own auth session.
const supabase = createSupabaseClient<Database>(supabaseUrl, supabaseKey!)

export function createClient() {
  return supabase
}
