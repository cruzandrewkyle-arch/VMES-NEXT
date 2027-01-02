'use client'

import { useActionState, useMemo, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { placeOrder } from '../actions'

const CART_KEY = 'vmes_cart'
const EXTRA_RICE_PRICE = 15
const WATER_PRICE = 20
const INITIAL_STATE = { error: '' }
const peso = (value) => `₱${value.toFixed(2)}`
const subscribeToCart = (callback) => {
  window.addEventListener('storage', callback)
  return () => window.removeEventListener('storage', callback)
}
const getCartSnapshot = () => {
  try {
    return localStorage.getItem(CART_KEY) ?? '[]'
  } catch {
    return '[]'
  }
}
const getServerCartSnapshot = () => '[]'
const subscribeToHydration = () => () => {}
const getHydrationSnapshot = () => true
const getServerHydrationSnapshot = () => false
const selectedDrinks = (addOns = {}) => Array.isArray(addOns.drinks) ? addOns.drinks : []
const itemTotal = (item) => item.price
  + (item.addOns?.extraRice ? EXTRA_RICE_PRICE : 0)
  + (item.addOns?.water ? WATER_PRICE : 0)
  + selectedDrinks(item.addOns).reduce((total, drink) => total + drink.price, 0)
const addOnLabels = (addOns = {}) => [
  addOns.extraRice && 'Extra rice',
  addOns.water && 'Water',
  ...selectedDrinks(addOns).map((drink) => drink.name),
].filter(Boolean)

function currentManilaTime() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date())
}

function nextMinute(time) {
  const [hour, minute] = time.split(':').map(Number)
  const next = Math.min(hour * 60 + minute + 1, 1439)
  return `${String(Math.floor(next / 60)).padStart(2, '0')}:${String(next % 60).padStart(2, '0')}`
}

export default function CheckoutForm({ deliverySlots, today, currentTime, initialName, initialEmail }) {
  const cartSnapshot = useSyncExternalStore(subscribeToCart, getCartSnapshot, getServerCartSnapshot)
  const loaded = useSyncExternalStore(subscribeToHydration, getHydrationSnapshot, getServerHydrationSnapshot)
  const cart = useMemo(() => {
    try {
      const savedCart = JSON.parse(cartSnapshot)
      if (!Array.isArray(savedCart)) return []
      return savedCart
        .filter((item) => item
          && Number.isSafeInteger(Number(item.id))
          && typeof item.name === 'string'
          && Number.isFinite(Number(item.price))
          && Number.isInteger(item.qty)
          && item.qty > 0
          && item.qty <= 99)
        .map((item) => ({
          ...item,
          id: Number(item.id),
          price: Number(item.price),
          addOns: {
            extraRice: item.addOns?.extraRice === true,
            water: item.addOns?.water === true,
            drinks: Array.isArray(item.addOns?.drinks)
              ? item.addOns.drinks
                  .filter((drink) => drink
                    && Number.isSafeInteger(Number(drink.id))
                    && Number(drink.id) > 0
                    && typeof drink.name === 'string'
                    && Number.isFinite(Number(drink.price)))
                  .map((drink) => ({
                    id: Number(drink.id),
                    name: drink.name,
                    price: Number(drink.price),
                  }))
              : [],
          },
          flavors: Array.isArray(item.flavors) ? item.flavors.filter((flavor) => typeof flavor === 'string') : [],
        }))
    } catch {
      return []
    }
  }, [cartSnapshot])
  const [fulfillment, setFulfillment] = useState('pickup')
  const [pickupDate, setPickupDate] = useState(today)
  const [pickupTime, setPickupTime] = useState('')
  const [pickupTimeError, setPickupTimeError] = useState('')
  const [manilaTime, setManilaTime] = useState(currentTime)
  const [payment, setPayment] = useState('cash_on_pickup')
  const [state, formAction, pending] = useActionState(placeOrder, INITIAL_STATE)

  const availableDeliverySlots = deliverySlots.filter(
    (slot) => pickupDate !== today || slot.value.slice(0, 5) > manilaTime
  )
  const pickupTimesRemainToday = pickupDate !== today || manilaTime < '17:00'
  const total = cart.reduce((sum, item) => sum + itemTotal(item) * item.qty, 0)

  function changeFulfillment(next) {
    setFulfillment(next)
    setPickupTime('')
    setPickupTimeError('')
    setPayment(next === 'pickup' ? 'cash_on_pickup' : 'cash_on_delivery')
  }

  function refreshManilaTime() {
    const now = currentManilaTime()
    setManilaTime(now)
    if (pickupDate === today && pickupTime && pickupTime.slice(0, 5) <= now) {
      setPickupTimeError('Choose a time later than now.')
    }
  }

  function changePickupDate(value) {
    setPickupDate(value)
    setPickupTime('')
    setPickupTimeError('')
    setManilaTime(currentManilaTime())
  }

  function changePickupTime(value) {
    setPickupTime(value)
    if (!value) {
      setPickupTimeError('')
      return
    }

    const [hour, minute] = value.split(':').map(Number)
    const minutes = hour * 60 + minute
    const now = currentManilaTime()
    setManilaTime(now)
    if (pickupDate === today && value <= now) {
      setPickupTimeError('Choose a pickup time later than now.')
    } else if (minutes < 450 || minutes > 1020) {
      setPickupTimeError('Pickup time must be between 7:30 AM and 5:00 PM.')
    } else if (value === '10:00' || value === '14:30') {
      setPickupTimeError('10:00 AM and 2:30 PM are reserved for delivery.')
    } else {
      setPickupTimeError('')
    }
  }

  function changeDeliveryTime(value) {
    const now = currentManilaTime()
    setManilaTime(now)
    setPickupTime(value)
    setPickupTimeError(
      pickupDate === today && value.slice(0, 5) <= now
        ? 'Choose a delivery time later than now.'
        : ''
    )
  }

  if (!loaded) return <p className="checkout-loading">Loading your cart…</p>
  if (!cart.length) {
    return (
      <section className="checkout-empty">
        <h2>Your cart is empty</h2>
        <p>Add a meal before continuing to checkout.</p>
        <Link className="checkout-primary" href="/">Browse the menu</Link>
      </section>
    )
  }

  return (
    <form action={formAction} className="checkout-grid">
      <section className="checkout-card">
        <h2>Contact details</h2>
        <div className="checkout-fields">
          <label className="checkout-field">
            <span>Full name</span>
            <input name="customer_name" type="text" autoComplete="name" required minLength={2} maxLength={100} defaultValue={initialName} />
          </label>
          <label className="checkout-field">
            <span>DLSAU email</span>
            <input name="customer_email" type="email" autoComplete="email" required maxLength={254} pattern="^[^\s@]+@dlsau\.edu\.ph$" title="Use your @dlsau.edu.ph email address." defaultValue={initialEmail} />
            <small>Use your @dlsau.edu.ph email for order updates.</small>
          </label>
        </div>

        <h2 className="checkout-section-title">How would you like to receive your order?</h2>
        <div className="checkout-choice-row">
          <label className={`checkout-choice${fulfillment === 'pickup' ? ' selected' : ''}`}>
            <input type="radio" name="fulfillment_choice" checked={fulfillment === 'pickup'} onChange={() => changeFulfillment('pickup')} />
            <span><strong>Pick up</strong><small>Collect at the canteen</small></span>
          </label>
          <label className={`checkout-choice${fulfillment === 'delivery' ? ' selected' : ''}`}>
            <input type="radio" name="fulfillment_choice" checked={fulfillment === 'delivery'} onChange={() => changeFulfillment('delivery')} />
            <span><strong>Campus delivery</strong><small>DLSAU campus only</small></span>
          </label>
        </div>
        <input type="hidden" name="fulfillment_type" value={fulfillment} />

        {fulfillment === 'delivery' && (
          <div className="checkout-delivery">
            <p>Delivery is available only within the De La Salle Araneta University campus.</p>
            <label className="checkout-field">
              <span>Building or campus location</span>
              <input name="delivery_location" type="text" required minLength={2} maxLength={160} placeholder="Building name or campus landmark" />
            </label>
            <div className="checkout-fields two">
              <label className="checkout-field">
                <span>Floor</span>
                <input name="delivery_floor" type="text" required maxLength={40} placeholder="e.g. 2nd floor" />
              </label>
              <label className="checkout-field">
                <span>Room / office</span>
                <input name="delivery_room" type="text" required maxLength={40} placeholder="Room number or office" />
              </label>
            </div>
            <label className="checkout-field">
              <span>Delivery notes <small>(optional)</small></span>
              <textarea name="delivery_instructions" rows="3" maxLength={300} placeholder="Nearby landmark or instructions for finding you" />
            </label>
          </div>
        )}

        <div className="checkout-fields two checkout-schedule">
          <label className="checkout-field">
            <span>{fulfillment === 'delivery' ? 'Delivery date' : 'Pickup date'}</span>
            <input
              name="pickup_date"
              type="date"
              required
              min={today}
              value={pickupDate}
              onChange={(event) => changePickupDate(event.target.value)}
            />
          </label>
          <label className="checkout-field">
            <span>{fulfillment === 'delivery' ? 'Delivery time' : 'Pickup time'}</span>
            {fulfillment === 'delivery' ? (
              <select
                name="pickup_time"
                required
                value={pickupTime}
                onFocus={refreshManilaTime}
                onChange={(event) => changeDeliveryTime(event.target.value)}
              >
                <option value="" disabled>Choose a time slot</option>
                {availableDeliverySlots.map((slot) => <option key={slot.value} value={slot.value}>{slot.label}</option>)}
              </select>
            ) : (
              <div className={`checkout-time-control${!pickupTime ? ' checkout-time-empty' : ''}`}>
                <input
                  name="pickup_time"
                  type="time"
                  required
                  min={pickupDate === today && pickupTimesRemainToday ? nextMinute(manilaTime) : '07:30'}
                  max="17:00"
                  step="60"
                  disabled={!pickupTimesRemainToday}
                  value={pickupTime}
                  onFocus={refreshManilaTime}
                  onChange={(event) => changePickupTime(event.target.value)}
                />
                {!pickupTime && (
                  <span className="checkout-time-placeholder" aria-hidden="true">
                    {pickupTimesRemainToday ? 'Choose a pickup time' : 'Choose a future date'}
                  </span>
                )}
              </div>
            )}
            {fulfillment === 'pickup' && (
              <small>
                {pickupTimesRemainToday
                  ? 'Enter a time from 7:30 AM to 5:00 PM. 10:00 AM and 2:30 PM are delivery-only.'
                  : 'No pickup times remain today. Choose a future date.'}
              </small>
            )}
          </label>
        </div>
        {pickupTimeError && <p className="checkout-error" role="alert">{pickupTimeError}</p>}
        {fulfillment === 'delivery' && !availableDeliverySlots.length && (
          <p className="checkout-note">No delivery times remain on this date. Choose a future date.</p>
        )}

        <h2 className="checkout-section-title">Payment method</h2>
        <div className="checkout-choice-row checkout-payment-row">
          {(fulfillment === 'pickup'
            ? [
                { value: 'cash_on_pickup', title: 'Cash on pickup', description: 'Pay when you collect your order' },
                { value: 'gcash', title: 'GCash / Maya', description: 'Pay online with either wallet' },
              ]
            : [
                { value: 'cash_on_delivery', title: 'Cash on delivery', description: 'Pay when your order arrives' },
                { value: 'gcash', title: 'GCash / Maya', description: 'Pay online with either wallet' },
              ]
          ).map((option) => (
            <label className={`checkout-choice${payment === option.value ? ' selected' : ''}`} key={option.value}>
              <input type="radio" name="payment_choice" checked={payment === option.value} onChange={() => setPayment(option.value)} />
              <span><strong>{option.title}</strong><small>{option.description}</small></span>
            </label>
          ))}
        </div>
        <input type="hidden" name="payment_method" value={payment} />
        {payment === 'gcash' && (
          <div className="checkout-gcash">
            <div>
              <strong>Pay with GCash or Maya</strong>
              <p>Send {peso(total)} to Marlyn Doroja. Scan either QR code below, then include your reservation reference if prompted.</p>
            </div>
            <div className="checkout-wallet-details">
              <strong>Recipient: Marlyn Doroja</strong>
              <p>GCash number: <a href="tel:+639274558459">+639274558459</a></p>
              <p>Maya number: <a href="tel:+639954235816">+639954235816</a></p>
            </div>
            <div className="checkout-wallet-qr-grid">
              <figure className="checkout-wallet-qr-card">
                <figcaption>GCash</figcaption>
                <Image className="checkout-wallet-qr" src="/gcash-qr-clean.png" alt="Marlyn's GCash payment QR code" width={640} height={640} />
              </figure>
              <figure className="checkout-wallet-qr-card">
                <figcaption>Maya (PayMaya)</figcaption>
                <Image className="checkout-wallet-qr" src="/maya-qr.png" alt="Marlyn's Maya payment QR code" width={528} height={528} />
              </figure>
            </div>
            <p className="checkout-note">Verify Marylyn Doroja as the recipient before sending. Payment is confirmed by canteen staff.</p>
          </div>
        )}
      </section>

      <aside className="checkout-card checkout-summary">
        <h2>Your order</h2>
        <ul>
          {cart.map((item, index) => (
            <li key={`${item.id}-${index}`}>
              <span>
                <strong>{item.qty} × {item.name}</strong>
                {addOnLabels(item.addOns).length > 0 && (
                  <small>{addOnLabels(item.addOns).join(' + ')}</small>
                )}
                {item.flavors?.length > 0 && <small>Flavors: {item.flavors.join(', ')}</small>}
              </span>
              <b>{peso(itemTotal(item) * item.qty)}</b>
            </li>
          ))}
        </ul>
        <div className="checkout-total"><span>Total</span><strong>{peso(total)}</strong></div>
        <input type="hidden" name="cart" value={JSON.stringify(cart)} />
        {state.error && <p className="checkout-error" role="alert">{state.error}</p>}
        <button className="checkout-primary" type="submit" disabled={pending
          || Boolean(pickupTimeError)
          || (fulfillment === 'pickup' && !pickupTimesRemainToday)
          || (fulfillment === 'delivery' && !availableDeliverySlots.length)}>
          {pending ? 'Placing order…' : 'Place order'}
        </button>
        <p className="checkout-note">Your order will be sent to the canteen for confirmation.</p>
      </aside>
    </form>
  )
}
