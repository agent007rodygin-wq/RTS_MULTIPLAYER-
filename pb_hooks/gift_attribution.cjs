// The inventory retains its numeric counts. Names are paired with tracked units.
function add(account, id, name) {
  if (typeof name !== 'string' || !name.trim()) return;
  if (!account.giftSenders) account.giftSenders = {};
  if (!Array.isArray(account.giftSenders[id])) account.giftSenders[id] = [];
  account.giftSenders[id].push(name.trim().slice(0, 120));
}

function take(account, id) {
  var senders = account.giftSenders && account.giftSenders[id];
  if (!Array.isArray(senders) || !senders.length) return undefined;
  var name = senders.shift();
  if (!senders.length) delete account.giftSenders[id];
  if (!Object.keys(account.giftSenders).length) delete account.giftSenders;
  return name;
}

function place(account, inventory, id, building) {
  var count = inventory[id];
  if (!Number.isSafeInteger(count) || count < 1) throw new Error('GIFT_NOT_IN_INVENTORY');
  inventory[id] = count - 1;
  delete building.fromGiftInventory;
  delete building.giftSenderName;
  var name = take(account, id);
  if (name) building.giftSenderName = name;
}

module.exports = { add: add, take: take, place: place };
