import { createClient as createSupabaseClient } from '@supabase/supabase-js'

export async function GET(request) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) {
    console.error('ID document cleanup requires SUPABASE_SERVICE_ROLE_KEY.')
    return Response.json({ error: 'Cleanup is not configured.' }, { status: 500 })
  }

  const supabase = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    serviceRoleKey,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
  const { data: expired, error: listError } = await supabase
    .from('id_verification_documents')
    .select('user_id, storage_path, status')
    .not('storage_path', 'is', null)
    .lte('expires_at', new Date().toISOString())
    .limit(500)

  if (listError) {
    console.error('Could not list expired ID documents:', listError.message)
    return Response.json({ error: 'Could not list expired documents.' }, { status: 500 })
  }
  if (!expired?.length) return Response.json({ deleted: 0 })

  const paths = expired.map((document) => document.storage_path)
  for (let index = 0; index < paths.length; index += 100) {
    const { error } = await supabase.storage
      .from('id-verification')
      .remove(paths.slice(index, index + 100))
    if (error) {
      console.error('Could not delete expired ID images:', error.message)
      return Response.json({ error: 'Could not delete expired ID images.' }, { status: 500 })
    }
  }

  const pendingUserIds = expired
    .filter((document) => document.status === 'pending')
    .map((document) => document.user_id)
  const { error: expireError } = pendingUserIds.length
    ? await supabase
      .from('id_verification_documents')
      .update({ storage_path: null, status: 'expired' })
      .in('user_id', pendingUserIds)
    : { error: null }

  if (expireError) {
    console.error('Could not expire pending ID review records:', expireError.message)
    return Response.json({ error: 'Could not update expired ID review records.' }, { status: 500 })
  }

  const otherUserIds = expired
    .filter((document) => document.status !== 'pending')
    .map((document) => document.user_id)
  const { error: clearError } = otherUserIds.length
    ? await supabase
      .from('id_verification_documents')
      .update({ storage_path: null })
      .in('user_id', otherUserIds)
    : { error: null }

  if (clearError) {
    console.error('Could not clear expired ID image paths:', clearError.message)
    return Response.json({ error: 'Could not clear expired ID image paths.' }, { status: 500 })
  }

  return Response.json({ deleted: expired.length })
}
