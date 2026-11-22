import CheckoutComplete from './CheckoutComplete'
import '@/styles/dashboard.css'

export default async function CheckoutCompletePage({ searchParams }) {
  const params = await searchParams
  const references = (typeof params.references === 'string' ? params.references : '')
    .split(',')
    .filter((reference) => /^[A-Z0-9-]{1,40}$/.test(reference))
  const isGcash = params.payment === 'gcash'

  return <CheckoutComplete references={references} isGcash={isGcash} />
}
