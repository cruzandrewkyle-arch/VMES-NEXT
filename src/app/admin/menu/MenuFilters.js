'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export default function MenuFilters({ search, store, stores }) {
  const router = useRouter()
  const submitTimer = useRef(null)
  const [selectedStore, setSelectedStore] = useState(store)
  const [searchText, setSearchText] = useState(search)

  useEffect(() => () => clearTimeout(submitTimer.current), [])

  function navigateWithFilters(nextStore, nextSearch) {
    const params = new URLSearchParams()
    if (nextStore) params.set('store', nextStore)
    const term = nextSearch.trim().slice(0, 100)
    if (term) params.set('search', term)
    const query = params.toString()
    router.replace(`/admin/menu${query ? `?${query}` : ''}#menu-list`, { scroll: false })
  }

  function scheduleSearch(event) {
    const value = event.currentTarget.value
    setSearchText(value)
    clearTimeout(submitTimer.current)
    submitTimer.current = setTimeout(() => navigateWithFilters(selectedStore, value), 300)
  }

  function changeStore(event) {
    const value = event.currentTarget.value
    setSelectedStore(value)
    clearTimeout(submitTimer.current)
    navigateWithFilters(value, searchText)
  }

  function submitSearch(event) {
    event.preventDefault()
    clearTimeout(submitTimer.current)
    navigateWithFilters(selectedStore, searchText)
  }

  function clearStoreFilter(event) {
    event.preventDefault()
    clearTimeout(submitTimer.current)
    setSelectedStore('')
    navigateWithFilters('', searchText)
  }

  return (
    <form className="menu-item-search" action="/admin/menu#menu-list" method="get" onSubmit={submitSearch}>
      <label htmlFor="store-filter">Filter by store</label>
      <select id="store-filter" name="store" value={selectedStore} onChange={changeStore}>
        <option value="">All stores</option>
        {stores.map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
      <label className="sr-only" htmlFor="menu-item-search">Search menu items by name</label>
      <input
        id="menu-item-search"
        type="search"
        name="search"
        maxLength={100}
        value={searchText}
        placeholder={selectedStore ? 'Search items in this store...' : 'Search items across all stores...'}
        onChange={scheduleSearch}
      />
      {selectedStore && (
        <Link
          href={`/admin/menu${searchText.trim() ? `?search=${encodeURIComponent(searchText.trim())}` : ''}#menu-list`}
          onClick={clearStoreFilter}
        >
          Clear store filter
        </Link>
      )}
    </form>
  )
}
