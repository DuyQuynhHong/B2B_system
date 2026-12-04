export const orderTypeLabels = {
  POS: 'Bán tại quầy',
  PICKUP: 'Khách tới lấy',
  DELIVERY: 'Giao tận nơi',
};

export function getOrderType(channel: unknown, fulfillmentType: unknown) {
  if (channel === 'POS') {
    return 'POS';
  }

  return fulfillmentType === 'DELIVERY' ? 'DELIVERY' : 'PICKUP';
}
