'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function LogoutButton({ className }) {
  const router = useRouter()
  const [error, setError] = useState('')

  async function logout() {
    const { error: signOutError } = await createClient().auth.signOut()
    if (signOutError) {
      console.error('Sign out failed:', signOutError.message)
      setError('Could not log out. Please try again.')
      return
    }
    setError('')
    router.replace('/login')
    router.refresh()
  }

  return (
    <>
      <button className={className} onClick={logout}>Log out</button>
      {error && <span role="alert">{error}</span>}
    </>
  )
}