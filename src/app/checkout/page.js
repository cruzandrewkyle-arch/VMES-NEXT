import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { formatSlot } from '@/lib/menu'
import CheckoutForm from './_components/CheckoutForm'
import '@/styles/dashboard.css'

function manilaToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

export default async function CheckoutPage() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError && authError.name !== 'AuthSessionMissingError') throw authError
  if (!user) redirect('/login')

  const [activeOrderResult, profileResult, slotsResult] = await Promise.all([
    supabase
      .from('reservations')
      .select('id')
      .eq('user_id', user.id)
      .in('status', ['pending', 'preparing', 'ready'])
      .limit(1)
      .maybeSingle(),
    supabase.from('profiles').select('full_name, email').eq('id', user.id).single(),
    supabase.from('pickup_slots').select('id, slot_time').eq('is_active', true).order('slot_time'),
  ])
  if (activeOrderResult.error) throw activeOrderResult.error
  if (profileResult.error) throw profileResult.error
  if (slotsResult.error) throw slotsResult.error
  if (activeOrderResult.data) redirect('/orders?active=1')

  const slots = (slotsResult.data ?? []).map((slot) => ({
    value: slot.slot_time,
    label: formatSlot(slot.slot_time),
  }))

  return (
    <main className="checkout-page">
      <header className="checkout-header">
        <Link href="/" className="checkout-back">&larr; Back to menu</Link>
        <span>VMES <small>Canteen Reservation System</small></span>
      </header>
      <div className="checkout-wrap">
        <p className="checkout-kicker">FINAL STEP</p>
        <h1>Checkout</h1>
        <p className="checkout-intro">Choose pickup or campus delivery, then tell us when and how you&apos;ll pay.</p>
        <CheckoutForm
          slots={slots}
          today={manilaToday()}
          initialName={profileResult.data.full_name ?? ''}
          initialEmail={profileResult.data.email ?? user.email ?? ''}
        />
      </div>
    </main>
  )
}
