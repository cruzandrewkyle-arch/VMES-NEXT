'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import '@/styles/auth.css'

export default function LoginPage() {
  const router = useRouter()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function onSubmit(e) {
    e.preventDefault()
    setError('')

    if (!login.trim() || !password) {
      setError('Please enter your email or ID number and password.')
      return
    }

    setLoading(true)
    const supabase = createClient()
    const wrong = 'Incorrect email/ID number or password.'

    const loginValue = login.trim()
    let email = loginValue

    // ID-number login requires the lookup function; email login does not.
    if (!loginValue.includes('@')) {
      const { data, error: lookupError } = await supabase.rpc('email_for_login', { p_login: loginValue })
      if (lookupError) {
        setLoading(false)
        setError('ID-number login is unavailable. Please sign in with your email.')
        return
      }
      email = data
    }

    if (!email) {
      setLoading(false)
      setError(wrong)
      return
    }

    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password })
    if (signInError) {
      setLoading(false)
      setError(wrong)
      return
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('status, role')
      .eq('id', data.user.id)
      .single()

    if (profileError || !profile) {
      await supabase.auth.signOut()
      setLoading(false)
      setError('We could not load your account permissions. Please try again or contact an administrator.')
      return
    }

    if (profile?.status !== 'active') {
      await supabase.auth.signOut()
      setLoading(false)
      setError('This account is inactive. Please contact the canteen manager.')
      return
    }

    if (profile.role !== 'admin') {
      const { data: idDocument, error: documentError } = await supabase
        .from('id_verification_documents')
        .select('status, expires_at')
        .eq('user_id', data.user.id)
        .maybeSingle()

      if (documentError) {
        await supabase.auth.signOut()
        setLoading(false)
        setError('We could not load your ID verification status. Please try again or contact the canteen.')
        return
      }

      if (!idDocument
        || idDocument.status === 'rejected'
        || idDocument.status === 'expired'
        || (idDocument.status !== 'approved' && new Date(idDocument.expires_at) <= new Date())) {
        router.push('/verify-id')
        router.refresh()
        return
      }
    }

    router.push(profile.role === 'admin' ? '/admin' : '/')
    router.refresh()
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <aside className="auth-side">
          <Link className="logo" href="/">
            <span className="logo-badge"><img src="/logo.png" alt="" /></span>
            <span className="logo-text">VMES<small>Canteen Reservation System</small></span>
          </Link>
          <div>
            <h2>Welcome back</h2>
            <p>Log in to reserve your meal, choose a pickup time, and get your QR code for the canteen.</p>
          </div>
          <div className="auth-motto">For God and Country</div>
        </aside>

        <main className="auth-form">
          <Link className="back-home" href="/">&larr; Back to home</Link>
          <img className="mobile-logo" src="/logo.png" alt="De La Salle Araneta University seal" />
          <h1>Log in</h1>
          <p className="sub">Enter your account details to continue.</p>

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={onSubmit}>
            <div className="field">
              <label htmlFor="login">Email or ID number</label>
              <input type="text" id="login" placeholder="name@dlsau.edu.ph or 202400000221"
                value={login} onChange={(e) => setLogin(e.target.value)} />
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <div className="pw-wrap">
                <input type={showPw ? 'text' : 'password'} id="password"
                  placeholder="Enter your password"
                  value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="pw-toggle" onClick={() => setShowPw((s) => !s)}>
                  {showPw ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? 'Logging in...' : 'Log in'}
            </button>

            <p className="sub" style={{ marginTop: 16 }}>
              No account yet? <Link href="/register">Register here</Link>
            </p>
          </form>
        </main>
      </div>
    </div>
  )
}