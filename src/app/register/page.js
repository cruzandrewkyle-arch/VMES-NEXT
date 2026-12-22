'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { uploadIdVerification } from '@/lib/id-verification'
import '@/styles/auth.css'

const scanFailureMessage = 'This appears to be a non-DLSAU ID or could not be read clearly. Please upload a clear DLSAU student, faculty, or staff ID. For assistance, visit the VMES Canteen.'

function editDistance(left, right) {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let i = 1; i <= left.length; i++) {
    let diagonal = row[0]
    row[0] = i
    for (let j = 1; j <= right.length; j++) {
      const above = row[j]
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        diagonal + (left[i - 1] === right[j - 1] ? 0 : 1),
      )
      diagonal = above
    }
  }
  return row[right.length]
}

function hasApproximateText(text, target, maxEdits) {
  for (let length = target.length - maxEdits; length <= target.length + maxEdits; length++) {
    for (let start = 0; start + length <= text.length; start++) {
      if (editDistance(text.slice(start, start + length), target) <= maxEdits) return true
    }
  }
  return false
}

function mostFrequent(values) {
  const counts = new Map()
  let selected = ''
  let selectedCount = 0
  for (const value of values) {
    const count = (counts.get(value) || 0) + 1
    counts.set(value, count)
    if (count > selectedCount) {
      selected = value
      selectedCount = count
    }
  }
  return selected
}

function isDlsauText(text) {
  const words = text.toLowerCase().match(/[a-z]+/g) || []
  const compact = words.join('')
  const exactAcronym = words.includes('dlsau')
  const approximateAcronym = words.some((word) => word.length === 5 && editDistance(word, 'dlsau') <= 1)
  const deLaSalle = hasApproximateText(compact, 'delasalle', 2)
  const araneta = words.some((word) => word === 'araneta' || (word.length >= 5 && editDistance(word, 'araneta') <= 2))
  const university = words.includes('university')
  return exactAcronym
    || (approximateAcronym && (deLaSalle || araneta || university))
    || (deLaSalle && araneta)
}

function isClearlyNonDlsauId(text) {
  return /\b(?:land transportation office|department of transportation|driver'?s license|passport|professional regulation commission|national id|philsys|philippine identification|social security system|postal identification|voter'?s identification|government service insurance system)\b/i.test(text)
}

function hasIdDocumentEvidence(text, details) {
  const hasIdentityNumber = /\d{5,}/.test(text)
  const hasAccountLabel = /\b(?:student|faculty|staff|teaching personnel|non[-\s]?teaching personnel|identification|id number)\b/i.test(text)
  const hasAcademicLabel = /\b(?:bachelor|college|course|degree)\b/i.test(text)
  return hasIdentityNumber || hasAccountLabel || (Boolean(details.fullname) && hasAcademicLabel)
}

function makeOcrCanvas(image, threshold = false) {
  const maxDimension = Math.max(image.naturalWidth, image.naturalHeight)
  const scale = Math.min(3, 2400 / maxDimension)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = canvas.getContext('2d', { willReadFrequently: threshold })
  if (!context) throw new Error('Could not prepare image for ID recognition.')

  context.filter = 'grayscale(1) contrast(1.65) brightness(1.08)'
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)

  if (threshold) {
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
    const histogram = new Uint32Array(256)
    const pixelCount = imageData.data.length / 4
    for (let index = 0; index < imageData.data.length; index += 4) {
      histogram[imageData.data[index]]++
    }

    let totalIntensity = 0
    for (let value = 0; value < histogram.length; value++) {
      totalIntensity += value * histogram[value]
    }
    let backgroundWeight = 0
    let backgroundIntensity = 0
    let bestVariance = -1
    let cutoff = 128
    for (let value = 0; value < histogram.length; value++) {
      backgroundWeight += histogram[value]
      if (!backgroundWeight) continue
      const foregroundWeight = pixelCount - backgroundWeight
      if (!foregroundWeight) break
      backgroundIntensity += value * histogram[value]
      const backgroundMean = backgroundIntensity / backgroundWeight
      const foregroundMean = (totalIntensity - backgroundIntensity) / foregroundWeight
      const variance = backgroundWeight * foregroundWeight * (backgroundMean - foregroundMean) ** 2
      if (variance > bestVariance) {
        bestVariance = variance
        cutoff = value
      }
    }

    for (let index = 0; index < imageData.data.length; index += 4) {
      const value = imageData.data[index] > cutoff ? 255 : 0
      imageData.data[index] = value
      imageData.data[index + 1] = value
      imageData.data[index + 2] = value
    }
    context.putImageData(imageData, 0, 0)
  }

  return canvas
}

function makeEnhancedCrop(image, region, scale = 3) {
  const left = Math.round(image.naturalWidth * region.left)
  const top = Math.round(image.naturalHeight * region.top)
  const width = Math.round(image.naturalWidth * region.width)
  const height = Math.round(image.naturalHeight * region.height)
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not prepare ID photo for recognition.')
  context.filter = 'grayscale(1) contrast(1.5) brightness(1.1)'
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, left, top, width, height, 0, 0, canvas.width, canvas.height)
  return canvas
}

function detailsFromIdText(text, fallbackText = text) {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const fallbackLines = fallbackText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const numericIds = Array.from(text.matchAll(/\b(?:20\d{10}|\d(?:[\s-]*\d){11})\b/g))
    .map(([value]) => value.replace(/\D/g, ''))
    .filter((value) => value.length === 12)
  const numericId = mostFrequent(numericIds)
  const personnelIds = Array.from(text.matchAll(/\b\d{2}[- ]\d{3}[- ]\d{2}\b/g))
    .map(([value]) => value.replace(/\s/g, '-'))
  const personnelId = mostFrequent(personnelIds)
  const idnumber = numericId || personnelId

  const labeledName = lines.find((line) => /^(?:full\s*)?name\s*[:\-]/i.test(line))
  const labeledValue = labeledName?.replace(/^(?:full\s*)?name\s*[:\-]\s*/i, '').trim()
  const idLineIndex = lines.findIndex((line) => idnumber && line.replace(/\D/g, '').includes(idnumber.replace(/\D/g, '')))
  const idLineName = idLineIndex >= 0
    ? lines[idLineIndex]
      .replace(/\b(?:20\d{10}|\d(?:[\s-]*\d){11}|\d{2}[- ]\d{3}[- ]\d{2})\b/g, ' ')
      .replace(/\b(?:student\s+number|id\s+number|id)\b\s*[:#-]?/gi, ' ')
    : ''
  const nameCandidates = [
    ...(labeledValue ? [labeledValue] : []),
    ...(idLineName ? [idLineName] : []),
    ...(idLineIndex >= 0 ? lines.slice(Math.max(0, idLineIndex - 2), idLineIndex + 4) : []),
  ]
  const cleanName = (line) => {
    const value = line
      .replace(/\|/g, ' ')
      .replace(/^(?:full\s*)?name\s*[:\-]\s*/i, '')
      .trim()
      .replace(/^[^A-Za-z]+/, '')
      .replace(/\s+/g, ' ')
    const commaParts = value.split(',').map((part) => part.trim()).filter(Boolean)
    return commaParts.length === 2 ? `${commaParts[1]} ${commaParts[0]}` : value
  }
  const isName = (line, requireTitleCase = false) => {
      const words = line.split(/\s+/)
      return words.length >= 2 && words.length <= 5
        && words.every((word) => /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'.-]*$/.test(word)
          && (word.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '').length > 1 || /^[A-Z]\.$/.test(word)))
        && !/\d/.test(line)
        && !/\b(?:de la salle|araneta|university|dlsau|student|faculty|staff|identification|valid|office|account|type|signature|personnel|number|bachelor|science|computer|college|technology|hardware|software|requirements|diagram|conceptual|database|system|architecture|flowchart)\b/i.test(line)
        && (!requireTitleCase || words.every((word) => /^(?:[A-Z][a-zÀ-ÖØ-öø-ÿ]+(?:[.'-][A-Z]?[a-zÀ-ÖØ-öø-ÿ]+)*|[A-Z]\.?)$/.test(word)))
  }
  const adjacentLines = lines.slice(0, -1).map((line, index) => `${line} ${lines[index + 1]}`)
  const nameOptions = [
    ...nameCandidates.map(cleanName),
    ...fallbackLines.map(cleanName).filter((line) => isName(line, true)),
    ...lines.map(cleanName),
    ...adjacentLines.map(cleanName),
  ].filter((line) => isName(line))
  const mostLikelyName = mostFrequent(nameOptions.map((line) => line.toLowerCase().replace(/[^a-z]/g, '')))
  const nameLine = nameOptions.find((line) => line.toLowerCase().replace(/[^a-z]/g, '') === mostLikelyName) || ''
  const fullname = nameLine?.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ' .-]/g, '').trim()
  const isDlsau = isDlsauText(text)
  const personnelType = /\bnon[-\s]?teaching\s+personnel\b/i.test(text)
    ? 'Staff'
    : /\bteaching\s+personnel\b/i.test(text) ? 'Faculty' : ''
  const typeMatch = text.match(/\b(student|faculty|staff)\b/i)

  return {
    isDlsau,
    fullname: fullname || '',
    idnumber: idnumber || '',
    type: personnelType || (typeMatch ? typeMatch[1][0].toUpperCase() + typeMatch[1].slice(1).toLowerCase() : numericId ? 'Student' : ''),
  }
}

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
    fullname: '', idnumber: '', email: '', type: 'Student', idConsent: false,
    password: '', confirm: '', terms: false,
  })
  const [show, setShow] = useState({ password: false, confirm: false })
  const [invalid, setInvalid] = useState({})
  const [serverError, setServerError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)
  const [idImage, setIdImage] = useState(null)
  const [idImagePreview, setIdImagePreview] = useState('')
  const [idVerified, setIdVerified] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [scanProgress, setScanProgress] = useState(0)
  const [scanMessage, setScanMessage] = useState('')
  const [scanError, setScanError] = useState('')
  const idImagePreviewUrl = useRef('')

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const strength = strengthOf(form.password)

  useEffect(() => {
    return () => {
      if (idImagePreviewUrl.current) URL.revokeObjectURL(idImagePreviewUrl.current)
    }
  }, [])

  function selectIdImage(file) {
    if (idImagePreviewUrl.current) URL.revokeObjectURL(idImagePreviewUrl.current)
    idImagePreviewUrl.current = file ? URL.createObjectURL(file) : ''
    setIdImagePreview(idImagePreviewUrl.current)
    setIdImage(file)
    set('fullname', '')
    set('idnumber', '')
    set('type', 'Student')
    setIdVerified(false)
    setInvalid((current) => ({ ...current, idImage: false }))
  }

  async function scanId() {
    if (!idImage) return
    setScanning(true)
    setScanProgress(0)
    setScanMessage('')
    setScanError('')
    set('fullname', '')
    set('idnumber', '')
    set('type', 'Student')
    setIdVerified(false)

    let worker
    try {
      const { createWorker } = await import('tesseract.js')
      worker = await createWorker('eng', 1, {
        logger: ({ status, progress }) => {
          if (status === 'recognizing text') setScanProgress(Math.round(progress * 100))
        },
      })
      const { data } = await worker.recognize(idImage)
      let recognizedText = data.text
      let details = detailsFromIdText(recognizedText)
      if (!details.idnumber || !details.isDlsau || /^\d{12}$/.test(details.idnumber)) {
        const imageUrl = URL.createObjectURL(idImage)
        try {
          const image = new Image()
          image.src = imageUrl
          await image.decode()
          await worker.setParameters({ tessedit_pageseg_mode: '3', tessedit_char_whitelist: '' })
          const enhancedCanvas = makeOcrCanvas(image)
          const { data: enhancedData } = await worker.recognize(enhancedCanvas)
          recognizedText = `${enhancedData.text}\n${recognizedText}`
          details = detailsFromIdText(recognizedText, data.text)

          if (!details.fullname) {
            await worker.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '' })
            const { data: layoutData } = await worker.recognize(enhancedCanvas)
            recognizedText = `${layoutData.text}\n${recognizedText}`
            details = detailsFromIdText(recognizedText, data.text)
          }

          if (!details.isDlsau || !details.fullname || !details.idnumber || !details.type) {
            await worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' })
            const thresholdCanvas = makeOcrCanvas(image, true)
            const { data: thresholdData } = await worker.recognize(thresholdCanvas)
            recognizedText = `${thresholdData.text}\n${recognizedText}`
            details = detailsFromIdText(recognizedText, data.text)
          }

          if (!details.fullname) {
            await worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' })
            const nameCrop = makeEnhancedCrop(image, {
              left: 0.04,
              top: 0.54,
              width: 0.92,
              height: 0.42,
            }, 4)
            const { data: nameData } = await worker.recognize(nameCrop)
            recognizedText = `${nameData.text}\n${recognizedText}`
            details = detailsFromIdText(recognizedText, data.text)
          }

          if (!details.idnumber || /^\d{12}$/.test(details.idnumber)) {
            await worker.setParameters({
              tessedit_pageseg_mode: '7',
              tessedit_char_whitelist: '0123456789',
            })
            const numberCrop = makeEnhancedCrop(image, {
              left: 0.48,
              top: 0.568,
              width: 0.356,
              height: 0.057,
            })
            const { data: focusedNumberData } = await worker.recognize(numberCrop)
            const focusedNumber = focusedNumberData.text.match(/\d{12}/)?.[0]
            if (focusedNumber) {
              recognizedText = `${focusedNumberData.text}\n${recognizedText}`
              details = detailsFromIdText(recognizedText, data.text)
            }
            if (!focusedNumber) {
              for (const top of [0.46, 0.51, 0.56, 0.617]) {
                const { data: numberData } = await worker.recognize(idImage, {
                  rectangle: {
                    left: Math.round(image.naturalWidth * 0.46875),
                    top: Math.round(image.naturalHeight * top),
                    width: Math.round(image.naturalWidth * 0.3645833),
                    height: Math.round(image.naturalHeight * 0.078125),
                  },
                })
                const croppedNumber = numberData.text.match(/\d{12}/)?.[0]
                if (croppedNumber) {
                  recognizedText = `${numberData.text}\n${recognizedText}`
                  details = detailsFromIdText(recognizedText, data.text)
                  break
                }
              }
            }
          }
          if (!details.isDlsau) {
            await worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' })
            const schoolCrop = makeEnhancedCrop(image, {
              left: 0.351,
              top: 0.319,
              width: 0.462,
              height: 0.054,
            })
            const { data: focusedSchoolData } = await worker.recognize(schoolCrop)
            recognizedText = `${focusedSchoolData.text}\n${recognizedText}`
            details = detailsFromIdText(recognizedText, data.text)

            for (const top of [0.24, 0.33, 0.42]) {
              if (details.isDlsau) break
              const { data: headerData } = await worker.recognize(idImage, {
                rectangle: {
                  left: Math.round(image.naturalWidth * 0.12),
                  top: Math.round(image.naturalHeight * top),
                  width: Math.round(image.naturalWidth * 0.78),
                  height: Math.round(image.naturalHeight * 0.11),
                },
              })
              recognizedText = `${headerData.text}\n${recognizedText}`
              details = detailsFromIdText(recognizedText, data.text)
              if (details.isDlsau) break
            }
          }
        } finally {
          URL.revokeObjectURL(imageUrl)
        }
      }

      const hasDlsauIdNumber = /^(?:20\d{10}|\d{2}-\d{3}-\d{2})$/.test(details.idnumber)
      const hasDetails = details.fullname && hasDlsauIdNumber && details.type
      const clearlyOtherId = isClearlyNonDlsauId(recognizedText)
      const hasIdEvidence = hasIdDocumentEvidence(recognizedText, details)
      if (!details.isDlsau || clearlyOtherId || (!hasDlsauIdNumber && !hasIdEvidence)) {
        setScanError(scanFailureMessage)
      } else {
        if (hasDetails) {
          set('fullname', details.fullname)
          set('idnumber', details.idnumber)
          set('type', details.type)
          setIdVerified(true)
          setInvalid((current) => ({ ...current, idImage: false }))
          setScanMessage('ID scanned. Please review the details before continuing.')
        } else {
          setScanError(scanFailureMessage)
        }
      }
    } catch (error) {
      console.error('ID scan failed:', error)
      setScanError(scanFailureMessage)
    } finally {
      try {
        if (worker) await worker.terminate()
      } catch (error) {
        console.error('Could not stop the ID scanner:', error)
        setScanMessage('')
        setScanError(scanFailureMessage)
      }
      setScanning(false)
    }
  }

  async function onSubmit(e) {
    e.preventDefault()
    setServerError('')
    setInfo('')

    const bad = {
      fullname: form.fullname.trim().length < 2,
      idnumber: !/^(?:\d{12}|\d{2}-\d{3}-\d{2})$/.test(form.idnumber),
      idImage: !idImage || !idVerified,
      idConsent: !form.idConsent,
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

    if (error) {
      setLoading(false)
      const msg = error.message.toLowerCase()
      if (msg.includes('already registered') || msg.includes('database error')) {
        setServerError('This email or ID number is already registered.')
      } else {
        setServerError('Something went wrong. Please try again.')
      }
      return
    }

    if (data.session) {
      const uploadResult = await uploadIdVerification(supabase, data.user.id, idImage)
      if (uploadResult.error) {
        setLoading(false)
        router.push('/verify-id')
        return
      }
      setLoading(false)
      router.push('/')
      router.refresh()
    } else {
      setLoading(false)
      setInfo('Account created. Check your email to confirm it, then log in to upload your ID photo for staff review.')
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
          <Link
            className="back-home"
            href="/?welcome=skip"
            onClick={(event) => {
              event.preventDefault()
              window.location.assign(event.currentTarget.href)
            }}
          >
            &larr; Back to home
          </Link>
          <img className="mobile-logo" src="/logo.png" alt="De La Salle Araneta University seal" />
          <h1>Create your account</h1>
          <p className="sub">Complete the form below to register.</p>

          {serverError && <div className="alert alert-error">{serverError}</div>}
          {info && <div className="alert alert-success">{info}</div>}

          <form onSubmit={onSubmit} noValidate>
            <div className="id-scan">
              <label htmlFor="id-image">Scan your DLSAU school ID</label>
              <p>Take a photo or upload a clear DLSAU ID image (JPG, PNG, or WebP, up to 8 MB). OCR runs in your browser. The image is sent to private storage for authorized VMES staff review and automatically deleted after 30 days.</p>
              <input
                type="file"
                id="id-image"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null
                  setScanMessage('')
                  setScanError('')
                  if (file && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                    selectIdImage(null)
                    setScanError('Choose a JPG, PNG, or WebP image, or enter your details manually.')
                    e.target.value = ''
                    return
                  }
                  if (file && file.size > 8 * 1024 * 1024) {
                    selectIdImage(null)
                    setScanError('This image is over 8 MB. Choose a smaller image, or enter your details manually.')
                    e.target.value = ''
                    return
                  }
                  selectIdImage(file)
                }}
                disabled={scanning}
              />
              {idImagePreview && (
                <div className="id-image-preview">
                  <span>Photo preview</span>
                  <img src={idImagePreview} alt="Preview of the selected DLSAU ID photo" />
                  <small>{idImage.name}</small>
                </div>
              )}
              <button type="button" className="btn btn-scan" onClick={scanId} disabled={!idImage || scanning}>
                {scanning ? `Scanning${scanProgress ? ` ${scanProgress}%` : '...'}` : 'Scan ID and fill details'}
              </button>
              <div className="scan-message" aria-live="polite">
                {scanMessage && <p className="scan-success">{scanMessage}</p>}
                {scanError && <p className="scan-error">{scanError}</p>}
                {invalid.idImage && !scanError && <p className="scan-error">{scanFailureMessage}</p>}
              </div>
              <label className="id-consent">
                <input type="checkbox" checked={form.idConsent}
                  onChange={(e) => set('idConsent', e.target.checked)} />
                <span>I consent to secure processing of this ID image for account review. Authorized VMES staff can view it, and it will be deleted after 30 days.</span>
              </label>
              {invalid.idConsent && <p className="scan-error">Consent is required to submit your ID for review.</p>}
            </div>

            <div className={`field${invalid.fullname ? ' invalid' : ''}`}>
              <label htmlFor="fullname">Full name</label>
              <input type="text" id="fullname" placeholder="Juan Dela Cruz"
                value={form.fullname} onChange={(e) => set('fullname', e.target.value)} />
              <div className="error">Please enter your full name.</div>
            </div>

            <div className={`field${invalid.idnumber ? ' invalid' : ''}`}>
              <label htmlFor="idnumber">ID number</label>
              <input type="text" id="idnumber" placeholder="202400000221 or 04-079-16"
                maxLength={12} autoComplete="off"
                value={form.idnumber}
                onChange={(e) => set('idnumber', e.target.value.replace(/[^\d-]/g, '').slice(0, 12))} />
              <div className="error">Enter a valid DLSAU ID number (e.g. 202400000221 or 04-079-16).</div>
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