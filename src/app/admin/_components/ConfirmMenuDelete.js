'use client'

export default function ConfirmMenuDelete({ itemName }) {
  function confirmDelete(event) {
    if (!window.confirm(`Remove "${itemName}" from the menu? This cannot be undone.`)) {
      event.preventDefault()
    }
  }

  return (
    <button className="menu-delete-button" type="submit" onClick={confirmDelete}>
      Remove
    </button>
  )
}
