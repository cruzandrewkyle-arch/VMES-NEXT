'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import LogoutButton from '../../logout-button'

const LINKS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/menu', label: 'Menu' },
  { href: '/admin/orders', label: 'Orders' },
  { href: '/admin/reports', label: 'Reports' },
]

export default function AdminHeader({ profile, email }) {
  const pathname = usePathname()
  const name = profile.full_name || email || 'Administrator'
  const initial = name.trim().charAt(0).toUpperCase() || 'A'

  return (
    <header className="topnav">
      <div className="container topnav-inner">
        <Link className="brand" href="/admin">
          <Image src="/logo.png" width={48} height={48} alt="De La Salle Araneta University seal" />
          <span className="brand-text">VMES<small>Canteen Reservation System</small></span>
        </Link>
        <nav className="nav-links" aria-label="Admin navigation">
          {LINKS.map(({ href, label }) => {
            const active = pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`))
            return (
              <Link
                key={href}
                href={href}
                className={active ? 'active' : undefined}
                aria-current={active ? 'page' : undefined}
              >
                {label}
              </Link>
            )
          })}
        </nav>
        <div className="admin-user d-user" tabIndex={0} aria-label="Administrator profile menu">
          <span className="avatar">{initial}</span>
          <span className="user-info"><strong>{name}</strong><small>Administrator</small></span>
          <span className="caret" aria-hidden="true">▾</span>
          <div className="u-dd">
            <LogoutButton className="out" />
          </div>
        </div>
      </div>
    </header>
  )
}
