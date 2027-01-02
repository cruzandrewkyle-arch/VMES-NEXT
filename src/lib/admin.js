import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export const requireAdmin = cache(async function requireAdmin() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError) throw authError
  if (!user) redirect('/login')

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
