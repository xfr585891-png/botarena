// engine.js — deterministic sealed-bid duel engine for BotArena.
// Rules: 30 delivery orders, size 1-5 capacity, price ceiling 8-28 points.
// Each bot starts each leg with 24 capacity. A bid is valid only above cost
// (3 points per capacity unit), at or below the ceiling, with capacity left.
// Lowest valid bid wins; equal bids go to seat 0 (fixed seat priority).
// The winner spends capacity and earns bid - cost. The same order sequence
// is played twice with seats swapped; higher total score wins the duel.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

export function seededRandom(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(text) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + text.charCodeAt(i) * (i + 7), 0x85ebca6b) >>> 0;
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 12);
}

export function makeOrders(seed) {
  const rand = seededRandom(seed * 2654435761);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rand() * 5);
    const ceiling = 8 + Math.floor(rand() * 21); // 8..28
    orders.push({ index: i + 1, size, ceiling });
  }
  return orders;
}

function validBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > COST_PER_UNIT * order.size &&
    bid <= order.ceiling && capacityLeft >= order.size;
}

// One leg: seatBots[0] sits in seat 0 (wins ties), seatBots[1] in seat 1.
export function playLeg(orders, seatBots, seed, leg) {
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const rows = [];
  orders.forEach((order, i) => {
    const bids = seatBots.map((bot, seat) => {
      const state = {
        order, ordersLeft: ORDERS_PER_DUEL - i, leg,
        capacityLeft: capacity[seat], score: score[seat],
        opponentScore: score[1 - seat], seed, seat,
        random: seededRandom(seed * 97 + leg * 1009 + i * 31 + seat * 7),
      };
      const bid = bot.bid(state);
      return validBid(bid, order, capacity[seat]) ? bid : null;
    });
    let winner = null, reason;
    if (bids[0] === null && bids[1] === null) reason = 'no valid bid — order unfilled';
    else if (bids[1] === null) { winner = 0; reason = 'only seat 0 bid validly'; }
    else if (bids[0] === null) { winner = 1; reason = 'only seat 1 bid validly'; }
    else if (bids[0] < bids[1]) { winner = 0; reason = 'lowest valid bid'; }
    else if (bids[1] < bids[0]) { winner = 1; reason = 'lowest valid bid'; }
    else { winner = 0; reason = 'equal bids — seat 0 priority'; }
    let profit = 0;
    if (winner !== null) {
      profit = bids[winner] - COST_PER_UNIT * order.size;
      capacity[winner] -= order.size;
      score[winner] += profit;
    }
    rows.push({
      leg, order: order.index, size: order.size, ceiling: order.ceiling,
      cost: COST_PER_UNIT * order.size,
      bids: [...bids], winnerSeat: winner, profit, reason,
      capacityAfter: [...capacity], scoreAfter: [...score],
    });
  });
  return { rows, score, capacity };
}

// Full duel: leg 1 A in seat 0, leg 2 seats swapped, same order sequence.
export function runDuel(botA, botB, seed) {
  const orders = makeOrders(seed);
  const leg1 = playLeg(orders, [botA, botB], seed, 1);
  const leg2 = playLeg(orders, [botB, botA], seed, 2);
  const totalA = leg1.score[0] + leg2.score[1];
  const totalB = leg1.score[1] + leg2.score[0];
  const log = {
    app: 'BotArena', version: 1, seed,
    botA: botA.name, botB: botB.name,
    seatPriority: 'seat 0 wins equal bids',
    orders, legs: [leg1.rows, leg2.rows],
    totals: { [botA.name]: totalA, [botB.name]: totalB },
    winner: totalA === totalB ? 'draw' : (totalA > totalB ? botA.name : botB.name),
  };
  log.hash = hashString(JSON.stringify({ ...log, hash: undefined }));
  return log;
}

export function flatRows(log) {
  return [...log.legs[0], ...log.legs[1]];
}

// Round-robin: every pair, both seat orders (runDuel already swaps seats,
// so each pairing is played on two seeds, once per starting seat order).
export function runLeague(bots, baseSeed) {
  const table = new Map(bots.map(b => [b.name,
    { name: b.name, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0 }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    for (const [x, y, s] of [[bots[i], bots[j], baseSeed + i * 100 + j],
                              [bots[j], bots[i], baseSeed + 5000 + i * 100 + j]]) {
      const log = runDuel(x, y, s);
      duels.push(log);
      const tx = table.get(x.name), ty = table.get(y.name);
      tx.played++; ty.played++;
      tx.scoreFor += log.totals[x.name]; ty.scoreFor += log.totals[y.name];
      if (log.winner === 'draw') { tx.draws++; ty.draws++; tx.points++; ty.points++; }
      else if (log.winner === x.name) { tx.wins++; ty.losses++; tx.points += 3; }
      else { ty.wins++; tx.losses++; ty.points += 3; }
    }
  }
  const rows = [...table.values()].map(r => ({ ...r, avgScore: r.scoreFor / r.played }));
  rows.sort((a, b) => b.points - a.points || b.avgScore - a.avgScore);
  return { rows, duels };
}

// Version comparison: X and Y face the same three opponents on the same seeds.
export function compareVersions(botX, botY, opponents, seeds) {
  const matches = [];
  for (const opp of opponents) for (const seed of seeds) {
    const lx = runDuel(botX, opp, seed);
    const ly = runDuel(botY, opp, seed);
    const changed = [];
    const rx = flatRows(lx), ry = flatRows(ly);
    rx.forEach((row, k) => {
      const wx = row.winnerSeat === null ? 'none' : (row.leg === 1 ? (row.winnerSeat === 0 ? 'X' : 'opp') : (row.winnerSeat === 1 ? 'X' : 'opp'));
      const wy = ry[k].winnerSeat === null ? 'none' : (ry[k].leg === 1 ? (ry[k].winnerSeat === 0 ? 'Y' : 'opp') : (ry[k].winnerSeat === 1 ? 'Y' : 'opp'));
      if (wx !== wy || row.bids[0] !== ry[k].bids[0]) {
        changed.push({ leg: row.leg, order: row.order, size: row.size, ceiling: row.ceiling,
          xBid: row.leg === 1 ? row.bids[0] : row.bids[1],
          yBid: ry[k].leg === 1 ? ry[k].bids[0] : ry[k].bids[1],
          xResult: wx, yResult: wy });
      }
    });
    matches.push({ opponent: opp.name, seed,
      xScore: lx.totals[botX.name], oppVsX: lx.totals[opp.name],
      yScore: ly.totals[botY.name], oppVsY: ly.totals[opp.name],
      xWon: lx.winner === botX.name, yWon: ly.winner === botY.name, changed });
  }
  const sum = k => matches.reduce((a, m) => a + m[k], 0);
  return { matches, xTotal: sum('xScore'), yTotal: sum('yScore'),
    xWins: matches.filter(m => m.xWon).length, yWins: matches.filter(m => m.yWon).length };
}

export function exportDuelLogJson(log) { return JSON.stringify(log, null, 2); }
export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.app !== 'BotArena' || !Array.isArray(log.legs)) throw new Error('not a BotArena duel log');
  return log;
}
