'use client'

import { useFormStatus } from 'react-dom'

export default function ReservationStatusButton({ nextStatus }) {
  const { pending } = useFormStatus()
  const label = nextStatus === 'collected'
    ? 'Received'
    : nextStatus[0].toUpperCase() + nextStatus.slice(1)

  return (
    <button
      className={`order-status-button ${nextStatus === 'cancelled' ? 'order-cancel-button' : ''}`}
      type="submit"
      disabled={pending}
    >
      {pending ? 'Updating…' : label}
    </button>
  )
}
