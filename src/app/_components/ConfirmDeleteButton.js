'use client'

export default function ConfirmDeleteButton({ children, confirmation, className }) {
  function confirmDelete(event) {
    if (!window.confirm(confirmation)) event.preventDefault()
  }

  return (
    <button className={className} type="submit" onClick={confirmDelete}>
      {children}
    </button>
  )
}
