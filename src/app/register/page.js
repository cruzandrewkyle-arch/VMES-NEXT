'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import '@/styles/auth.css'

function strengthOf(v) {
  let score = 0
  if (v.length >= 8) score++
  if (/[A-Z]/.test(v) && /[a-z]/.test(v)) score++
  if (/\d/.test(v)) score++
  if (/[^A-Za-z0-9]/.test(v)) score++
  const levels = [
    { w: '0%', c: 'transparent', t: '' },
    { w: '25%', c: '#e5484d', t: 'Weak' },
    { w: '50%', c: '#ff9f1c', t: 'Fair' },
    { w: '75%', c: '#7bc96f', t: 'Good' },
    { w: '100%', c: '#0a6b3d', t: 'Strong' },
  ]
  return v ? levels[Math.max(score, 1)] : levels[0]
}

export default function RegisterPage() {
  const router = useRouter()
  const [form, setForm] = useState({
    fullname: '', idnumber: '', email: '', type: 'Student',
    password: '', confirm: '', terms: false,
  })
  const [show, setShow] = useState({ password: false, confirm: false })
  const [invalid, setInvalid] = useState({})
  const [serverError, setServerError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const strength = strengthOf(form.password)

  async function onSubmit(e) {
    e.preventDefault()
    setServerError('')
    setInfo('')

    const bad = {
      fullname: form.fullname.trim().length < 2,
      idnumber: !/^\d{12}$/.test(form.idnumber),
      email: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()),
      password: form.password.length < 8,
      confirm: !form.confirm || form.confirm !== form.password,
      terms: !form.terms,
    }
    setInvalid(bad)
    if (Object.values(bad).some(Boolean)) return

    setLoading(true)
    const supabase = createClient()
    const { data, error } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        data: {
          full_name: form.fullname.trim(),
          id_number: form.idnumber,
          account_type: form.type,
        },
      },
    })
    setLoading(false)

    if (error) {
      const msg = error.message.toLowerCase()
      if (msg.includes('already registered') || msg.includes('database error')) {
        setServerError('This email or ID number is already registered.')
      } else {
        setServerError('Something went wrong. Please try again.')
      }
      return
    }

    if (data.session) {
      router.push('/')
      router.refresh()
    } else {
      setInfo('Account created. Check your email to confirm it, then log in.')
    }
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
            <h2>Register for canteen meal reservations</h2>
            <p>Open to De La Salle Araneta University students, faculty, and staff. Reserve your meal, select a pickup time, and present your QR code at the canteen.</p>
          </div>
          <div className="auth-motto">For God and Country</div>
        </aside>

        <main className="auth-form">
          <Link className="back-home" href="/">&larr; Back to home</Link>
          <img className="mobile-logo" src="/logo.png" alt="De La Salle Araneta University seal" />
          <h1>Create your account</h1>
          <p className="sub">Complete the form below to register.</p>

          {serverError && <div className="alert alert-error">{serverError}</div>}
          {info && <div className="alert alert-success">{info}</div>}

          <form onSubmit={onSubmit} noValidate>
            <div className={`field${invalid.fullname ? ' invalid' : ''}`}>
              <label htmlFor="fullname">Full name</label>
              <input type="text" id="fullname" placeholder="Juan Dela Cruz"
                value={form.fullname} onChange={(e) => set('fullname', e.target.value)} />
              <div className="error">Please enter your full name.</div>
            </div>

            <div className={`field${invalid.idnumber ? ' invalid' : ''}`}>
              <label htmlFor="idnumber">ID number</label>
              <input type="text" id="idnumber" placeholder="202400000221"
                inputMode="numeric" maxLength={12} autoComplete="off"
                value={form.idnumber}
                onChange={(e) => set('idnumber', e.target.value.replace(/\D/g, '').slice(0, 12))} />
              <div className="error">ID number must be exactly 12 digits (e.g. 202400000221).</div>
            </div>

            <div className="two-col">
              <div className={`field${invalid.email ? ' invalid' : ''}`}>
                <label htmlFor="email">Email address</label>
                <input type="email" id="email" placeholder="name@dlsau.edu.ph"
                  value={form.email} onChange={(e) => set('email', e.target.value)} />
                <div className="error">Enter a valid email address.</div>
              </div>
              <div className="field">
                <label htmlFor="type">Account type</label>
                <select id="type" value={form.type} onChange={(e) => set('type', e.target.value)}>
                  <option>Student</option>
                  <option>Faculty</option>
                  <option>Staff</option>
                </select>
              </div>
            </div>

            <div className={`field${invalid.password ? ' invalid' : ''}`}>
              <label htmlFor="password">Password</label>
              <div className="pw-wrap">
                <input type={show.password ? 'text' : 'password'} id="password"
                  placeholder="At least 8 characters"
                  value={form.password} onChange={(e) => set('password', e.target.value)} />
                <button type="button" className="pw-toggle"
                  onClick={() => setShow((s) => ({ ...s, password: !s.password }))}>
                  {show.password ? 'Hide' : 'Show'}
                </button>
              </div>
              <div className="strength">
                <span style={{ width: strength.w, background: strength.c }} />
              </div>
              <div className="strength-text">{strength.t}</div>
              <div className="error">Password must be at least 8 characters.</div>
            </div>

            <div className={`field${invalid.confirm ? ' invalid' : ''}`}>
              <label htmlFor="confirm">Confirm password</label>
              <div className="pw-wrap">
                <input type={show.confirm ? 'text' : 'password'} id="confirm"
                  placeholder="Re-enter your password"
                  value={form.confirm} onChange={(e) => set('confirm', e.target.value)} />
                <button type="button" className="pw-toggle"
                  onClick={() => setShow((s) => ({ ...s, confirm: !s.confirm }))}>
                  {show.confirm ? 'Hide' : 'Show'}
                </button>
              </div>
              <div className="error">Passwords do not match.</div>
            </div>

            <div className={`field${invalid.terms ? ' invalid' : ''}`}>
              <label className="terms">
                <input type="checkbox" checked={form.terms}
                  onChange={(e) => set('terms', e.target.checked)} />
                <span>I agree to the terms of use and privacy policy of VMES.</span>
              </label>
              <div className="error">You must agree to continue.</div>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? 'Creating account...' : 'Register'}
            </button>

            <p className="sub" style={{ marginTop: 16 }}>
              Already have an account? <Link href="/login">Log in</Link>
            </p>
          </form>
        </main>
      </div>
    </div>
  )
}