export const ORDER_QR_PREFIX = 'VMES-ORDER:'
export const ORDER_GROUP_ID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export function makeOrderQrValue(orderGroupId) {
  return `${ORDER_QR_PREFIX}${orderGroupId}`
}

export function parseOrderQrValue(value) {
  if (typeof value !== 'string' || !value.startsWith(ORDER_QR_PREFIX)) return null
  const orderGroupId = value.slice(ORDER_QR_PREFIX.length)
  return ORDER_GROUP_ID_PATTERN.test(orderGroupId) ? orderGroupId : null
}
