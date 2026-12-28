'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import LogoutButton from '../logout-button'
import InstallAppButton from './InstallAppButton'

const KEY = 'vmes_cart'
const EXTRA_RICE_PRICE = 15
const WATER_PRICE = 20
const POTATO_CORNER_FLAVORS = [
  'Cheese',
  'Sour n Cream',
  'BBQ',
  'White Cheddar',
  'Sweet Corn',
  'Chili BBQ',
  'Chili Cheese',
  'Sour Cheese',
]
const POTATO_CORNER_SIZES = {
  'Flavored Fries - Regular': { size: 'Regular', flavorCount: 1 },
  'Flavored Fries - Large': { size: 'Large', flavorCount: 1 },
  'Flavored Fries - Jumbo': { size: 'Jumbo', flavorCount: 1 },
  'Flavored Fries - Mega': { size: 'Mega', flavorCount: 2 },
  'Flavored Fries - Giga': { size: 'Giga', flavorCount: 2 },
  'Flavored Fries - Tera': { size: 'Tera', flavorCount: 3 },
}
const peso = (n) => '₱' + n.toFixed(2)
const selectedDrinks = (addOns = {}) => Array.isArray(addOns.drinks) ? addOns.drinks : []
const addOnPrice = (addOns = {}) =>
  (addOns.extraRice ? EXTRA_RICE_PRICE : 0)
  + (addOns.water ? WATER_PRICE : 0)
  + selectedDrinks(addOns).reduce((total, drink) => total + Number(drink.price), 0)
const addOnLabels = (addOns = {}) => [
  addOns.extraRice && 'Extra rice',
  addOns.water && 'Water',
  ...selectedDrinks(addOns).map((drink) => drink.name),
].filter(Boolean)
const cartItemKey = (item) =>
  JSON.stringify([
    item.id,
    item.addOns?.extraRice ? 1 : 0,
    item.addOns?.water ? 1 : 0,
    selectedDrinks(item.addOns).map((drink) => drink.id).sort((a, b) => a - b),
    [...(item.flavors ?? [])].sort(),
  ])

export default function MenuBrowser({
  stalls, items, drinkAddOns, special, slots, greeting, isGuest, skipWelcome, profile, canOrder, idReviewStatus, idReviewError, loadError, footer, children,
}) {
  const [stall, setStall] = useState(stalls[0].key)
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [idReviewOpen, setIdReviewOpen] = useState(false)
  const [addOnItem, setAddOnItem] = useState(null)
  const [addOns, setAddOns] = useState({ extraRice: false, drinks: [] })
  const [flavorItem, setFlavorItem] = useState(null)
  const [selectedFlavors, setSelectedFlavors] = useState([])
  const [bump, setBump] = useState(false)
  const [cartNotice, setCartNotice] = useState('')
  const [welcomeOpen, setWelcomeOpen] = useState(isGuest && !skipWelcome)
  const [welcomeClosing, setWelcomeClosing] = useState(false)
  const welcomeButtonRef = useRef(null)

  // Load the saved cart (logged-in users only)
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (!isGuest && canOrder) {
        try {
          const data = JSON.parse(localStorage.getItem(KEY))
          if (Array.isArray(data)) setCart(data)
        } catch {}
      }
      setLoaded(true)
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [isGuest, canOrder])

  // Save the cart whenever it changes
  useEffect(() => {
    if (loaded && !isGuest && canOrder) {
      try { localStorage.setItem(KEY, JSON.stringify(cart)) } catch {}
    }
  }, [cart, loaded, isGuest, canOrder])

  // Escape closes the cart and the modal
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setCartOpen(false)
        setLoginOpen(false)
        setIdReviewOpen(false)
        setAddOnItem(null)
        setFlavorItem(null)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!welcomeOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    welcomeButtonRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [welcomeOpen])

  useEffect(() => {
    if (!cartNotice) return undefined
    const timeout = window.setTimeout(() => setCartNotice(''), 2200)
    return () => window.clearTimeout(timeout)
  }, [cartNotice])

  function addToCart(item) {
    if (isGuest) { setLoginOpen(true); return }
    if (!canOrder) { setIdReviewOpen(true); return }
    if (item.stock_quantity !== null
      && cartQuantityForItem(item.id) >= item.stock_quantity) return
    if (item.store === 'Potato Corner') {
      setFlavorItem(item)
      setSelectedFlavors([])
      return
    }
    if (item.store === 'VMES'
      || item.store === 'VMES Fried Noodles'
      || (item.store === 'Siomai House' && item.name.toLowerCase() === 'pork-shrimp siomai')) {
      setAddOnItem(item)
      setAddOns({ extraRice: false, drinks: [] })
      return
    }

    confirmAddToCart(item, { extraRice: false, drinks: [] })
  }

  function confirmAddToCart(item, selectedAddOns, flavors = []) {
    if (item.stock_quantity !== null
      && cartQuantityForItem(item.id) >= item.stock_quantity) return
    const potatoCornerSize = POTATO_CORNER_SIZES[item.name]
    const configuredItem = {
      id: item.id,
      name: potatoCornerSize ? `${potatoCornerSize.size} Flavored Fries` : item.name,
      store: item.store,
      price: item.price,
      addOns: selectedAddOns,
      flavors,
    }
    const key = cartItemKey(configuredItem)
    setCart((prev) => {
      const found = prev.find((cartItem) => cartItemKey(cartItem) === key)
      if (found) {
        return prev.map((cartItem) =>
          cartItemKey(cartItem) === key ? { ...cartItem, qty: cartItem.qty + 1 } : cartItem
        )
      }
      return [...prev, { ...configuredItem, qty: 1 }]
    })
    setBump(true)
    setTimeout(() => setBump(false), 300)
    setCartNotice(`${configuredItem.name} added to your cart`)
    setAddOnItem(null)
    setFlavorItem(null)
  }

  function changeQty(key, delta) {
    setCart((prev) =>
      prev.map((item) => {
        if (cartItemKey(item) !== key) return item
        const stockQuantity = items.find((menuItem) => menuItem.id === item.id)?.stock_quantity
        const totalForMenuItem = prev
          .filter((cartItem) => cartItem.id === item.id)
          .reduce((quantity, cartItem) => quantity + cartItem.qty, 0)
        if (delta > 0 && stockQuantity !== null && stockQuantity !== undefined && totalForMenuItem >= stockQuantity) return item
        return { ...item, qty: item.qty + delta }
      })
        .filter((item) => item.qty > 0)
    )
  }

  function removeItem(key) {
    setCart((prev) => prev.filter((item) => cartItemKey(item) !== key))
  }

  const count = cart.reduce((n, c) => n + c.qty, 0)
  const total = cart.reduce((n, c) => n + c.qty * (c.price + addOnPrice(c.addOns)), 0)
  const cartQuantityForItem = (id) => cart
    .filter((cartItem) => cartItem.id === id)
    .reduce((quantity, cartItem) => quantity + cartItem.qty, 0)
  const current = stalls.find((s) => s.key === stall)
  const visibleItems = items.filter(
    (i) => i.store === stall && i.name.toLowerCase().includes(query.trim().toLowerCase())
  )
  const selectedPotatoCornerSize = flavorItem ? POTATO_CORNER_SIZES[flavorItem.name] : null
  const loginHref = isGuest ? '/login' : '/orders'

  function closeWelcome() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setWelcomeOpen(false)
      return
    }
    setWelcomeClosing(true)
  }

  return (
    <div className={`dash${cartOpen ? ' cart-open' : ''}${welcomeClosing ? ' welcome-leaving' : ''}`}>
      {welcomeOpen && (
        <section
          className={`welcome-screen${welcomeClosing ? ' closing' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="welcome-title"
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && event.animationName === 'welcome-screen-out') {
              setWelcomeOpen(false)
              setWelcomeClosing(false)
            }
          }}
        >
          <div className="welcome-content">
            <img className="welcome-logo" src="/logo.png" alt="De La Salle Araneta University seal" />
            <div className="welcome-copy">
              <p>De La Salle Araneta University</p>
              <h1 id="welcome-title">Welcome to VMES Canteen</h1>
              <span>Reserve your favorite meals quickly and easily.</span>
            </div>
            <button
              ref={welcomeButtonRef}
              className="welcome-start"
              type="button"
              onClick={closeWelcome}
            >
              Start Ordering <span aria-hidden="true">→</span>
            </button>
          </div>
        </section>
      )}
      {welcomeClosing && (
        <span className="welcome-canvas" aria-hidden="true" />
      )}
      <div hidden={welcomeOpen}>
        {cartNotice && (
          <div className="kiosk-toast" role="status" aria-live="polite">
            <span aria-hidden="true">✓</span>
            {cartNotice}
          </div>
        )}
      <header className="d-top">
        <div className="d-wrap d-top-in">
          <Link className="d-brand" href="/">
            <img src="/logo.png" alt="" />
            <span>VMES<small>Canteen Reservation System</small></span>
          </Link>
          <div className="d-top-actions">
            <InstallAppButton />
            {isGuest ? (
              <div className="d-auth">
                <Link className="btn-out" href="/login">Sign in</Link>
                <Link className="btn-g" href="/register">Register</Link>
              </div>
            ) : (
              <div className="d-user" tabIndex={0}>
                <span className="avatar">{(profile?.full_name ?? '?').charAt(0).toUpperCase()}</span>
                <span className="who">
                  <strong>{profile?.full_name}</strong>
                  <small>{profile?.account_type}</small>
                </span>
                <span className="caret">▾</span>
                <div className="u-dd">
                  <Link href="/orders">My orders</Link>
                  {!canOrder && <Link href="/verify-id">Submit DLSAU ID</Link>}
                  <div onClick={() => { try { localStorage.removeItem(KEY) } catch {} }}>
                    <LogoutButton className="out" />
                  </div>
                </div>
              </div>
            )}
          </div>
          <nav className="d-nav" aria-label="Main">
            <a className="active" href="#">Home</a>
            <a href="#menu">Menu</a>
            <a href="#about">About</a>
          </nav>
        </div>
      </header>

      <section className="d-hero">
        <div className="d-wrap">
          <div className="d-hero-in">
            <div className="d-hero-copy">
              <h1>What are you craving <span className="d-hero-accent">today?</span></h1>
              <p className="d-hero-description">
                {greeting}. Explore campus stalls, search the menu, and find your next meal.
              </p>
              <div className="d-search">
                <input
                  type="search"
                  placeholder="Search meals, drinks, snacks"
                  aria-label="Search menu"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <div className="d-hero-actions">
                <a className="d-hero-action-primary" href="#menu">
                  Browse menu <span aria-hidden="true">→</span>
                </a>
                <a className="d-hero-action-secondary" href="#special">View today&apos;s special</a>
                <Link
                  className="d-hero-action-secondary"
                  href={loginHref}
                  onClick={(event) => {
                    if (isGuest) {
                      event.preventDefault()
                      setLoginOpen(true)
                    }
                  }}
                >
                  My QR code
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="d-wrap">
        {isGuest && (
          <div className="guest-bar">
            <span>{"You're browsing as a guest. Sign in to reserve a meal."}</span>
            <Link href="/login">Sign in</Link>
          </div>
        )}
        {loadError && (
          <div className="guest-bar"><span>The menu could not be loaded. Please try again in a moment.</span></div>
        )}
      </div>

      <main className="d-wrap">
        <div className="d-main">
          <aside>
            <div className="card side" id="delivery">
              <h3>Delivery times</h3>
              <p className="side-sub">Choose a time slot when you confirm your order.</p>
              <div className="slots">
                {slots.map((s) => <span className="pill" key={s.id}>{s.label}</span>)}
                {slots.length === 0 && <span className="side-sub">No time slots available.</span>}
              </div>
            </div>
            <div className="card side">
              <h3>Order reminders</h3>
              <ul className="remind">
                <li>Reserve early to secure your preferred time slot.</li>
                <li>Review your cart before confirming your order.</li>
                <li>Keep your QR code ready for verification.</li>
              </ul>
            </div>
            <div className="card side side-help">
              <h3>Need help?</h3>
              <p>For questions about your order, please approach the canteen manager or staff.</p>
            </div>
          </aside>

            <div className="d-special" id="special">
              <div>
                <small>TODAY&apos;S SPECIAL</small>
                {special ? (
                  <>
                    <p>{special.name}</p>
                    <small style={{ display: 'block', marginBottom: 16, color: '#D5E8DC' }}>
                      {special.stallName} · {peso(special.price)}
                    </small>
                    <button
                      className="btn-g"
                      type="button"
                      onClick={() => addToCart(special)}
                      disabled={special.stock_quantity !== null && cartQuantityForItem(special.id) >= special.stock_quantity}
                    >
                      Reserve now
                    </button>
                  </>
                ) : (
                  <p>No special today</p>
                )}
              </div>
            </div>

            <div className="d-head" id="menu"><h2>Where do you want to order from?</h2></div>
            <div className="stall-pick" role="tablist" aria-label="Choose a stall">
              {stalls.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  role="tab"
                  className={`card stall${s.key === stall ? ' active' : ''}`}
                  aria-selected={s.key === stall}
                  onClick={() => setStall(s.key)}
                >
                  <span className="ic">{s.icon}</span>
                  <span className="st-text"><strong>{s.name}</strong><small>{s.desc}</small></span>
                </button>
              ))}
            </div>

            <div className="d-head stall-head"><h3>{current.name} menu</h3></div>
            <div className="d-menu stall-menu" role="tabpanel" key={stall}>
              {visibleItems.length === 0 && (
                <p className="sub">No items are available from this stall right now.</p>
              )}
              {visibleItems.map((it) => {
                const potatoCornerSize = POTATO_CORNER_SIZES[it.name]
                const inCart = cartQuantityForItem(it.id)
                const outOfStock = it.stock_quantity !== null && it.stock_quantity <= inCart
                return (
                  <div className={`card dish${inCart > 0 ? ' selected' : ''}`} key={it.id}>
                    <div className="ph">
                      {it.imageUrl && (
                        <span
                          className="dish-photo"
                          aria-hidden="true"
                          style={{ backgroundImage: `url('${it.imageUrl}')` }}
                        />
                      )}
                      {inCart > 0 && <span className="dish-check" aria-label={`${inCart} in cart`}>✓</span>}
                    </div>
                    <p className="dn">{potatoCornerSize ? `${potatoCornerSize.size} Flavored Fries` : it.name}</p>
                    {potatoCornerSize && (
                      <small className="dish-note">
                        {potatoCornerSize.flavorCount} {potatoCornerSize.flavorCount === 1 ? 'flavor' : 'flavors'}
                      </small>
                    )}
                    <small className="dish-stock" key={`${it.id}-${Math.max(0, it.stock_quantity - inCart)}`}>
                      {it.stock_quantity === null
                        ? 'Stock not tracked'
                        : it.stock_quantity === 0
                          ? 'Sold out'
                          : `${Math.max(0, it.stock_quantity - inCart)} servings left`}
                    </small>
                    <div className="dp">
                      <span>{peso(it.price)}</span>
                      <button
                        className="add"
                        type="button"
                        aria-label={potatoCornerSize
                          ? `Choose flavors for ${potatoCornerSize.size} Flavored Fries`
                          : `Add ${it.name} to cart`}
                        onClick={() => addToCart(it)}
                        disabled={outOfStock}
                      >+</button>
                    </div>
                  </div>
                )
              })}
            </div>

        </div>

        {children}
      </main>

      {footer}

      {/* Floating cart */}
      <button
        className={`cart-fab${bump ? ' bump' : ''}`}
        type="button"
        aria-label="View cart"
        onClick={() => {
          if (isGuest) setLoginOpen(true)
          else if (!canOrder) setIdReviewOpen(true)
          else setCartOpen(true)
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 7h12l-1 13H7L6 7z" /><path d="M9 7a3 3 0 0 1 6 0" />
        </svg>
        <span className="cart-count" key={count} hidden={count === 0}>{count}</span>
      </button>
      <div className="cart-overlay" onClick={() => setCartOpen(false)} />
      <div className="cart-panel" role="dialog" aria-label="Your cart" aria-hidden={!cartOpen}>
        <div className="cp-head">
          <h3>Your cart</h3>
          <button className="cp-close" type="button" aria-label="Close cart" onClick={() => setCartOpen(false)}>×</button>
        </div>
        <ul className="cp-list">
          {cart.map((it) => (
            <li className="ci" key={cartItemKey(it)}>
              <div className="ci-info">
                <strong>{it.name}</strong>
                <span>{peso(it.price + addOnPrice(it.addOns))} each</span>
                {addOnLabels(it.addOns).length > 0 && (
                  <small className="ci-addons">
                    Includes {addOnLabels(it.addOns).join(' + ')}
                  </small>
                )}
                {it.flavors?.length > 0 && (
                  <small className="ci-flavors">Flavors: {it.flavors.join(', ')}</small>
                )}
                <button className="ci-rm" type="button" onClick={() => removeItem(cartItemKey(it))}>Remove</button>
              </div>
              <div className="qty">
                <button type="button" aria-label={`Decrease ${it.name}`} onClick={() => changeQty(cartItemKey(it), -1)}>−</button>
                <b key={it.qty}>{it.qty}</b>
                <button
                  type="button"
                  aria-label={`Increase ${it.name}`}
                  onClick={() => changeQty(cartItemKey(it), 1)}
                  disabled={items.find((menuItem) => menuItem.id === it.id)?.stock_quantity !== null
                    && items.find((menuItem) => menuItem.id === it.id)?.stock_quantity !== undefined
                    && cartQuantityForItem(it.id) >= items.find((menuItem) => menuItem.id === it.id)?.stock_quantity}
                >+</button>
              </div>
              <span className="ci-total">{peso(it.qty * (it.price + addOnPrice(it.addOns)))}</span>
            </li>
          ))}
        </ul>
        <p className="cp-empty" hidden={cart.length > 0}>Your cart is empty. Tap + on an item to add it.</p>
        <div className="cp-foot">
          <div className="cp-total"><span>Total</span><strong key={total}>{peso(total)}</strong></div>
          <Link
            className="btn-g"
            href="/checkout"
            aria-disabled={!cart.length}
            tabIndex={cart.length ? 0 : -1}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: cart.length ? 1 : 0.45, pointerEvents: cart.length ? 'auto' : 'none' }}
          >
            Proceed to checkout
          </Link>
        </div>
      </div>

      {addOnItem && (
        <div className="addon-modal" onClick={(event) => { if (event.target === event.currentTarget) setAddOnItem(null) }}>
          <section className="addon-box" role="dialog" aria-modal="true" aria-labelledby="addon-title">
            <p className="addon-kicker">
              {addOnItem.store === 'VMES'
                ? 'VMES CANTEEN'
                : addOnItem.store === 'VMES Fried Noodles'
                  ? 'VMES FRIED NOODLES'
                  : 'SIOMAI HOUSE'}
            </p>
            <h3 id="addon-title">
              {addOnItem.store === 'VMES'
                ? `Add extras to ${addOnItem.name}`
                : addOnItem.store === 'VMES Fried Noodles'
                  ? `Add dimsum toppings to ${addOnItem.name}`
                  : `Add rice to ${addOnItem.name}`}
            </h3>
            <p className="addon-description">
              {addOnItem.store === 'VMES'
                ? 'Choose any extras for this meal. They’ll be charged per serving.'
                : addOnItem.store === 'VMES Fried Noodles'
                  ? 'Choose any dimsum toppings. Each topping is charged per piece.'
                  : 'Rice is optional and costs ₱15.00 per serving.'}
            </p>
            <div className="addon-options">
              {addOnItem.store !== 'VMES Fried Noodles' && (
                <label className="addon-choice">
                  <span><strong>Extra rice</strong><small>₱15.00 per serving</small></span>
                  <input
                    type="checkbox"
                    checked={addOns.extraRice}
                    onChange={(event) => setAddOns((currentAddOns) => ({ ...currentAddOns, extraRice: event.target.checked }))}
                  />
                </label>
              )}
              {addOnItem.store === 'VMES' && (
                <>
                  <p className="addon-group-title">Drinks <small>Select any; each is charged per serving.</small></p>
                  {drinkAddOns.filter((addOn) => addOn.store === 'VMES').map((drink) => {
                    const selected = addOns.drinks.some((selectedDrink) => selectedDrink.id === drink.id)
                    return (
                      <label className="addon-choice" key={drink.id}>
                        <span><strong>{drink.name}</strong><small>{peso(drink.price)} per serving</small></span>
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={(event) => setAddOns((currentAddOns) => ({
                            ...currentAddOns,
                            drinks: event.target.checked
                              ? [...currentAddOns.drinks, drink]
                              : currentAddOns.drinks.filter((selectedDrink) => selectedDrink.id !== drink.id),
                          }))}
                        />
                      </label>
                    )
                  })}
                </>
              )}
              {addOnItem.store === 'VMES Fried Noodles' && (
                <>
                  <p className="addon-group-title">Dimsum toppings <small>Select any; each is charged per piece.</small></p>
                  {drinkAddOns
                    .filter((addOn) => addOn.store === 'VMES Fried Noodles')
                    .map((topping) => {
                      const selected = addOns.drinks.some((selectedTopping) => selectedTopping.id === topping.id)
                      return (
                        <label className="addon-choice" key={topping.id}>
                          <span><strong>{topping.name}</strong><small>{peso(topping.price)} per piece</small></span>
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={(event) => setAddOns((currentAddOns) => ({
                              ...currentAddOns,
                              drinks: event.target.checked
                                ? [...currentAddOns.drinks, topping]
                                : currentAddOns.drinks.filter((selectedTopping) => selectedTopping.id !== topping.id),
                            }))}
                          />
                        </label>
                      )
                    })}
                </>
              )}
            </div>
            <div className="addon-actions">
              <button type="button" className="lm-close" onClick={() => setAddOnItem(null)}>Cancel</button>
              <button
                type="button"
                className="btn-g"
                onClick={() => confirmAddToCart(addOnItem, addOns)}
              >
                Add to cart · {peso(Number(addOnItem.price) + addOnPrice(addOns))}
              </button>
            </div>
          </section>
        </div>
      )}

      {flavorItem && selectedPotatoCornerSize && (
        <div className="addon-modal" onClick={(event) => { if (event.target === event.currentTarget) setFlavorItem(null) }}>
          <section className="addon-box" role="dialog" aria-modal="true" aria-labelledby="flavor-title">
            <p className="addon-kicker">POTATO CORNER · {peso(Number(flavorItem.price))}</p>
            <h3 id="flavor-title">Choose flavors for {selectedPotatoCornerSize.size} Flavored Fries</h3>
            <p className="addon-description">
              Select {selectedPotatoCornerSize.flavorCount} {selectedPotatoCornerSize.flavorCount === 1 ? 'flavor' : 'flavors'}.
              {' '}{selectedFlavors.length} of {selectedPotatoCornerSize.flavorCount} selected.
            </p>
            <div className="flavor-options" role="group" aria-label="Flavored fries choices">
              {POTATO_CORNER_FLAVORS.map((flavor) => {
                const isSelected = selectedFlavors.includes(flavor)
                const limitReached = selectedFlavors.length >= selectedPotatoCornerSize.flavorCount
                return (
                  <button
                    className={`flavor-choice${isSelected ? ' selected' : ''}`}
                    type="button"
                    key={flavor}
                    aria-pressed={isSelected}
                    disabled={!isSelected && limitReached}
                    onClick={() => setSelectedFlavors((currentFlavors) => (
                      isSelected
                        ? currentFlavors.filter((selectedFlavor) => selectedFlavor !== flavor)
                        : [...currentFlavors, flavor]
                    ))}
                  >
                    <span>{flavor}</span>
                    <span aria-hidden="true">{isSelected ? '✓' : '+'}</span>
                  </button>
                )
              })}
            </div>
            <div className="addon-actions">
              <button type="button" className="lm-close" onClick={() => setFlavorItem(null)}>Cancel</button>
              <button
                type="button"
                className="btn-g"
                disabled={selectedFlavors.length !== selectedPotatoCornerSize.flavorCount}
                onClick={() => confirmAddToCart(flavorItem, { extraRice: false, drinks: [] }, selectedFlavors)}
              >
                {selectedFlavors.length === selectedPotatoCornerSize.flavorCount
                  ? `Add to cart · ${peso(Number(flavorItem.price))}`
                  : 'Choose all flavors'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Sign-in prompt for guests */}
      {isGuest && loginOpen && (
        <div className="login-modal" onClick={(e) => { if (e.target === e.currentTarget) setLoginOpen(false) }}>
          <div className="lm-box" role="dialog" aria-modal="true" aria-labelledby="lmTitle">
            <h3 id="lmTitle">Please sign in to continue</h3>
            <p>You need a VMES account to add items to your cart and reserve a meal.</p>
            <div className="lm-actions">
              <Link className="btn-g" href="/login">Sign in</Link>
              <Link className="btn-out" href="/register">Register</Link>
              <button type="button" className="lm-close" onClick={() => setLoginOpen(false)}>Keep browsing</button>
            </div>
          </div>
        </div>
      )}
      {!isGuest && !canOrder && idReviewOpen && (
        <div className="login-modal" onClick={(event) => { if (event.target === event.currentTarget) setIdReviewOpen(false) }}>
          <div className="lm-box" role="dialog" aria-modal="true" aria-labelledby="id-review-title">
            <h3 id="id-review-title">{idReviewError ? 'ID review status unavailable' : 'ID approval required'}</h3>
            <p>
              {idReviewError
                ? 'We could not check your DLSAU ID review status. Please try again before ordering.'
                : idReviewStatus === 'pending'
                  ? 'Your DLSAU ID is awaiting admin review. You can browse the menu, but you must wait for approval before ordering.'
                  : 'Submit a DLSAU ID first. You can browse the menu, but you must wait for admin approval before ordering.'}
            </p>
            <div className="lm-actions">
              <Link className="btn-g" href="/verify-id">
                {idReviewStatus === 'pending' ? 'View ID review' : 'Submit DLSAU ID'}
              </Link>
              <button type="button" className="lm-close" onClick={() => setIdReviewOpen(false)}>Keep browsing</button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  )
}