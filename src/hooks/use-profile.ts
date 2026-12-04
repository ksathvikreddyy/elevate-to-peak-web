import { useQuery } from '@tanstack/react-query'

import { createClient } from '@/lib/client'

/** The signed-in user's row in public.profiles (created by a database trigger on sign-up). */
export function useProfile(authUserId: string | undefined) {
  return useQuery({
    queryKey: ['profile', authUserId],
    enabled: !!authUserId,
    queryFn: async () => {
      const { data, error } = await createClient()
        .from('profiles')
        .select('id, name, email, role')
        .eq('auth_user_id', authUserId!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}
