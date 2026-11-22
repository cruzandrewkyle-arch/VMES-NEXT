export function menuImageUrl(image) {
  if (!image) return ''
  if (image.startsWith('http')) return image
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/menu/${image}`
}

export function formatSlot(time) {
  const [h, m] = time.split(':').map(Number)
  const ampm = h >= 12 ? 'PM' : 'AM'
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${ampm}`
}