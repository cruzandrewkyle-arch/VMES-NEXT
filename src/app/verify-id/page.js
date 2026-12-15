'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { uploadIdVerification } from '@/lib/id-verification'
import '@/styles/auth.css'

export default function VerifyIdPage() {
  const router = useRouter()
  const [supabase] = useState(() => createClient())
  const [userId, setUserId] = useState('')
  const [document, setDocument] = useState(null)
  const [photo, setPhoto] = useState(null)
  const [preview, setPreview] = useState('')
  const previewUrl = useRef('')
  const [consent, setConsent] = useState(false)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let active = true
    async function loadVerification() {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError || !user) {
        router.replace('/login')
        return
      }

      const { data, error } = await supabase
        .from('id_verification_documents')
        .select('status, storage_path, uploaded_at, expires_at')
        .eq('user_id', user.id)
        .maybeSingle()

      if (!active) return
      if (error) {
        console.error('Could not load ID review status:', error.message)
        setErrorMessage('We could not load your ID review status. Please try again or contact the canteen.')
      } else {
        setUserId(user.id)
        setDocument(data)
      }
      setLoading(false)
    }

    loadVerification()
    return () => { active = false }
  }, [router, supabase])

  useEffect(() => {
    return () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    }
  }, [])

  const canReplace = !document
    || document.status === 'rejected'
    || (document.status !== 'approved' && new Date(document.expires_at) <= new Date())

  async function onSubmit(event) {
    event.preventDefault()
    setErrorMessage('')
    setMessage('')
    if (!photo || !consent || !canReplace) return

    setUploading(true)
    const result = await uploadIdVerification(supabase, userId, photo)
    setUploading(false)
    if (result.error) {
      setErrorMessage(result.error)
      return
    }

    setDocument({
      status: 'pending',
      uploaded_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    })
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = ''
    setPreview('')
    setPhoto(null)
    setConsent(false)
    setMessage('Your ID photo was submitted securely for VMES staff review.')
  }

  if (loading) {
    return <main className="auth-page"><div className="auth-card"><section className="auth-form">Loading ID review status...</section></div></main>
  }

  return (
    <div className="auth-page">
      <main className="auth-card verify-id-card">
        <section className="auth-form">
          <Link className="back-home" href="/">&larr; Back to home</Link>
          <h1>Verify your DLSAU ID</h1>
          <p className="sub">Upload your DLSAU school ID for private review by authorized VMES staff.</p>

          {errorMessage && <div className="alert alert-error" role="alert">{errorMessage}</div>}
          {message && <div className="alert alert-success" role="status">{message}</div>}

          {document?.status === 'approved' && (
            <div className="alert alert-success">Your ID has been reviewed and approved.</div>
          )}
          {document?.status === 'pending' && canReplace === false && (
            <div className="alert alert-success">Your ID is awaiting VMES staff review. You can browse the menu, but you can place orders only after an admin approves your ID.</div>
          )}
          {document?.status === 'rejected' && (
            <div className="alert alert-error">Your ID could not be verified. Upload a clear photo of your DLSAU ID to request another review.</div>
          )}
          {(document?.status === 'expired'
            || (document?.status === 'pending' && new Date(document.expires_at) <= new Date())) && (
            <div className="alert alert-error">Your pending ID submission expired and its photo was deleted. Upload a new clear photo to request review.</div>
          )}
          {document && canReplace === false && <p className="sub">Your ID image is private and automatically deleted 30 days after upload. The review status remains on your account.</p>}

          {canReplace && (
            <form onSubmit={onSubmit}>
              <div className="id-scan">
                <label htmlFor="verification-image">Take a photo or choose your DLSAU ID</label>
                <p>Use a clear, well-lit photo showing the whole ID. JPG, PNG, or WebP, up to 8 MB. Stored privately for VMES review and deleted after 30 days.</p>
                <input
                  type="file"
                  id="verification-image"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={(event) => {
                    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
                    const file = event.target.files?.[0] || null
                    previewUrl.current = file ? URL.createObjectURL(file) : ''
                    setPreview(previewUrl.current)
                    setPhoto(file)
                    setErrorMessage('')
                  }}
                  disabled={uploading}
                />
                {preview && (
                  <div className="id-image-preview">
                    <span>Photo preview</span>
                    <img src={preview} alt="Preview of the selected DLSAU ID photo" />
                    <small>{photo.name}</small>
                  </div>
                )}
                <label className="id-consent">
                  <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                  <span>I consent to secure processing of this ID image for account review. Authorized VMES staff can view it, and it will be deleted after 30 days.</span>
                </label>
                <button className="btn btn-primary btn-block" type="submit" disabled={!photo || !consent || uploading}>
                  {uploading ? 'Uploading securely...' : 'Submit ID for review'}
                </button>
              </div>
            </form>
          )}

          <p className="sub">Need help? Visit the VMES Canteen to verify your ID or create an account.</p>
          <button type="button" className="btn-scan" onClick={async () => {
            await supabase.auth.signOut()
            router.replace('/login')
          }}>Log out</button>
        </section>
      </main>
    </div>
  )
}
