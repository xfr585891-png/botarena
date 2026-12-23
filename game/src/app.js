// app.js — BotArena screens: arena, replay, leaderboard, version
// comparison and developer page, all driven by the real duel engine.
import { runDuel, runLeague, compareVersions, flatRows, exportDuelLogJson, importDuelLogJson } from './engine.js';
import { BUILT_IN_BOTS, botByName } from './bots.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);

function fillBots(sel, value) {
  sel.innerHTML = BUILT_IN_BOTS.map(b => `<option ${b.name === value ? 'selected' : ''}>${b.name}</option>`).join('');
}
fillBots($('botA'), params.get('a') || 'Sprint');
fillBots($('botB'), params.get('b') || 'Taktik');
fillBots($('botX'), 'Sprint');
fillBots($('botY'), 'Sprint v2');
if (params.get('seed')) { $('seed').value = params.get('seed'); $('replaySeed').value = params.get('seed'); }

let log = null, step = 0, timer = null;

function seatBotName(row, seat) {
  // Leg 1: A in seat 0. Leg 2: seats swapped, B in seat 0.
  if (row.leg === 1) return seat === 0 ? log.botA : log.botB;
  return seat === 0 ? log.botB : log.botA;
}

function stateAt(n) {
  const rows = flatRows(log);
  const shown = rows.slice(0, n);
  const totals = { [log.botA]: 0, [log.botB]: 0 };
  const caps = { [log.botA]: 24, [log.botB]: 24 };
  for (const row of shown) {
    if (row.leg === 1 && row.order === 1) { caps[log.botA] = 24; caps[log.botB] = 24; }
    if (row.leg === 2 && row.order === 1) { caps[log.botA] = 24; caps[log.botB] = 24; }
    caps[seatBotName(row, 0)] = row.capacityAfter[0];
    caps[seatBotName(row, 1)] = row.capacityAfter[1];
    if (row.winnerSeat !== null) totals[seatBotName(row, row.winnerSeat)] += row.profit;
  }
  return { rows, totals, caps, current: rows[n - 1] || null };
}

function botCard(name, totals, caps, done) {
  const bot = botByName(name);
  const isWinner = done && log.winner === name;
  return `<div class="bot-card ${isWinner ? 'winner' : ''}">
    <h2>${name} ${isWinner ? '👑' : ''}</h2><div class="blurb">${bot.blurb}</div>
    <div class="big-score">${totals[name]}</div><div>points</div>
    <div class="capbar"><div style="width:${caps[name] / 24 * 100}%"></div></div>
    <div>capacity left: <b>${caps[name]}</b> / 24</div></div>`;
}

function rowsTable(n, limit) {
  const { rows } = stateAt(n);
  const from = Math.max(0, Math.min(n - 6, rows.length - limit));
  const slice = rows.slice(from, from + limit);
  const body = slice.map((row, k) => {
    const idx = from + k;
    const winnerName = row.winnerSeat === null ? null : seatBotName(row, row.winnerSeat);
    const pill = winnerName === null ? '<span class="pill none">unfilled</span>'
      : `<span class="pill ${winnerName === log.botA ? 'a' : 'b'}">${winnerName} +${row.profit}</span>`;
    return `<tr class="${idx === n - 1 ? 'current' : idx >= n ? 'future' : ''}">
      <td>L${row.leg} #${row.order}</td><td>📦 ${row.size}</td><td>${row.ceiling}</td><td>${row.cost}</td>
      <td class="${row.winnerSeat === 0 ? 'win' : ''}">${seatBotName(row, 0)}: ${row.bids[0] ?? 'pass'}</td>
      <td class="${row.winnerSeat === 1 ? 'win' : ''}">${seatBotName(row, 1)}: ${row.bids[1] ?? 'pass'}</td>
      <td>${pill}</td><td>${row.reason}</td></tr>`;
  }).join('');
  return `<div class="card"><table><tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Cost</th>
    <th>Seat 0 bid (wins ties)</th><th>Seat 1 bid</th><th>Winner</th><th>Why</th></tr>${body}</table></div>`;
}

function renderBoard(el, n, title) {
  const { totals, caps, current } = stateAt(n);
  const done = n >= 60;
  const legLabel = n === 0 ? 'not started' : n <= 30 ? `leg 1 · order ${n}/30` : `leg 2 (seats swapped) · order ${n - 30}/30`;
  el.innerHTML = `
    <div class="seedline">${title} · seed <b>${log.seed}</b> · duel-log hash <code>${log.hash}</code> · ${legLabel}</div>
    <div class="versus">${botCard(log.botA, totals, caps, done)}
      <div class="vs">VS<br><span style="font-size:15px;color:#93a2c4">${done ? (log.winner === 'draw' ? 'DRAW 🤝' : log.winner + ' wins 🏆') : 'sealed bids 🤫'}</span></div>
      ${botCard(log.botB, totals, caps, done)}</div>
    <div class="progress"><div style="width:${n / 60 * 100}%"></div></div>
    ${current ? `<div class="reason">Order L${current.leg} #${current.order}: 📦 size ${current.size}, ceiling ${current.ceiling}, cost ${current.cost} —
      ${seatBotName(current, 0)} bid <b>${current.bids[0] ?? 'pass'}</b>, ${seatBotName(current, 1)} bid <b>${current.bids[1] ?? 'pass'}</b> →
      <b>${current.winnerSeat === null ? 'nobody' : seatBotName(current, current.winnerSeat) + ' +' + current.profit}</b> (${current.reason})</div>` : ''}
    ${rowsTable(n, 14)}`;
}

function newDuel() {
  stopPlay();
  log = runDuel(botByName($('botA').value), botByName($('botB').value), Number($('seed').value) || 0);
  step = 0;
  $('replaySeed').value = $('seed').value;
  renderBoard($('arenaBoard'), step, '🏟️ Live duel');
  renderBoard($('replayBoard'), step, '⏪ Replay');
  $('replaySlider').value = 0;
}
function setStep(n) {
  step = Math.max(0, Math.min(60, n));
  renderBoard($('arenaBoard'), step, '🏟️ Live duel');
  renderBoard($('replayBoard'), step, '⏪ Replay');
  $('replaySlider').value = step;
}
function stopPlay() { if (timer) clearInterval(timer); timer = null; $('playPause').textContent = '▶ Play'; }

$('newDuel').onclick = newDuel;
$('stepFwd').onclick = () => setStep(step + 1);
$('stepBack').onclick = () => setStep(step - 1);
$('replayFwd').onclick = () => setStep(step + 1);
$('replayBack').onclick = () => setStep(step - 1);
$('replaySlider').oninput = e => setStep(Number(e.target.value));
$('playPause').onclick = () => {
  if (timer) { stopPlay(); return; }
  if (step >= 60) step = 0;
  $('playPause').textContent = '⏸ Pause';
  timer = setInterval(() => { setStep(step + 1); if (step >= 60) stopPlay(); }, Number($('speed').value));
};
$('loadReplay').onclick = () => { $('seed').value = $('replaySeed').value; newDuel(); setStep(60); };

function showScreen(name) {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.screen === name));
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
}
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => showScreen(b.dataset.screen));

function renderLeague() {
  const { rows } = runLeague(BUILT_IN_BOTS, Number($('leagueSeed').value) || 0);
  const medals = ['🥇', '🥈', '🥉'];
  $('leagueBoard').innerHTML = `<div class="card"><h2>🏆 Round-robin leaderboard</h2>
    <p class="hint">${BUILT_IN_BOTS.length} built-in bots · every pair, both seat orders · base seed ${$('leagueSeed').value} · deterministic</p>
    <table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League points</th><th>Avg score / duel</th></tr>
    ${rows.map((r, i) => `<tr><td class="medal">${medals[i] || i + 1}</td><td><b>${r.name}</b></td><td>${r.played}</td>
      <td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td></tr>`).join('')}
    </table></div>`;
}
$('runLeague').onclick = renderLeague;

function renderCompare() {
  const x = botByName($('botX').value), y = botByName($('botY').value);
  const opponents = BUILT_IN_BOTS.filter(b => b.name !== x.name && b.name !== y.name).slice(0, 3);
  const seeds = [11, 42, 137, 1000, 2026];
  const cmp = compareVersions(x, y, opponents, seeds);
  const delta = cmp.yTotal - cmp.xTotal;
  const changed = cmp.matches.flatMap(m => m.changed.map(c => ({ ...c, opponent: m.opponent, seed: m.seed })));
  $('compareBoard').innerHTML = `<div class="card"><h2>🔀 ${x.name} (X) vs ${y.name} (Y) — identical tasks</h2>
    <p>Opponents: ${opponents.map(o => o.name).join(', ')} · seeds: ${seeds.join(', ')} ·
    X total <b>${cmp.xTotal}</b> (${cmp.xWins} duel wins) · Y total <b>${cmp.yTotal}</b> (${cmp.yWins} duel wins) ·
    difference <span class="${delta >= 0 ? 'delta-pos' : 'delta-neg'}">${delta >= 0 ? '+' : ''}${delta} for Y</span></p>
    <table><tr><th>Opponent</th><th>Seed</th><th>X score</th><th>Opp vs X</th><th>Y score</th><th>Opp vs Y</th><th>Changed orders</th></tr>
    ${cmp.matches.map(m => `<tr><td>${m.opponent}</td><td>${m.seed}</td><td>${m.xScore}</td><td>${m.oppVsX}</td>
      <td>${m.yScore}</td><td>${m.oppVsY}</td><td>${m.changed.length}</td></tr>`).join('')}</table>
    <h3>Orders where the result changed (${changed.length})</h3>
    <table><tr><th>Opponent</th><th>Seed</th><th>Order</th><th>Size</th><th>Ceiling</th><th>X bid → result</th><th>Y bid → result</th></tr>
    ${changed.slice(0, 14).map(c => `<tr><td>${c.opponent}</td><td>${c.seed}</td><td>L${c.leg} #${c.order}</td><td>${c.size}</td>
      <td>${c.ceiling}</td><td>${c.xBid ?? 'pass'} → ${c.xResult}</td><td>${c.yBid ?? 'pass'} → ${c.yResult}</td></tr>`).join('')}
    </table></div>`;
}
$('runCompare').onclick = renderCompare;

$('devCode').textContent = `// A BotArena bot: receives the visible state, returns an integer bid or null.
export const myBot = {
  name: 'MyBot',
  blurb: 'What my strategy does, in one line.',
  bid(state) {
    const { order, ordersLeft, capacityLeft, score, opponentScore } = state;
    const cost = 3 * order.size;              // cost: 3 points per unit
    if (capacityLeft < order.size) return null; // cannot carry it: pass
    if (order.ceiling <= cost) return null;     // no valid bid exists
    const margin = ordersLeft <= 3 ? 1 : 4;     // spend capacity late
    const bid = cost + margin;
    return bid <= order.ceiling ? bid : null;   // lowest valid bid wins
  },
};
// Add it to BUILT_IN_BOTS in game/src/bots.js and it appears everywhere:
// arena, replay, leaderboard and version comparison.`;

$('exportLog').onclick = () => {
  const text = exportDuelLogJson(log);
  $('logBox').value = text;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = `botarena-duel-seed-${log.seed}.json`;
  a.click();
  $('devMsg').textContent = `Exported seed ${log.seed}, hash ${log.hash}.`;
};
function importLog(text) {
  try {
    log = importDuelLogJson(text);
    $('botA').value = log.botA; $('botB').value = log.botB;
    $('seed').value = log.seed; $('replaySeed').value = log.seed;
    setStep(60); showScreen('replay');
    $('devMsg').textContent = `Imported seed ${log.seed}, hash ${log.hash}.`;
  } catch (e) { $('devMsg').textContent = 'Import failed: ' + e.message; }
}
$('importText').onclick = () => importLog($('logBox').value);
$('importFile').onchange = async e => { if (e.target.files[0]) importLog(await e.target.files[0].text()); };

newDuel();
renderLeague();
renderCompare();
const startScreen = params.get('screen');
if (startScreen) showScreen(startScreen);
if (params.get('step')) setStep(Number(params.get('step')));
