import Link from 'next/link'
import Image from 'next/image'
import { menuImageUrl } from '@/lib/menu'
import { requireAdmin } from '@/lib/admin'
import { MENU_CATEGORIES } from '@/lib/menu-categories'
import AdminNotice from '../_components/AdminNotice'
import ConfirmMenuDelete from '../_components/ConfirmMenuDelete'
import MenuFilters from './MenuFilters'
import { changeMenuItem, saveMenuItem, setMenuItemCategory } from '../actions'

const STORES = ['VMES', 'Siomai House', 'Potato Corner', 'Tender Juicy', 'VMES Fried Noodles']

export default async function AdminMenuPage({ searchParams }) {
  const { supabase } = await requireAdmin()
  const params = await searchParams
  const store = STORES.includes(params.store) ? params.store : ''
  const search = typeof params.search === 'string' ? params.search.trim().slice(0, 100) : ''
  const filterParams = new URLSearchParams()
  if (store) filterParams.set('store', store)
  if (search) filterParams.set('search', search)
  const filterQuery = filterParams.toString()
  const editId = Number(params.edit)
  let editItem = null
  let categorySchemaAvailable = true

  if (Number.isSafeInteger(editId) && editId > 0) {
    let result = await supabase
      .from('menu_items')
      .select('id, name, price, store, image, stock_quantity, is_available, is_special, category')
      .eq('id', editId)
      .eq('is_addon', false)
      .maybeSingle()
    if (result.error?.code === '42703') {
      categorySchemaAvailable = false
      result = await supabase
        .from('menu_items')
        .select('id, name, price, store, image, stock_quantity, is_available, is_special')
        .eq('id', editId)
        .eq('is_addon', false)
        .maybeSingle()
    }
    if (result.error) throw result.error
    editItem = result.data
  }

  function makeMenuQuery(includeCategory) {
    let query = supabase
      .from('menu_items')
      .select(includeCategory
        ? 'id, name, price, store, image, stock_quantity, is_available, is_special, category'
        : 'id, name, price, store, image, stock_quantity, is_available, is_special')
      .eq('is_addon', false)
      .order('is_special', { ascending: false })
      .order('store')
      .order('name')
    if (store) query = query.eq('store', store)
    if (search) query = query.ilike('name', `%${search}%`)
    return query
  }

  let menuResult = await makeMenuQuery(categorySchemaAvailable)
  if (categorySchemaAvailable && menuResult.error?.code === '42703') {
    categorySchemaAvailable = false
    menuResult = await makeMenuQuery(false)
  }
  if (menuResult.error) throw menuResult.error

  const items = menuResult.data ?? []
  let addOnQuery = supabase
    .from('menu_items')
    .select(categorySchemaAvailable ? 'id, name, store, category' : 'id, name, store')
    .eq('is_addon', true)
    .order('store')
    .order('name')
  let addOnResult = await addOnQuery
  if (categorySchemaAvailable && addOnResult.error?.code === '42703') {
    categorySchemaAvailable = false
    addOnQuery = supabase
      .from('menu_items')
      .select('id, name, store')
      .eq('is_addon', true)
      .order('store')
      .order('name')
    addOnResult = await addOnQuery
  }
  if (addOnResult.error) throw addOnResult.error
  const addOnItems = addOnResult.data ?? []
  const availableCount = items.filter((item) => item.is_available).length
  const specialCount = items.filter((item) => item.is_special).length
  const today = new Date().toLocaleDateString('en-US', {
    timeZone: 'Asia/Manila',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  return (
    <>
      <section className="hero admin-hero menu-hero">
        <div className="container">
          <div className="hero-top">
            <div className="hero-text">
              <p className="greeting">VMES administrator</p>
              <h1>Menu management</h1>
              <p className="admin-hero-copy">Choose which items customers can see and order.</p>
            </div>
            <div className="menu-hero-date">{today}</div>
          </div>
          <section className="admin-stats" aria-label="Menu summary">
            <article className="admin-stat"><span className="admin-stat-icon">▤</span><span className="admin-stat-value">{items.length}</span><span className="admin-stat-label">Menu items</span></article>
            <article className="admin-stat"><span className="admin-stat-icon">✓</span><span className="admin-stat-value">{availableCount}</span><span className="admin-stat-label">Shown to customers</span></article>
            <article className="admin-stat"><span className="admin-stat-icon">✦</span><span className="admin-stat-value">{specialCount}</span><span className="admin-stat-label">Today’s special</span></article>
            <a className="admin-stat menu-add-shortcut" href="#menu-form"><span className="admin-stat-icon">+</span><span className="admin-stat-value">Add item</span><span className="admin-stat-label">Create a menu item</span></a>
          </section>
        </div>
      </section>

      <main className="container admin-content menu-admin-content">
        <AdminNotice notice={params.notice} />
        {!categorySchemaAvailable && (
          <div className="admin-alert alert-error" role="status">
            Add-on categories are unavailable until you apply 20261205000200_menu_item_sales_categories.sql and 20261205000300_remove_snacks_category.sql to Supabase.
          </div>
        )}
        <section className="menu-form-panel" id="menu-form">
          <div className="menu-form-heading">
            <div>
              <p className="admin-kicker">{editItem ? 'EDIT MENU ITEM' : 'MENU EDITOR'}</p>
              <h2>{editItem ? 'Update menu item' : 'Add a menu item'}</h2>
              <p className="menu-form-subtitle">Set the item details, choose a store, and add an optional photo.</p>
            </div>
            {editItem && <Link className="menu-cancel-link" href={`/admin/menu${filterQuery ? `?${filterQuery}` : ''}#menu-form`}>Cancel edit</Link>}
          </div>

          <form action={saveMenuItem} className={`menu-item-form${categorySchemaAvailable ? ' menu-category-enabled' : ''}`}>
            <input type="hidden" name="id" value={editItem?.id ?? ''} />
            <input type="hidden" name="return_store" value={store} />
            <input type="hidden" name="return_search" value={search} />
            <label className="menu-field menu-name-field">
              <span>Item name</span>
              <input type="text" name="name" maxLength="100" required defaultValue={editItem?.name ?? ''} placeholder="e.g. Chicken Adobo" />
            </label>
            <label className="menu-field menu-price-field">
              <span>Price (₱)</span>
              <input type="number" name="price" min="0.01" max="999999.99" step="0.01" required defaultValue={editItem?.price ?? ''} placeholder="65.00" />
            </label>
            <label className="menu-field menu-stock-field">
              <span>Servings in stock</span>
              <input type="number" name="stock_quantity" min="0" max="9999999" step="1" defaultValue={editItem?.stock_quantity ?? ''} placeholder="Leave blank for untracked" />
            </label>
            <label className="menu-field menu-store-field">
              <span>Store</span>
              <select name="store" required defaultValue={editItem?.store || store || 'VMES'}>
                {STORES.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            {categorySchemaAvailable && (
              <label className="menu-field menu-category-field">
                <span>Sales category</span>
                <select name="category" defaultValue={editItem?.category || ''}>
                  <option value="">Uncategorized</option>
                  {MENU_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </label>
            )}
            <div className="menu-field menu-image-field">
              <div className="menu-image-heading">
                <label htmlFor="menu-image-upload">Item photo</label>
                <small>JPG, PNG or WebP · up to 5 MB</small>
              </div>
              <input id="menu-image-upload" type="file" name="image" accept=".jpg,.jpeg,.png,.webp" />
              <small className="menu-image-hint">{editItem ? 'Leave empty to keep the current photo.' : 'Optional — a clear food photo helps customers choose.'}</small>
              {editItem?.image && (
                <div className="menu-current-image">
                  <Image unoptimized width={44} height={44} src={menuImageUrl(editItem.image)} alt={`Current photo for ${editItem.name}`} />
                  <label className="menu-check"><input type="checkbox" name="remove_image" /><span>Remove current image</span></label>
                </div>
              )}
            </div>
            <div className="menu-options">
              <label className="menu-check"><input type="checkbox" name="is_available" defaultChecked={editItem?.is_available ?? true} /><span>Show on customer menu and allow orders</span></label>
              <label className="menu-check"><input type="checkbox" name="is_special" defaultChecked={editItem?.is_special ?? false} /><span>Set as today’s special</span></label>
            </div>
            <button className="menu-primary-button" type="submit">{editItem ? 'Save changes' : 'Add menu item'}</button>
          </form>
        </section>

        <section className="admin-user-panel menu-list-panel" id="menu-list">
          <div className="admin-panel-heading">
            <div>
              <p className="admin-kicker">CANTEEN MENU</p>
              <h2>Menu items</h2>
              <p>Choose which items appear on the customer menu.</p>
            </div>
            <span className="admin-result-count">{items.length} items</span>
          </div>
          <MenuFilters key={`${store}:${search}`} search={search} store={store} stores={STORES} />

          <div className="admin-table-wrap">
            <table className={`admin-user-table menu-table${categorySchemaAvailable ? ' menu-table-with-category' : ' menu-table-without-category'}`}>
              <colgroup>
                <col className="menu-col-item" />
                <col className="menu-col-image" />
                <col className="menu-col-store" />
                {categorySchemaAvailable && <col className="menu-col-category" />}
                <col className="menu-col-price" />
                <col className="menu-col-stock" />
                <col className="menu-col-availability" />
                <col className="menu-col-special" />
                <col className="menu-col-actions" />
              </colgroup>
              <thead><tr><th>ITEM</th><th>IMAGE</th><th>STORE</th>{categorySchemaAvailable && <th>CATEGORY</th>}<th>PRICE</th><th>STOCK</th><th>AVAILABILITY</th><th>SPECIAL</th><th>ACTIONS</th></tr></thead>
              <tbody>
                {items.length === 0 && <tr><td className="admin-empty" colSpan={categorySchemaAvailable ? 9 : 8}>{search || store ? 'No menu items match these filters.' : 'No menu items found. Add your first item above.'}</td></tr>}
                {items.map((item) => (
                  <tr key={item.id}>
                    <td><strong className="menu-item-name">{item.name}</strong></td>
                    <td>{item.image ? <Image unoptimized width={44} height={44} className="menu-table-image" src={menuImageUrl(item.image)} alt="" /> : <span className="menu-not-special">—</span>}</td>
                    <td><span className="menu-store-badge">{item.store}</span></td>
                    {categorySchemaAvailable && <td>{item.category || 'Uncategorized'}</td>}
                    <td className="menu-price">₱{Number(item.price).toFixed(2)}</td>
                    <td>{item.stock_quantity === null ? <span className="menu-not-special">Not tracked</span> : <strong>{item.stock_quantity} servings</strong>}</td>
                    <td><span className={`admin-status-badge status-${item.is_available ? 'active' : 'inactive'}`}><i />{item.is_available ? 'Available' : 'Sold out'}</span></td>
                    <td>{item.is_special ? <span className="menu-special-badge">Today’s special</span> : <span className="menu-not-special">—</span>}</td>
                    <td>
                      <div className="menu-row-actions">
                        <Link className="menu-edit-button" href={`/admin/menu?edit=${item.id}${filterQuery ? `&${filterQuery}` : ''}#menu-form`}>Edit</Link>
                        <form action={changeMenuItem}>
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="action" value="toggle_available" />
                          <input type="hidden" name="store" value={store} />
                          <input type="hidden" name="search" value={search} />
                          <button className="menu-toggle-button" type="submit">{item.is_available ? 'Mark sold out' : 'Make available'}</button>
                        </form>
                        <form action={changeMenuItem}>
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="action" value="toggle_special" />
                          <input type="hidden" name="store" value={store} />
                          <input type="hidden" name="search" value={search} />
                          <button className="menu-toggle-button special-toggle" type="submit">{item.is_special ? 'Remove special' : 'Set special'}</button>
                        </form>
                        <form action={changeMenuItem}>
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="action" value="delete_item" />
                          <input type="hidden" name="store" value={store} />
                          <input type="hidden" name="search" value={search} />
                          <ConfirmMenuDelete itemName={item.name} />
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {addOnItems.length > 0 && (
            <section className="menu-addon-categories" aria-labelledby="addon-category-heading">
              <div className="admin-panel-heading">
                <div>
                  <p className="admin-kicker">DRINKS AND ADD-ONS</p>
                  <h2 id="addon-category-heading">Add-on categories</h2>
                </div>
                <span className="admin-result-count">{addOnItems.length} items</span>
              </div>
              <div className="admin-table-wrap">
                <table className="admin-user-table">
                  <thead><tr><th>ITEM</th><th>STORE</th><th>CATEGORY</th></tr></thead>
                  <tbody>
                    {addOnItems.map((item) => (
                      <tr key={item.id}>
                        <td><strong className="menu-item-name">{item.name}</strong></td>
                        <td><span className="menu-store-badge">{item.store}</span></td>
                        <td>
                          {categorySchemaAvailable ? (
                            <form action={setMenuItemCategory} className="menu-category-form">
                              <input type="hidden" name="id" value={item.id} />
                              <input type="hidden" name="store" value={store} />
                              <input type="hidden" name="search" value={search} />
                              <label className="sr-only" htmlFor={`addon-category-${item.id}`}>Category for {item.name}</label>
                              <select id={`addon-category-${item.id}`} name="category" defaultValue={item.category ?? ''}>
                                <option value="">Uncategorized</option>
                                {MENU_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                              </select>
                              <button className="admin-save-button" type="submit">Save</button>
                            </form>
                          ) : <span className="menu-not-special">Uncategorized</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </section>

        <footer className="admin-footer"><span>&copy; {new Date().getFullYear()} VMES &ndash; De La Salle Araneta University</span><span>For God and Country</span></footer>
      </main>
    </>
  )
}
