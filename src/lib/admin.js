import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export const requireAdmin = cache(async function requireAdmin() {
  const supabase = await createClient()
  const { data, error: authError } = await supabase.auth.getClaims()

  if (authError) throw authError
  const userId = data?.claims?.sub
  if (typeof userId !== 'string') redirect('/login')
  const user = {
    id: userId,
    email: typeof data.claims.email === 'string' ? data.claims.email : '',
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, full_name, email, id_number, account_type, role, status, created_at')
    .eq('id', user.id)
    .single()

  if (profileError) throw profileError
  if (!profile || profile.status !== 'active') redirect('/login')
  if (profile.role !== 'admin') redirect('/')

  return { supabase, user, profile }
})
