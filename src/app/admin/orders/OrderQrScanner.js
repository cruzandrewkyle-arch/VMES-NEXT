'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BrowserQRCodeReader } from '@zxing/browser'
import { parseOrderQrValue } from '@/lib/order-qr'
import { receiveOrderGroup } from '../actions'

export default function OrderQrScanner() {
  const router = useRouter()
  const videoRef = useRef(null)
  const controlsRef = useRef(null)
  const [scanning, setScanning] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!scanning) return undefined

    let active = true
    const reader = new BrowserQRCodeReader()

    reader.decodeFromVideoDevice(undefined, videoRef.current, (result) => {
      if (!active || !result) return

      const orderGroupId = parseOrderQrValue(result.getText())
      if (!orderGroupId) {
        active = false
        setMessage('That QR code is not a VMES order QR. Try scanning the customer order code.')
        setScanning(false)
        return
      }

      active = false
      setScanning(false)
      const finishScan = async () => {
        let response
        try {
          response = await receiveOrderGroup(orderGroupId)
        } catch (error) {
          console.error('Could not update the scanned order:', error)
          response = { notice: 'order-receive-failed' }
        }
        setMessage('')
        router.push(`/admin/orders?search=${encodeURIComponent(orderGroupId)}&notice=${response.notice}#orders`)
      }
      void finishScan()
    }).then((controls) => {
      if (active) controlsRef.current = controls
      else controls.stop()
    }).catch(() => {
      if (!active) return
      active = false
      setMessage('Could not start the camera. Allow camera access, or search by reservation reference.')
      setScanning(false)
    })

    return () => {
      active = false
      controlsRef.current?.stop()
      controlsRef.current = null
    }
  }, [router, scanning])

  return (
    <div className="order-qr-scanner">
      <button
        className="admin-filter-button"
        type="button"
        onClick={() => {
          setMessage('')
          setScanning((current) => !current)
        }}
      >
        {scanning ? 'Stop camera' : 'Scan order QR'}
      </button>
      <video
        ref={videoRef}
        className="order-qr-scanner-video"
        aria-label="Camera preview for scanning a VMES order QR code"
        autoPlay
        muted
        playsInline
        hidden={!scanning}
      />
      {message && <p className="order-qr-scanner-message" role="status">{message}</p>}
    </div>
  )
}
