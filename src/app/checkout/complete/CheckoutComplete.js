'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import ReservationQrCode from '../../_components/ReservationQrCode'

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
        <p>Your order has been sent to the canteen. Show the order QR code at the counter, and keep your reservation reference for follow-up.</p>
        {references[0] && (
          <div className="checkout-references">
            <strong>Reservation reference</strong>
            <span>{references[0]}</span>
          </div>
        )}
        {orders[0]?.orderGroupId && (
          <ReservationQrCode orderGroupId={orders[0].orderGroupId} />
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
              <strong>Pay with GCash or Maya</strong>
              <p>Send your exact order total to Marlyn Doroja. Scan either QR code below, include your reservation reference if prompted, and show the payment confirmation to canteen staff.</p>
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
            <p className="checkout-note">Your order is not marked paid until staff confirms the transfer.</p>
          </div>
        ) : (
          <p className="checkout-note">No online payment was charged.</p>
        )}
        <button className="checkout-primary checkout-download" type="button" onClick={() => window.print()}>
          Save receipt as PDF
        </button>
        <Link className="checkout-primary" href="/">Back to menu</Link>
      </section>
    </main>
  )
}
