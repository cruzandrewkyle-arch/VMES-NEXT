import { requireAdmin } from '@/lib/admin'
import AdminHeader from './_components/AdminHeader'
import '@/styles/dashboard.css'
import '@/styles/admin-base.css'
import '@/styles/admin.css'
import '@/styles/menu-admin.css'

export default async function AdminLayout({ children }) {
  const { profile, user } = await requireAdmin()

  return (
    <div className="dash admin-dash">
      <AdminHeader profile={profile} email={user.email} />
      {children}
    </div>
  )
}
