import '@/styles/dashboard.css'
import { createClient } from '@/lib/supabase/server'
import { menuImageUrl, formatSlot } from '@/lib/menu'
import MenuBrowser from './_components/MenuBrowser'
import StaticSections, { Footer } from './_components/StaticSections'

const STALLS = [
  { key: 'VMES',          name: 'Vmes Canteen',  desc: 'Rice meals and drinks',               icon: '🍽️' },
  { key: 'Siomai House',  name: 'Siomai House',  desc: 'Siomai, dumplings and rice toppings', icon: '🥟' },
  { key: 'Potato Corner', name: 'Potato Corner', desc: 'Flavored fries and snacks',           icon: '🍟' },
]

export default async function Home() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const [itemsRes, slotsRes, profileRes] = await Promise.all([
    supabase
      .from('menu_items')
      .select('id, name, price, store, image, is_special')
      .eq('is_available', true)
      .order('is_special', { ascending: false })
      .order('name'),
    supabase.from('pickup_slots').select('id, slot_time').eq('is_active', true).order('slot_time'),
    user
      ? supabase.from('profiles').select('full_name, account_type').eq('id', user.id).single()
      : Promise.resolve({ data: null }),
  ])

  const items = (itemsRes.data ?? []).map((i) => ({
    ...i,
    price: Number(i.price),
    imageUrl: menuImageUrl(i.image),
  }))
  const slots = (slotsRes.data ?? []).map((s) => ({
    id: s.id,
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
      special={special}
      slots={slots}
      greeting={greeting}
      isGuest={!user}
      profile={profileRes.data}
      loadError={Boolean(itemsRes.error)}
      footer={<Footer />}
    >
      <StaticSections />
    </MenuBrowser>
  )
}