'use client'

import { QRCodeSVG } from 'qrcode.react'
import { makeOrderQrValue } from '@/lib/order-qr'

export default function ReservationQrCode({ orderGroupId }) {
  return (
    <div className="reservation-order-qr">
      <QRCodeSVG
        value={makeOrderQrValue(orderGroupId)}
        size={160}
        level="M"
        marginSize={4}
        title="VMES order QR code"
      />
      <div>
        <strong>Show this QR at the counter</strong>
        <small>It is linked to this order.</small>
      </div>
    </div>
  )
}
