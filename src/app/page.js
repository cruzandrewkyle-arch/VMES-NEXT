import '@/styles/dashboard.css'
import { createClient } from '@/lib/supabase/server'
import { menuImageUrl, formatSlot } from '@/lib/menu'
import MenuBrowser from './_components/MenuBrowser'
import StaticSections, { Footer } from './_components/StaticSections'

const STALLS = [
  { key: 'VMES',          name: 'Vmes Canteen',  desc: 'Rice meals and drinks',               icon: '🍽️' },
  { key: 'Siomai House',  name: 'Siomai House',  desc: 'Siomai, dumplings and rice toppings', icon: '🥟' },
  { key: 'Potato Corner', name: 'Potato Corner', desc: 'Flavored fries and snacks',           icon: '🍟' },
  { key: 'Tender Juicy',  name: 'Tender Juicy',  desc: 'Breakfast, hotdogs and sandwiches',    icon: '🌭' },
  { key: 'VMES Fried Noodles', name: 'VMES Fried Noodles', desc: 'Fried noodles and noodle meals', icon: '🍜' },
]

export default async function Home({ searchParams }) {
  const params = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const [itemsRes, drinksRes, deliverySlotsRes, profileRes, verificationRes] = await Promise.all([
    supabase
      .from('menu_items')
      .select('id, name, price, store, image, stock_quantity, is_special')
      .eq('is_available', true)
      .eq('is_addon', false)
      .order('is_special', { ascending: false })
      .order('name'),
    supabase
      .from('menu_items')
      .select('id, name, price, store')
      .in('store', ['VMES', 'VMES Fried Noodles'])
      .eq('is_available', true)
      .eq('is_addon', true)
      .order('store')
      .order('name'),
    supabase.from('delivery_slots').select('slot_time').eq('is_active', true).order('slot_time'),
    user
      ? supabase.from('profiles').select('full_name, account_type, role').eq('id', user.id).single()
      : Promise.resolve({ data: null }),
    user
      ? supabase.from('id_verification_documents').select('status, expires_at').eq('user_id', user.id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  if (deliverySlotsRes.error) throw deliverySlotsRes.error

  const items = (itemsRes.data ?? []).map((i) => ({
    ...i,
    price: Number(i.price),
    stock_quantity: i.stock_quantity === null ? null : Number(i.stock_quantity),
    imageUrl: menuImageUrl(i.image),
  }))
  const drinkAddOns = (drinksRes.data ?? []).map((drink) => ({
    ...drink,
    id: Number(drink.id),
    price: Number(drink.price),
  }))
  const slots = (deliverySlotsRes.data ?? []).map((s) => ({
    id: s.slot_time,
    value: s.slot_time,
    label: formatSlot(s.slot_time),
  }))

  const specialItem = items.find((i) => i.is_special) ?? null
  const special = specialItem
    ? { ...specialItem, stallName: STALLS.find((s) => s.key === specialItem.store)?.name ?? specialItem.store }
    : null

  const hour = Number(
    new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', hour12: false })
  ) % 24
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <MenuBrowser
      stalls={STALLS}
      items={items}
      drinkAddOns={drinkAddOns}
      special={special}
      slots={slots}
      greeting={greeting}
      isGuest={!user}
      skipWelcome={params?.welcome === 'skip'}
      profile={profileRes.data}
      canOrder={!user || profileRes.data?.role === 'admin' || verificationRes.data?.status === 'approved'}
      idReviewStatus={verificationRes.data?.status === 'pending'
        && new Date(verificationRes.data.expires_at) <= new Date()
        ? 'expired'
        : verificationRes.data?.status ?? null}
      idReviewError={Boolean(verificationRes.error)}
      loadError={Boolean(itemsRes.error || drinksRes.error)}
      footer={<Footer />}
    >
      <StaticSections />
    </MenuBrowser>
  )
}