'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'

function getInstallPlatform() {
  const isAppleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

  if (isAppleMobile) return 'ios'
  if (/Android/.test(navigator.userAgent)) return 'android'
  if (/Chrome|Edg/.test(navigator.userAgent)) return 'desktop'
  return 'other'
}

export default function InstallAppButton() {
  const [installPrompt, setInstallPrompt] = useState(null)
  const [installed, setInstalled] = useState(false)
  const [helpPlatform, setHelpPlatform] = useState(null)

  useEffect(() => {
    function handleInstallPrompt(event) {
      event.preventDefault()
      setInstallPrompt(event)
    }

    function handleInstalled() {
      setInstalled(true)
      setInstallPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleInstallPrompt)
    window.addEventListener('appinstalled', handleInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  useEffect(() => {
    if (!helpPlatform) return undefined

    function closeOnEscape(event) {
      if (event.key === 'Escape') setHelpPlatform(null)
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [helpPlatform])

  async function handleInstall() {
    if (!installPrompt) {
      setHelpPlatform(getInstallPlatform())
      return
    }

    try {
      await installPrompt.prompt()
      const choice = await installPrompt.userChoice
      if (choice.outcome === 'accepted') setInstalled(true)
      setInstallPrompt(null)
    } catch (error) {
      console.error('VMES app installation prompt failed:', error)
      setHelpPlatform(getInstallPlatform())
    }
  }

  if (installed) return null

  const instructions = {
    ios: 'In Safari, tap Share, then choose Add to Home Screen.',
    android: 'Open the browser menu and choose Install app or Add to Home screen.',
    desktop: 'Use the install icon in the address bar, or choose Install VMES from your browser menu.',
    other: 'Open VMES in a browser that supports installing websites to your device.',
  }

  return (
    <>
      <button className="btn-out d-install" type="button" onClick={handleInstall}>
        Get the app
      </button>
      {helpPlatform && (
        <div
          className="pwa-help-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setHelpPlatform(null)
          }}
        >
          <section
            className="pwa-help"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-help-title"
          >
            <button
              className="pwa-help-close"
              type="button"
              aria-label="Close install instructions"
              onClick={() => setHelpPlatform(null)}
            >
              ×
            </button>
            <Image src="/icons/vmes-192.png" alt="" width={72} height={72} />
            <h2 id="pwa-help-title">Install VMES</h2>
            <p>{instructions[helpPlatform]}</p>
            <button className="btn-g" type="button" onClick={() => setHelpPlatform(null)}>
              Got it
            </button>
          </section>
        </div>
      )}
    </>
  )
}
