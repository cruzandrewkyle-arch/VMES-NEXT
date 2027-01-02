import Link from 'next/link'
import { requireAdmin } from '@/lib/admin'
import AdminNotice from './_components/AdminNotice'
import { reviewIdVerification, updateAccountAccess } from './actions'

const ACCOUNT_TYPES = ['Student', 'Faculty', 'Staff']
const ROLES = ['customer', 'admin']
const STATUSES = ['active', 'inactive']
const PAGE_SIZE = 10

function filterText(value) {
  return value.replace(/[,%_()"\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)
}

function filterHref(filters, page) {
  const params = new URLSearchParams()
  Object.entries({ ...filters, page: String(page) }).forEach(([key, value]) => {
    if (value) params.set(key, value)
  })
  return `/admin?${params.toString()}#users`
}

function makeSearchQuery(supabase, filters, includeCount = false) {
  let query = supabase
    .from('profiles')
    .select('id, full_name, email, id_number, account_type, role, status, created_at', includeCount ? { count: 'exact' } : undefined)

  if (filters.search) {
    const term = filterText(filters.search)
    if (term) {
      const like = `%${term}%`
      query = query.or(`full_name.ilike.${like},email.ilike.${like},id_number.ilike.${like}`)
    }
  }
  if (filters.type) query = query.eq('account_type', filters.type)
  if (filters.role) query = query.eq('role', filters.role)
  if (filters.status) query = query.eq('status', filters.status)
  return query
}

export default async function AdminPage({ searchParams }) {
  const { supabase, profile } = await requireAdmin()
  const params = await searchParams
  const accountType = ACCOUNT_TYPES.includes(params.type) ? params.type : ''
  const role = ROLES.includes(params.role) ? params.role : ''
  const status = STATUSES.includes(params.status) ? params.status : ''
  const search = typeof params.search === 'string' ? params.search.trim().slice(0, 100) : ''
  const filters = { search, type: accountType, role, status }

  const pageInput = Number.parseInt(params.page, 10)
  const requestedPage = Number.isSafeInteger(pageInput) && pageInput > 0 ? pageInput : 1

  const [accountsResult, totalResult, activeResult, inactiveResult, adminResult] = await Promise.all([
    makeSearchQuery(supabase, filters, true)
      .order('created_at', { ascending: false })
      .range((requestedPage - 1) * PAGE_SIZE, requestedPage * PAGE_SIZE - 1),
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'inactive'),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin'),
  ])
  for (const result of [accountsResult, totalResult, activeResult, inactiveResult, adminResult]) {
    if (result.error) throw result.error
  }

  const accountCount = accountsResult.count ?? 0
  const pageCount = Math.max(1, Math.ceil(accountCount / PAGE_SIZE))
  const page = Math.min(requestedPage, pageCount)
  let accountRows = accountsResult.data ?? []
  if (page !== requestedPage) {
    const { data, error } = await makeSearchQuery(supabase, filters)
      .order('created_at', { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
    if (error) throw error
    accountRows = data ?? []
  }

  const { data: verificationRows, error: verificationError } = accountRows.length
    ? await supabase
      .from('id_verification_documents')
      .select('user_id, storage_path, status, uploaded_at, expires_at')
      .in('user_id', accountRows.map((account) => account.id))
    : { data: [], error: null }
  if (verificationError) throw verificationError

  const verificationEntries = await Promise.all((verificationRows ?? []).map(async (document) => {
    const imageExpired = !document.storage_path || new Date(document.expires_at) <= new Date()
    const expired = document.status !== 'approved' && imageExpired
    if (imageExpired) return [document.user_id, { ...document, expired, imageExpired, signedUrl: '' }]
    const { data, error } = await supabase.storage
      .from('id-verification')
      .createSignedUrl(document.storage_path, 300)
    if (error) throw error
    return [document.user_id, { ...document, expired, imageExpired, signedUrl: data.signedUrl }]
  }))
  const verificationByUser = new Map(verificationEntries)

  return (
    <>
      <section className="hero admin-hero admin-overview" id="overview">
        <div className="container">
          <div className="hero-top">
            <div className="hero-text">
              <p className="greeting">VMES administrator</p>
              <h1>Welcome, {(profile.full_name || 'Admin').trim().split(/\s+/)[0]}!</h1>
              <p className="admin-hero-copy">Manage user accounts and access for your canteen community.</p>
            </div>
            <form className="admin-search" action="/admin#users">
              <label className="sr-only" htmlFor="admin-search">Search accounts</label>
              <input
                type="search"
                id="admin-search"
                name="search"
                defaultValue={search}
                placeholder="Search name, email or ID"
              />
              {accountType && <input type="hidden" name="type" value={accountType} />}
              {role && <input type="hidden" name="role" value={role} />}
              {status && <input type="hidden" name="status" value={status} />}
            </form>
          </div>

          <section className="admin-stats" aria-label="Account overview">
            <article className="admin-stat"><span className="admin-stat-icon">♙</span><span className="admin-stat-value">{totalResult.count ?? 0}</span><span className="admin-stat-label">Total accounts</span></article>
            <article className="admin-stat"><span className="admin-stat-icon">✓</span><span className="admin-stat-value">{activeResult.count ?? 0}</span><span className="admin-stat-label">Active accounts</span></article>
            <article className="admin-stat"><span className="admin-stat-icon">−</span><span className="admin-stat-value">{inactiveResult.count ?? 0}</span><span className="admin-stat-label">Inactive accounts</span></article>
            <article className="admin-stat"><span className="admin-stat-icon">✦</span><span className="admin-stat-value">{adminResult.count ?? 0}</span><span className="admin-stat-label">Administrators</span></article>
          </section>
        </div>
      </section>

      <main className="container admin-content admin-overview-content">
        <AdminNotice notice={params.notice} />
        <section className="admin-user-panel" id="users">
          <div className="admin-panel-heading">
            <div>
              <p className="admin-kicker">ACCOUNT DIRECTORY</p>
              <h2>User accounts</h2>
              <p>Review account details, roles, and sign-in status.</p>
            </div>
            <span className="admin-result-count">{accountCount} accounts</span>
          </div>

          <form className="admin-filters" action="/admin#users">
            {search && <input type="hidden" name="search" value={search} />}
            <label>
              <span className="sr-only">Account type</span>
              <select name="type" defaultValue={accountType}>
                <option value="">All account types</option>
                {ACCOUNT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>
            <label>
              <span className="sr-only">Role</span>
              <select name="role" defaultValue={role}>
                <option value="">All roles</option>
                <option value="customer">Customer</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Status</span>
              <select name="status" defaultValue={status}>
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <button className="admin-filter-button" type="submit">Apply filters</button>
            {(search || accountType || role || status) && <Link className="admin-clear-filters" href="/admin#users">Clear all</Link>}
          </form>

          <div className="admin-table-wrap">
            <table className="admin-user-table">
              <thead>
                <tr>
                  <th>USER</th><th>ID NUMBER</th><th>ID REVIEW</th><th>ACCOUNT TYPE</th><th>ROLE</th><th>STATUS</th><th>JOINED</th><th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {accountRows.length === 0 && <tr><td className="admin-empty" colSpan="8">No accounts match your search.</td></tr>}
                {accountRows.map((account) => {
                  const name = account.full_name || 'Unnamed account'
                  const verification = verificationByUser.get(account.id)
                  const joined = account.created_at
                    ? new Date(account.created_at).toLocaleDateString('en-US', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' })
                    : '—'
                  return (
                    <tr key={account.id}>
                      <td>
                        <div className="admin-user-cell">
                          <span className="admin-row-avatar">{name.trim().charAt(0).toUpperCase() || '?'}</span>
                          <span className="admin-user-details"><strong>{name}</strong><small>{account.email}</small></span>
                        </div>
                      </td>
                      <td className="admin-id-cell">{account.id_number || '—'}</td>
                      <td>
                        {verification ? (
                          <div className="admin-id-review">
                            <span className={`admin-status-badge status-${verification.expired ? 'inactive' : verification.status}`}>
                              <i />{verification.expired ? 'Expired' : verification.status}
                            </span>
                            {!verification.expired && verification.signedUrl && (
                              <a href={verification.signedUrl} target="_blank" rel="noreferrer">View ID</a>
                            )}
                            {!verification.expired && verification.status === 'pending' && (
                              <div className="admin-id-review-actions">
                                <form action={reviewIdVerification}>
                                  <input type="hidden" name="user_id" value={account.id} />
                                  <input type="hidden" name="status" value="approved" />
                                  <button className="admin-save-button" type="submit">Approve</button>
                                </form>
                                <form action={reviewIdVerification}>
                                  <input type="hidden" name="user_id" value={account.id} />
                                  <input type="hidden" name="status" value="rejected" />
                                  <button className="admin-status-action deactivate-action" type="submit">Reject</button>
                                </form>
                              </div>
                            )}
                            <small>{verification.imageExpired
                              ? `ID photo deleted ${new Date(verification.expires_at).toLocaleDateString('en-US', { timeZone: 'Asia/Manila' })}`
                              : `Deletes ${new Date(verification.expires_at).toLocaleDateString('en-US', { timeZone: 'Asia/Manila' })}`}</small>
                          </div>
                        ) : 'Not submitted'}
                      </td>
                      <td>{account.account_type || '—'}</td>
                      <td><span className={`admin-role-badge ${account.role === 'admin' ? 'role-admin' : 'role-customer'}`}>{account.role === 'admin' ? 'Admin' : 'Customer'}</span></td>
                      <td><span className={`admin-status-badge status-${account.status}`}><i />{account.status === 'active' ? 'Active' : 'Inactive'}</span></td>
                      <td>{joined}</td>
                      <td>
                        {account.id === profile.id ? (
                          <span className="admin-self-label">Your account</span>
                        ) : (
                          <div className="admin-row-actions">
                            <form action={updateAccountAccess} className="admin-role-form">
                              <input type="hidden" name="profile_id" value={account.id} />
                              <input type="hidden" name="action" value="set_role" />
                              <label className="sr-only" htmlFor={`role-${account.id}`}>Role for {name}</label>
                              <select id={`role-${account.id}`} name="value" defaultValue={account.role}>
                                <option value="customer">Customer</option><option value="admin">Admin</option>
                              </select>
                              <button type="submit" className="admin-save-button">Save</button>
                            </form>
                            <form action={updateAccountAccess}>
                              <input type="hidden" name="profile_id" value={account.id} />
                              <input type="hidden" name="action" value="set_status" />
                              <input type="hidden" name="value" value={account.status === 'active' ? 'inactive' : 'active'} />
                              <button type="submit" className={`admin-status-action ${account.status === 'active' ? 'deactivate-action' : 'activate-action'}`}>
                                {account.status === 'active' ? 'Deactivate' : 'Activate'}
                              </button>
                            </form>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {pageCount > 1 && (
            <nav className="admin-pagination" aria-label="User list pages">
              <span>Page {page} of {pageCount}</span>
              <div>
                {page > 1 && <Link href={filterHref(filters, page - 1)}>Previous</Link>}
                {page < pageCount && <Link href={filterHref(filters, page + 1)}>Next</Link>}
              </div>
            </nav>
          )}
        </section>

        <footer className="admin-footer">
          <span>&copy; {new Date().getFullYear()} VMES &ndash; De La Salle Araneta University</span>
          <span>For God and Country</span>
        </footer>
      </main>
    </>
  )
}
