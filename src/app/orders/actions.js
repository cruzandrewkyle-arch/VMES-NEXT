'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function hideOrderFromHistory(formData) {
  const orderGroupId = formData.get('order_group_id')
  if (typeof orderGroupId !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(orderGroupId)) {
    redirect('/orders?notice=order-hide-failed')
  }

  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError && authError.name !== 'AuthSessionMissingError') throw authError
  if (!user) redirect('/login')

  const { error } = await supabase.rpc('customer_hide_order_group', {
    p_order_group_id: orderGroupId,
  })

  if (error) {
    console.error('Customer order history removal failed:', error.message)
    redirect(error.message.includes('Only completed or cancelled')
      ? '/orders?notice=order-not-removable'
      : '/orders?notice=order-hide-failed')
  }

  revalidatePath('/orders')
  redirect('/orders?notice=order-hidden')
}
