'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'

export default function CheckoutComplete({ references, orders, isGcash }) {
  useEffect(() => {
    try {
      localStorage.removeItem('vmes_cart')
    } catch {
      // The completed order is already saved if local storage is unavailable.
    }
  }, [])

  return (
    <main className="checkout-page">
      <section className="checkout-complete">
        <p className="checkout-kicker">ORDER RECEIVED</p>
        <h1>Thank you!</h1>
        <p>Your order has been sent to the canteen. Keep your reservation reference for follow-up.</p>
        {references.length > 0 && (
          <div className="checkout-references">
            <strong>{references.length > 1 ? 'Reservation references' : 'Reservation reference'}</strong>
            {references.map((reference) => <span key={reference}>{reference}</span>)}
          </div>
        )}
        {orders.length > 0 && (
          <div className="checkout-received-orders">
            <strong>Your orders</strong>
            {orders.map((order) => (
              <section key={order.referenceCode}>
                <header>
                  <span>{order.store}</span>
                  <b>₱{order.total.toFixed(2)}</b>
                </header>
                <ul>
                  {order.items.map((item, index) => (
                    <li key={`${order.referenceCode}-${index}`}>
                      <span>{item.quantity} × {item.name}</span>
                      <b>₱{item.lineTotal.toFixed(2)}</b>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        {isGcash ? (
          <div className="checkout-gcash checkout-gcash-complete">
            <div>
              <strong>Pay with GCash</strong>
              <p>Scan the QR, send the exact total shown at checkout, and include your reservation reference in the transfer message if prompted. Show the payment confirmation to canteen staff.</p>
            </div>
            <Image className="checkout-gcash-qr" src="/gcash-qr.png" alt="GCash payment QR code" width={348} height={348} />
            <p className="checkout-note">Your order is not marked paid until staff confirms the transfer.</p>
          </div>
        ) : (
          <p className="checkout-note">No online payment was charged.</p>
        )}
        <Link className="checkout-primary" href="/">Back to menu</Link>
      </section>
    </main>
  )
}
