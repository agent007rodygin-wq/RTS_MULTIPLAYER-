const prices = Object.freeze({
  city: 500000, intercity: 1000000, express: 1500000,
  drivers: 2500, dispatchers: 4000, mechanics: 6000,
});
const busKinds = ['city', 'intercity', 'express'];
const staffKinds = ['drivers', 'dispatchers', 'mechanics'];
const validCount = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;

function readState(data) {
  const saved = data && typeof data.busStation === 'object' && data.busStation || {};
  return {
    fleet: Object.fromEntries(busKinds.map(kind => [kind, validCount(saved.fleet?.[kind])])),
    staff: Object.fromEntries(staffKinds.map(kind => [kind, validCount(saved.staff?.[kind])])),
    spent: validCount(saved.spent),
    receipts: saved.receipts && typeof saved.receipts === 'object' && !Array.isArray(saved.receipts)
      ? Object.fromEntries(Object.entries(saved.receipts).filter(([id, kind]) =>
          /^[a-zA-Z0-9_-]{16,80}$/.test(id) && Object.hasOwn(prices, kind))) : {},
  };
}

function purchase(state, kind, requestId) {
  if (!Object.hasOwn(prices, kind) || typeof requestId !== 'string' ||
      !/^[a-zA-Z0-9_-]{16,80}$/.test(requestId)) throw new Error('INVALID_BUS_STATION_PURCHASE');
  if (state.receipts[requestId]) {
    if (state.receipts[requestId] !== kind) throw new Error('BUS_STATION_REQUEST_REUSED');
    return {state, price: 0, replay: true};
  }
  const field = busKinds.includes(kind) ? 'fleet' : 'staff';
  if (state[field][kind] >= 9999 || !Number.isSafeInteger(state.spent + prices[kind])) {
    throw new Error('BUS_STATION_LIMIT');
  }
  return {
    price: prices[kind], replay: false,
    state: {
      fleet: {...state.fleet}, staff: {...state.staff}, spent: state.spent + prices[kind],
      receipts: {...state.receipts, [requestId]: kind},
      [field]: {...state[field], [kind]: state[field][kind] + 1},
    },
  };
}

module.exports = {prices, readState, purchase};
