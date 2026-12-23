// bots.js — built-in deterministic reference bots and the bot interface.
//
// Bot interface: a bot is { name, blurb, bid(state) } where state is the
// visible state { order:{index,size,ceiling}, ordersLeft, leg, capacityLeft,
// score, opponentScore, seed, seat, random } and bid() returns one integer
// bid, or null to pass. A bid counts only if it is above cost (3 per unit),
// at or below the ceiling, and the bot still has the capacity.

const cost = s => 3 * s.order.size;
const clampBid = (s, bid) => {
  if (s.capacityLeft < s.order.size) return null;
  bid = Math.round(bid);
  if (bid <= cost(s)) bid = cost(s) + 1;
  if (bid > s.order.ceiling) return null;
  return bid;
};

export const botSprint = {
  name: 'Sprint', blurb: 'Bids just above cost to win volume early.',
  bid(s) { return clampBid(s, cost(s) + 1 + (s.order.size >= 4 ? 1 : 0)); },
};

export const botSprintV2 = {
  name: 'Sprint v2', blurb: 'Sprint tuned: saves capacity for fat ceilings late.',
  bid(s) {
    const fat = s.order.ceiling - cost(s) >= 9;
    if (!fat && s.ordersLeft > 8 && s.capacityLeft <= 10) return null;
    return clampBid(s, cost(s) + (fat ? 3 : 1));
  },
};

export const botMarge = {
  name: 'Marge', blurb: 'Bids for margin: only plays orders with headroom.',
  bid(s) {
    const headroom = s.order.ceiling - cost(s);
    if (headroom < 5) return null;
    return clampBid(s, cost(s) + Math.ceil(headroom * 0.55));
  },
};

export const botTaktik = {
  name: 'Taktik', blurb: 'Adapts to remaining capacity, orders left and score gap.',
  bid(s) {
    const pressure = s.capacityLeft / Math.max(1, s.ordersLeft);
    const behind = s.opponentScore - s.score;
    let margin = pressure > 1.2 ? 2 : pressure > 0.6 ? 4 : 7;
    if (behind > 10) margin = Math.max(1, margin - 2);
    if (s.ordersLeft <= 3 && s.capacityLeft >= s.order.size) margin = 1;
    return clampBid(s, cost(s) + margin);
  },
};

export const botZufall = {
  name: 'Zufall-fix', blurb: 'Seeded pseudo-random bids, fully deterministic.',
  bid(s) {
    const r = s.random();
    if (r < 0.18) return null;
    const span = s.order.ceiling - cost(s);
    if (span < 1) return null;
    return clampBid(s, cost(s) + 1 + Math.floor(s.random() * span));
  },
};

export const botSniper = {
  name: 'Sniper', blurb: 'Passes small orders, strikes big ceilings hard.',
  bid(s) {
    const headroom = s.order.ceiling - cost(s);
    if (headroom < 8 && s.ordersLeft > 6) return null;
    return clampBid(s, cost(s) + 2);
  },
};

export const BUILT_IN_BOTS = [botSprint, botSprintV2, botMarge, botTaktik, botZufall, botSniper];
export function botByName(name) { return BUILT_IN_BOTS.find(b => b.name === name) || BUILT_IN_BOTS[0]; }
