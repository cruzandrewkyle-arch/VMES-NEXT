import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { formatSlot } from '@/lib/menu'
import CheckoutForm from './_components/CheckoutForm'
import '@/styles/dashboard.css'

function manilaDateAndTime() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return {
    today: `${values.year}-${values.month}-${values.day}`,
    currentTime: `${values.hour}:${values.minute}`,
  }
}

export default async function CheckoutPage() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError && authError.name !== 'AuthSessionMissingError') throw authError
  if (!user) redirect('/login')

  const [accountResult, idDocumentResult] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).single(),
    supabase.from('id_verification_documents').select('status').eq('user_id', user.id).maybeSingle(),
  ])
  if (accountResult.error) throw accountResult.error
  if (idDocumentResult.error) throw idDocumentResult.error

  if (accountResult.data.role !== 'admin' && idDocumentResult.data?.status !== 'approved') {
    return (
      <main className="checkout-page">
        <header className="checkout-header">
          <Link href="/" className="checkout-back">&larr; Back to menu</Link>
          <span>VMES <small>Canteen Reservation System</small></span>
        </header>
        <section className="checkout-empty">
          <h2>ID approval required</h2>
          <p>Submit your DLSAU ID and wait for admin approval before placing an order. You can continue browsing the menu.</p>
          <Link className="checkout-primary" href="/verify-id">Submit DLSAU ID</Link>
        </section>
      </main>
    )
  }

  const [activeOrderResult, profileResult, deliverySlotsResult] = await Promise.all([
    supabase
      .from('reservations')
      .select('id')
      .eq('user_id', user.id)
      .in('status', ['pending', 'preparing', 'ready'])
      .limit(1)
      .maybeSingle(),
    supabase.from('profiles').select('full_name, email').eq('id', user.id).single(),
    supabase.from('delivery_slots').select('slot_time, is_active').order('slot_time'),
  ])
  if (activeOrderResult.error) throw activeOrderResult.error
  if (profileResult.error) throw profileResult.error
  if (deliverySlotsResult.error) throw deliverySlotsResult.error
  if (activeOrderResult.data) redirect('/orders?active=1')

  const deliverySlots = (deliverySlotsResult.data ?? [])
    .filter((slot) => slot.is_active)
    .map((slot) => ({
      value: slot.slot_time,
      label: formatSlot(slot.slot_time),
    }))
  const { today, currentTime } = manilaDateAndTime()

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
          deliverySlots={deliverySlots}
          today={today}
          currentTime={currentTime}
          initialName={profileResult.data.full_name ?? ''}
          initialEmail={profileResult.data.email ?? user.email ?? ''}
        />
      </div>
    </main>
  )
}
