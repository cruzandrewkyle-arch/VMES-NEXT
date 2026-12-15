'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

const EMAIL_PATTERN = /^[^\s@]+@dlsau\.edu\.ph$/i
const TIME_PATTERN = /^\d{2}:\d{2}(?::\d{2})?$/

function formText(formData, name) {
  const value = formData.get(name)
  return typeof value === 'string' ? value.trim() : ''
}

function isPickupTimeWithinHours(time) {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time)
  if (!match) return false

  const hour = Number(match[1])
  const minute = Number(match[2])
  const second = Number(match[3] ?? 0)
  const minutesAfterMidnight = hour * 60 + minute
  return hour <= 23
    && minute <= 59
    && second === 0
    && minutesAfterMidnight >= 450
    && minutesAfterMidnight <= 1020
}

export async function placeOrder(_previousState, formData) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError && authError.name !== 'AuthSessionMissingError') throw authError
  if (!user) redirect('/login')

  const [profileResult, idDocumentResult] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).single(),
    supabase.from('id_verification_documents').select('status').eq('user_id', user.id).maybeSingle(),
  ])
  if (profileResult.error || idDocumentResult.error) {
    if (profileResult.error) console.error('Could not check order permissions:', profileResult.error.message)
    if (idDocumentResult.error) console.error('Could not check ID approval before ordering:', idDocumentResult.error.message)
    return { error: 'We could not verify your account or ID approval. Please try again.' }
  }
  if (profileResult.data.role !== 'admin' && idDocumentResult.data?.status !== 'approved') {
    return { error: 'Submit a DLSAU ID first and wait for admin approval before placing an order.' }
  }

  const name = formText(formData, 'customer_name')
  const email = formText(formData, 'customer_email')
  const fulfillment = formText(formData, 'fulfillment_type')
  const date = formText(formData, 'pickup_date')
  const time = formText(formData, 'pickup_time')
  const location = formText(formData, 'delivery_location')
  const floor = formText(formData, 'delivery_floor')
  const room = formText(formData, 'delivery_room')
  const instructions = formText(formData, 'delivery_instructions')
  const payment = formText(formData, 'payment_method')
  const cartText = formText(formData, 'cart')
  let cart

  try {
    cart = JSON.parse(cartText)
  } catch {
    return { error: 'Your cart could not be read. Return to the menu and try again.' }
  }

  const isDelivery = fulfillment === 'delivery'
  const validPayment = isDelivery
    ? ['cash_on_delivery', 'gcash'].includes(payment)
    : fulfillment === 'pickup' && ['cash_on_pickup', 'gcash'].includes(payment)

  if (name.length < 2 || name.length > 100
    || !EMAIL_PATTERN.test(email) || email.length > 254
    || !['pickup', 'delivery'].includes(fulfillment)
    || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || !TIME_PATTERN.test(time)
    || (!isDelivery && !isPickupTimeWithinHours(time))
    || !validPayment
    || (isDelivery && (
      location.length < 2 || location.length > 160
      || floor.length < 1 || floor.length > 40
      || room.length < 1 || room.length > 40
      || instructions.length > 300
    ))
    || !Array.isArray(cart) || cart.length < 1 || cart.length > 40) {
    return { error: 'Please check your contact details, delivery information, and order options.' }
  }

  const { data: deliverySlot, error: deliverySlotError } = await supabase
    .from('delivery_slots')
    .select('slot_time, is_active')
    .eq('slot_time', time)
    .maybeSingle()
  if (deliverySlotError) {
    console.error('Could not verify delivery schedule:', deliverySlotError.message)
    return { error: 'We could not verify the available time slots. Please try again.' }
  }
  if (isDelivery && !deliverySlot?.is_active) {
    return { error: 'Delivery is available only at 10:00 AM and 2:30 PM.' }
  }
  if (!isDelivery && deliverySlot) {
    return { error: '10:00 AM and 2:30 PM are delivery-only. Choose another pickup time.' }
  }

  const orderCart = []
  for (const item of cart) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { error: 'Your cart contains an invalid item. Return to the menu and try again.' }
    }

    const addOns = item.addOns && typeof item.addOns === 'object' && !Array.isArray(item.addOns)
      ? item.addOns
      : {}
    const drinks = addOns.drinks ?? []
    if (!Array.isArray(drinks) || drinks.length > 14) {
      return { error: 'Your selected drinks are invalid. Return to the menu and try again.' }
    }

    const drinkIds = []
    for (const drink of drinks) {
      const drinkId = Number(drink?.id)
      if (!Number.isSafeInteger(drinkId) || drinkId < 1 || drinkIds.includes(drinkId)) {
        return { error: 'Your selected drinks are invalid. Return to the menu and try again.' }
      }
      drinkIds.push(drinkId)
    }

    orderCart.push({
      ...item,
      addOns: { ...addOns, drinks: drinkIds.map(String) },
    })
  }

  const { data, error } = await supabase.rpc('place_customer_order_with_drinks', {
    p_cart: orderCart,
    p_customer_name: name,
    p_customer_email: email,
    p_fulfillment_type: fulfillment,
    p_pickup_date: date,
    p_pickup_time: time,
    p_delivery_location: isDelivery ? location : null,
    p_delivery_floor: isDelivery ? floor : null,
    p_delivery_room: isDelivery ? room : null,
    p_delivery_instructions: isDelivery ? instructions : null,
    p_payment_method: payment,
  })

  if (error) {
    console.error('Customer order submission failed:', error.message)
    if (error.message.toLowerCase().includes('submit a dlsau id')) {
      return { error: 'Submit a DLSAU ID first and wait for admin approval before placing an order.' }
    }
    if (error.message.toLowerCase().includes('active order')) {
      return { error: 'You already have an active order. Check My orders and place another after it is received or cancelled.' }
    }
    if (error.message.toLowerCase().includes('too many items after adding drinks')) {
      return { error: 'Your order has too many items after adding drinks. Remove some drinks or meals and try again.' }
    }
    if (error.message.toLowerCase().includes('drink')) {
      return { error: 'A selected drink is no longer available. Return to the menu and update your choices.' }
    }
    if (error.message.toLowerCase().includes('not enough servings remain')) {
      return { error: 'An item in your cart has sold out or has fewer servings remaining. Update your cart and try again.' }
    }
    if (error.message.toLowerCase().includes('future scheduled date and time')) {
      return { error: 'Choose a pickup or delivery time later than now.' }
    }
    return {
      error: error.message.toLowerCase().includes('time slot') || error.message.toLowerCase().includes('scheduled')
        ? 'That time slot is no longer available. Choose another time and try again.'
        : 'Your order could not be placed. Please review your details or try again.',
    }
  }

  const references = (data ?? []).map((order) => order.reference_code).filter(Boolean)
  if (!references.length) {
    console.error('Customer order submission returned no reservation references.')
    return { error: 'Your order could not be confirmed. Please try again.' }
  }

  const paymentQuery = payment === 'gcash' ? '&payment=gcash' : ''
  redirect(`/checkout/complete?references=${encodeURIComponent(references.join(','))}${paymentQuery}`)
}
