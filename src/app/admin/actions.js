'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireAdmin } from '@/lib/admin'
import { MENU_CATEGORIES } from '@/lib/menu-categories'
import { ORDER_GROUP_ID_PATTERN } from '@/lib/order-qr'

const STORES = ['VMES', 'Siomai House', 'Potato Corner', 'Tender Juicy', 'VMES Fried Noodles']
const IMAGE_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
])

function formText(formData, name) {
  const value = formData.get(name)
  return typeof value === 'string' ? value.trim() : ''
}

function notify(path, message, anchor = '') {
  const separator = path.includes('?') ? '&' : '?'
  redirect(`${path}${separator}notice=${encodeURIComponent(message)}${anchor}`)
}

function menuReturnPath(search, store) {
  const params = new URLSearchParams()
  if (search) params.set('search', search.slice(0, 100))
  if (STORES.includes(store)) params.set('store', store)
  const query = params.toString()
  return `/admin/menu${query ? `?${query}` : ''}`
}

function refreshAdminPages() {
  revalidatePath('/')
  revalidatePath('/admin')
  revalidatePath('/admin/menu')
  revalidatePath('/admin/orders')
  revalidatePath('/admin/reports')
  revalidatePath('/orders')
  revalidatePath('/checkout')
}

function refreshOrderPages() {
  revalidatePath('/')
  revalidatePath('/admin/orders')
  revalidatePath('/orders')
  revalidatePath('/checkout')
}

export async function updateAccountAccess(formData) {
  const { supabase, user } = await requireAdmin()
  const profileId = formText(formData, 'profile_id')
  const action = formText(formData, 'action')
  const value = formText(formData, 'value')

  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(profileId)
    || profileId === user.id
    || !['set_role', 'set_status'].includes(action)
    || (action === 'set_role' && !['customer', 'admin'].includes(value))
    || (action === 'set_status' && !['active', 'inactive'].includes(value))) {
    notify('/admin', 'account-invalid', '#users')
  }

  const { error } = await supabase.rpc('admin_update_account_access', {
    p_profile_id: profileId,
    p_action: action,
    p_value: value,
  })

  if (error) {
    console.error('Admin account update failed:', error.message)
    notify('/admin', error.message.includes('At least one active admin') ? 'last-admin' : 'account-failed', '#users')
  }

  refreshAdminPages()
  notify('/admin', 'account-updated', '#users')
}

export async function reviewIdVerification(formData) {
  const { supabase } = await requireAdmin()
  const userId = formText(formData, 'user_id')
  const status = formText(formData, 'status')

  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(userId)
    || !['approved', 'rejected'].includes(status)) {
    notify('/admin', 'id-review-invalid', '#users')
  }

  const { data, error } = await supabase
    .from('id_verification_documents')
    .update({ status, reviewed_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('status', 'pending')
    .select('user_id')
    .maybeSingle()

  if (error || !data) {
    if (error) console.error('ID verification review failed:', error.message)
    else console.error('ID verification review failed: document is no longer pending.')
    notify('/admin', 'id-review-failed', '#users')
  }

  revalidatePath('/admin')
  notify('/admin', 'id-review-updated', '#users')
}

async function uploadMenuImage(supabase, file) {
  if (file.size > 5 * 1024 * 1024 || !IMAGE_TYPES.has(file.type)) return { error: 'image-invalid' }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  const isPng = bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  const isWebp = bytes.length >= 12
    && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
    && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  const extension = IMAGE_TYPES.get(file.type)
  const signatureMatches = (extension === 'jpg' && isJpeg)
    || (extension === 'png' && isPng)
    || (extension === 'webp' && isWebp)

  if (!signatureMatches) return { error: 'image-invalid' }

  const path = `admin/${crypto.randomUUID()}.${extension}`
  const { error } = await supabase.storage.from('menu').upload(path, file, {
    contentType: file.type,
    upsert: false,
  })

  return error ? { error: 'image-upload-failed', detail: error.message } : { path }
}

async function removeManagedMenuImage(supabase, path) {
  if (!path || !path.startsWith('admin/')) return
  const { error } = await supabase.storage.from('menu').remove([path])
  if (error) console.error('Menu image cleanup failed:', error.message)
}

export async function saveMenuItem(formData) {
  const { supabase } = await requireAdmin()
  const idText = formText(formData, 'id')
  const name = formText(formData, 'name')
  const priceText = formText(formData, 'price')
  const stockText = formText(formData, 'stock_quantity')
  const stockQuantity = stockText ? Number(stockText) : null
  const store = formText(formData, 'store')
  const categoryValue = formData.get('category')
  const categorySubmitted = typeof categoryValue === 'string'
  const isAvailable = formData.get('is_available') === 'on'
  const isSpecial = formData.get('is_special') === 'on'
  const removeImage = formData.get('remove_image') === 'on'
  const file = formData.get('image')
  const id = idText ? Number(idText) : null
  const returnStore = STORES.includes(formText(formData, 'return_store')) ? formText(formData, 'return_store') : ''
  const returnSearch = formText(formData, 'return_search').slice(0, 100)

  if ((idText && (!Number.isSafeInteger(id) || id < 1))
    || name.length < 1 || name.length > 100
    || !/^\d{1,6}(?:\.\d{1,2})?$/.test(priceText) || Number(priceText) <= 0
    || (stockText && (!/^\d{1,7}$/.test(stockText) || !Number.isSafeInteger(stockQuantity)))
    || !STORES.includes(store)
    || (categorySubmitted && categoryValue !== '' && !MENU_CATEGORIES.includes(categoryValue))
    || (isSpecial && !isAvailable)
    || (removeImage && file instanceof File && file.size > 0)) {
    notify(menuReturnPath(returnSearch, returnStore), 'item-invalid', '#menu-form')
  }

  let oldImage = null
  if (id) {
    const { data: existingItem, error } = await supabase
      .from('menu_items')
      .select('image, store')
      .eq('id', id)
      .maybeSingle()
    if (error) {
      console.error('Admin menu item lookup failed:', error.message)
      notify(menuReturnPath(returnSearch, returnStore), 'item-save-failed', '#menu-form')
    }
    if (!existingItem) notify(menuReturnPath(returnSearch, returnStore), 'item-not-found', '#menu-form')
    oldImage = existingItem.image
  }

  let image = removeImage ? null : oldImage
  let uploadedPath = null
  if (file instanceof File && file.size > 0) {
    const uploadResult = await uploadMenuImage(supabase, file)
    if (uploadResult.error) {
      if (uploadResult.detail) console.error('Admin menu image upload failed:', uploadResult.detail)
      notify(menuReturnPath(returnSearch, returnStore), uploadResult.error, '#menu-form')
    }
    image = uploadResult.path
    uploadedPath = uploadResult.path
  }

  const { data: savedId, error } = await supabase.rpc('admin_save_menu_item', {
    p_id: id,
    p_name: name,
    p_price: Number(priceText),
    p_store: store,
    p_image: image,
    p_stock_quantity: stockQuantity,
    p_is_available: isAvailable,
    p_is_special: isSpecial,
  })

  if (error) {
    if (uploadedPath) await removeManagedMenuImage(supabase, uploadedPath)
    console.error('Admin menu item save failed:', error.message)
    notify(menuReturnPath(returnSearch, returnStore), 'item-save-failed', '#menu-form')
  }

  if (oldImage && oldImage !== image) await removeManagedMenuImage(supabase, oldImage)

  if (categorySubmitted) {
    const categoryItemId = id ?? savedId
    if (!Number.isSafeInteger(categoryItemId) || categoryItemId < 1) {
      console.error('Admin menu category update failed: saved menu item ID was invalid.')
      notify(menuReturnPath(returnSearch, returnStore), 'category-save-failed', '#menu-form')
    }
    const { error: categoryError } = await supabase
      .from('menu_items')
      .update({ category: categoryValue || null })
      .eq('id', categoryItemId)
    if (categoryError) {
      console.error('Admin menu category update failed:', categoryError.message)
      notify(menuReturnPath(returnSearch, returnStore), 'category-save-failed', '#menu-form')
    }
  }

  refreshAdminPages()
  const searchStillMatches = !returnSearch || name.toLowerCase().includes(returnSearch.toLowerCase())
  const returnPath = id
    ? menuReturnPath(searchStillMatches ? returnSearch : '', store)
    : menuReturnPath(returnSearch, returnStore)
  notify(returnPath, id ? 'item-updated' : 'item-added', '#menu-list')
}

export async function setMenuItemCategory(formData) {
  const { supabase } = await requireAdmin()
  const id = Number(formText(formData, 'id'))
  const category = formText(formData, 'category')
  const returnStore = STORES.includes(formText(formData, 'store')) ? formText(formData, 'store') : ''
  const returnSearch = formText(formData, 'search').slice(0, 100)
  const returnPath = menuReturnPath(returnSearch, returnStore)

  if (!Number.isSafeInteger(id) || id < 1
    || (category && !MENU_CATEGORIES.includes(category))) {
    notify(returnPath, 'category-invalid', '#menu-list')
  }

  const { data, error } = await supabase
    .from('menu_items')
    .update({ category: category || null })
    .eq('id', id)
    .select('id')
    .maybeSingle()

  if (error) {
    console.error('Admin menu category update failed:', error.message)
    notify(returnPath, 'category-update-failed', '#menu-list')
  }
  if (!data) notify(returnPath, 'category-not-found', '#menu-list')

  revalidatePath('/admin/menu')
  revalidatePath('/admin/reports')
  notify(returnPath, 'category-updated', '#menu-list')
}

export async function hideReservationFromAdmin(formData) {
  const { supabase } = await requireAdmin()
  const id = Number(formText(formData, 'reservation_id'))
  const filters = new URLSearchParams()
  for (const key of ['search', 'store', 'status', 'date']) {
    const value = formText(formData, key)
    if (value) filters.set(key, value)
  }
  const page = Number(formText(formData, 'page'))
  if (Number.isSafeInteger(page) && page > 1) filters.set('page', String(page))
  const returnPath = filters.size ? `/admin/orders?${filters.toString()}` : '/admin/orders'

  if (!Number.isSafeInteger(id) || id < 1) {
    notify(returnPath, 'reservation-invalid', '#orders')
  }

  const { error } = await supabase.rpc('admin_hide_reservation', {
    p_reservation_id: id,
  })

  if (error) {
    console.error('Admin reservation removal failed:', error.message)
    notify(returnPath, error.message.includes('Only completed or cancelled')
      ? 'reservation-not-removable'
      : 'reservation-remove-failed', '#orders')
  }

  refreshOrderPages()
  notify(returnPath, 'reservation-removed', '#orders')
}

export async function changeMenuItem(formData) {
  const { supabase } = await requireAdmin()
  const id = Number(formText(formData, 'id'))
  const action = formText(formData, 'action')
  const store = STORES.includes(formText(formData, 'store')) ? formText(formData, 'store') : ''
  const search = formText(formData, 'search').slice(0, 100)

  if (!Number.isSafeInteger(id) || id < 1
    || !['delete_item', 'toggle_available', 'toggle_special'].includes(action)) {
    notify(menuReturnPath(search, store), 'action-invalid', '#menu-list')
  }

  const { data: removedImage, error } = await supabase.rpc('admin_menu_action', {
    p_id: id,
    p_action: action,
  })

  if (error) {
    console.error('Admin menu action failed:', error.message)
    notify(menuReturnPath(search, store), error.message.includes('Make the item available') ? 'item-unavailable' : 'action-failed', '#menu-list')
  }

  if (action === 'delete_item') await removeManagedMenuImage(supabase, removedImage)
  refreshAdminPages()
  notify(menuReturnPath(search, store), 'item-action-complete', '#menu-list')
}

export async function updateReservationStatus(formData) {
  const { supabase } = await requireAdmin()
  const id = Number(formText(formData, 'reservation_id'))
  const nextStatus = formText(formData, 'next_status')
  const statuses = ['preparing', 'ready', 'collected', 'cancelled']

  if (!Number.isSafeInteger(id) || id < 1 || !statuses.includes(nextStatus)) {
    notify('/admin/orders', 'reservation-invalid', '#orders')
  }

  const { error } = await supabase.rpc('admin_update_reservation_status', {
    p_reservation_id: id,
    p_next_status: nextStatus,
  })

  if (error) {
    console.error('Admin reservation update failed:', error.message)
    notify('/admin/orders', 'reservation-update-failed', '#orders')
  }

  refreshOrderPages()
  const params = new URLSearchParams()
  for (const key of ['search', 'store', 'status', 'date']) {
    const value = formText(formData, key)
    if (value) params.set(key, value)
  }
  const page = Number(formText(formData, 'page'))
  if (Number.isSafeInteger(page) && page > 1) params.set('page', String(page))
  const returnPath = params.size ? `/admin/orders?${params.toString()}` : '/admin/orders'
  notify(returnPath, 'reservation-updated', '#orders')
}

export async function receiveOrderGroup(orderGroupId) {
  const { supabase } = await requireAdmin()
  if (typeof orderGroupId !== 'string' || !ORDER_GROUP_ID_PATTERN.test(orderGroupId)) {
    return { notice: 'reservation-invalid' }
  }

  const { data, error } = await supabase.rpc('admin_receive_order_group', {
    p_order_group_id: orderGroupId,
  })

  if (error) {
    console.error('Admin order QR receive failed:', error.message)
    return {
      notice: error.message.toLowerCase().includes('not ready')
        ? 'order-not-ready'
        : error.message.toLowerCase().includes('not found')
          ? 'order-not-found'
          : 'order-receive-failed',
    }
  }

  if (data !== 'received' && data !== 'already_received') {
    console.error('Admin order QR receive returned an unexpected result.')
    return { notice: 'order-receive-failed' }
  }

  refreshOrderPages()
  return { notice: data === 'already_received' ? 'order-already-received' : 'order-received' }
}
