const IMAGE_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
])

function hasValidImageSignature(bytes, type) {
  if (type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (type === 'image/png') {
    return bytes.length >= 8
      && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
      && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  }
  return type === 'image/webp'
    && bytes.length >= 12
    && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
    && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
}

export async function uploadIdVerification(supabase, userId, file) {
  try {
    if (!file || file.size > 8 * 1024 * 1024 || !IMAGE_TYPES.has(file.type)) {
      return { error: 'Choose a JPG, PNG, or WebP image under 8 MB.' }
    }

    const bytes = new Uint8Array(await file.arrayBuffer())
    const extension = IMAGE_TYPES.get(file.type)
    if (!hasValidImageSignature(bytes, file.type)) {
      return { error: 'The selected file is not a valid image. Choose a JPG, PNG, or WebP photo.' }
    }

    const { data: existing, error: lookupError } = await supabase
      .from('id_verification_documents')
      .select('storage_path, status, expires_at')
      .eq('user_id', userId)
      .maybeSingle()

    if (lookupError) {
      console.error('Could not check existing ID verification:', lookupError.message)
      return { error: 'We could not check your ID review status. Please try again.' }
    }

    if (existing?.status === 'approved') {
      return { error: 'Your ID has already been approved.' }
    }

    if (existing && existing.status !== 'rejected' && new Date(existing.expires_at) > new Date()) {
      return {
        error: 'Your ID is already awaiting staff review.',
      }
    }

    if (existing?.storage_path) {
      const { error: removeError } = await supabase.storage
        .from('id-verification')
        .remove([existing.storage_path])
      if (removeError) {
        console.error('Could not remove expired or rejected ID image:', removeError.message)
        return { error: 'We could not replace your previous ID photo. Please contact the canteen for help.' }
      }
    }

    const storagePath = `${userId}/${crypto.randomUUID()}.${extension}`
    const { error: uploadError } = await supabase.storage
      .from('id-verification')
      .upload(storagePath, file, { contentType: file.type, upsert: false })

    if (uploadError) {
      console.error('Private ID upload failed:', uploadError.message)
      return { error: 'We could not securely upload your ID. Please try again.' }
    }

    const result = existing
      ? await supabase
        .from('id_verification_documents')
        .update({ storage_path: storagePath, status: 'pending', reviewed_at: null })
        .eq('user_id', userId)
        .select('user_id')
        .maybeSingle()
      : await supabase
        .from('id_verification_documents')
        .insert({ user_id: userId, storage_path: storagePath, status: 'pending' })
        .select('user_id')
        .single()

    if (result.error || !result.data) {
      if (result.error) console.error('Could not save ID review record:', result.error.message)
      else console.error('Could not save ID review record: no row was returned.')
      const { error: cleanupError } = await supabase.storage.from('id-verification').remove([storagePath])
      if (cleanupError) console.error('Could not remove untracked ID image:', cleanupError.message)
      return { error: 'Your ID photo could not be queued for review. Please try again.' }
    }

    return { error: '' }
  } catch (error) {
    console.error('ID verification upload failed:', error)
    return { error: 'We could not securely submit your ID photo. Please try again.' }
  }
}
