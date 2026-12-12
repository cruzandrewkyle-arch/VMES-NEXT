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

export default function CheckoutForm({ slots, today, initialName, initialEmail }) {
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
  const [payment, setPayment] = useState('cash_on_pickup')
  const [state, formAction, pending] = useActionState(placeOrder, INITIAL_STATE)

  const total = cart.reduce((sum, item) => sum + itemTotal(item) * item.qty, 0)

  function changeFulfillment(next) {
    setFulfillment(next)
    setPayment(next === 'pickup' ? 'cash_on_pickup' : 'cash_on_delivery')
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
            <input name="pickup_date" type="date" required min={today} defaultValue={today} />
          </label>
          <label className="checkout-field">
            <span>{fulfillment === 'delivery' ? 'Delivery time' : 'Pickup time'}</span>
            <select name="pickup_time" required defaultValue="">
              <option value="" disabled>Choose a time slot</option>
              {slots.map((slot) => <option key={slot.value} value={slot.value}>{slot.label}</option>)}
            </select>
          </label>
        </div>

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
        <button className="checkout-primary" type="submit" disabled={pending || !slots.length}>
          {pending ? 'Placing order…' : 'Place order'}
        </button>
        {!slots.length && <p className="checkout-note">Ordering is unavailable because no time slots are open.</p>}
        <p className="checkout-note">Your order will be sent to the canteen for confirmation.</p>
      </aside>
    </form>
  )
}
