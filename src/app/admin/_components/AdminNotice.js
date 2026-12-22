const MESSAGES = {
  'account-updated': ['success', 'Account updated successfully.'],
  'last-admin': ['error', 'At least one active admin account must remain.'],
  'account-invalid': ['error', 'The selected account change is invalid.'],
  'account-failed': ['error', 'The account could not be updated. Check that the admin workspace migration is applied.'],
  'id-review-updated': ['success', 'ID document review updated.'],
  'id-review-invalid': ['error', 'The selected ID document review action is invalid.'],
  'id-review-failed': ['error', 'The ID document could not be reviewed. Refresh and try again.'],
  'item-added': ['success', 'Menu item added successfully.'],
  'item-updated': ['success', 'Menu item updated successfully.'],
  'item-action-complete': ['success', 'Menu item updated successfully.'],
  'item-invalid': ['error', 'Check the item name, price, stock, store, availability, and photo fields.'],
  'item-not-found': ['error', 'That menu item was not found. Refresh and try again.'],
  'image-invalid': ['error', 'Choose a JPG, PNG, or WebP image smaller than 5 MB.'],
  'image-upload-failed': ['error', 'The image could not be uploaded. Check the menu bucket policies.'],
  'item-save-failed': ['error', 'The menu item could not be saved. Check the admin migration and menu bucket policies.'],
  'category-save-failed': ['error', 'The menu item was saved, but its sales category was not updated. Check the sales category migrations and try again.'],
  'category-updated': ['success', 'Menu category updated successfully.'],
  'category-invalid': ['error', 'The selected menu item or category is invalid.'],
  'category-update-failed': ['error', 'The menu category could not be updated. Check the menu category migrations and try again.'],
  'category-not-found': ['error', 'That menu item was not found. Refresh and try again.'],
  'item-unavailable': ['error', 'Make the item available before setting it as today’s special.'],
  'action-invalid': ['error', 'The requested menu action is invalid.'],
  'action-failed': ['error', 'The menu item could not be updated. Check the admin workspace migration.'],
  'reservation-updated': ['success', 'Reservation status updated.'],
  'order-received': ['success', 'Scanned order marked Received.'],
  'order-already-received': ['success', 'This order was already marked Received.'],
  'order-not-ready': ['error', 'This order cannot be marked Received until every reservation is Ready.'],
  'order-not-found': ['error', 'No reservations were found for that order QR code.'],
  'order-receive-failed': ['error', 'The scanned order could not be marked Received. Refresh and try again.'],
  'reservation-invalid': ['error', 'The selected reservation or status is invalid.'],
  'reservation-update-failed': ['error', 'The reservation status could not be updated. Refresh and try again.'],
  'reservation-removed': ['success', 'Reservation removed from order management.'],
  'reservation-not-removable': ['error', 'Only completed or cancelled reservations can be removed.'],
  'reservation-remove-failed': ['error', 'The reservation could not be removed. Refresh and try again.'],
}

export default function AdminNotice({ notice }) {
  const message = MESSAGES[notice]
  if (!message) return null

  const [type, text] = message
  return <div className={`admin-alert alert-${type}`} role="status">{text}</div>
}
