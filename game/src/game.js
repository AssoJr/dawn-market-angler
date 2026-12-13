'use strict';
/* =====================================================================
   DAWN MARKET ANGLER — fill the stall orders before the tide turns.

   A floating dawn market, 04:30 to 12:30. Stall boats pin order
   tickets to your mast (species, quantity, deadline, bonus). Earn
   1000 coins before the market closes. The catch: the TIDE CLOCK
   turns every two hours and drags the whole shoal between depth
   layers, so the layer that fed you at dawn is empty water by nine.

   One file, no assets, no network: canvas art, WebAudio blips,
   keyboard + mouse. ?seed=<n> shares a morning, ?shot=1..4 stages
   the screenshot moments, ?autotest=1 lets a bot fish the full day.
   ===================================================================== */

// ---------- deterministic randomness (same seed, same morning) ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const params = new URLSearchParams(location.search);
const SEED = (parseInt(params.get('seed') || '20261213', 10) >>> 0) || 1;
const SHOT = parseInt(params.get('shot') || '0', 10) || 0;
const AUTOTEST = params.get('autotest') === '1';
let rng = mulberry32(SEED);
const rand = (lo, hi) => lo + rng() * (hi - lo);
const irand = (lo, hi) => Math.floor(rand(lo, hi + 1));
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------- the twelve species of the dawn market ----------
// layer: 0 surface, 1 mid-water, 2 deep channel. zone: 0 near, 1 mid, 2 far.
// value = base + perKg * weightKg, before reputation and market swings.
const SPECIES = [
  { name: 'Glass Anchovy',   rarity: 'common',    spawn: 26, layer: 0, zone: 0, base: 14,  perKg: 18, wMin: 0.08, wMax: 0.25, lenMin: 7,  lenMax: 13, legal: 9,  strength: 0.55, color: '#bfe3ea', fin: '#7fb6c4' },
  { name: 'Copper Minnow',   rarity: 'common',    spawn: 24, layer: 0, zone: 1, base: 16,  perKg: 22, wMin: 0.12, wMax: 0.40, lenMin: 8,  lenMax: 15, legal: 10, strength: 0.60, color: '#e0a35c', fin: '#b97a35' },
  { name: 'Firstlight Sardine', rarity: 'common', spawn: 22, layer: 1, zone: 0, base: 17,  perKg: 24, wMin: 0.15, wMax: 0.45, lenMin: 9,  lenMax: 16, legal: 11, strength: 0.65, color: '#9fc6d8', fin: '#5f8fa8' },
  { name: 'Brass Bream',     rarity: 'common',    spawn: 18, layer: 1, zone: 1, base: 20,  perKg: 28, wMin: 0.30, wMax: 0.90, lenMin: 13, lenMax: 24, legal: 16, strength: 0.80, color: '#d8b25e', fin: '#a8843a' },
  { name: 'Moon Mullet',     rarity: 'common',    spawn: 15, layer: 0, zone: 2, base: 22,  perKg: 30, wMin: 0.35, wMax: 1.00, lenMin: 15, lenMax: 27, legal: 18, strength: 0.85, color: '#cfd6e4', fin: '#8d99b5' },
  { name: 'Velvet Catfish',  rarity: 'uncommon',  spawn: 10, layer: 2, zone: 1, base: 40,  perKg: 38, wMin: 0.80, wMax: 2.40, lenMin: 25, lenMax: 48, legal: 30, strength: 1.05, color: '#6b5b7e', fin: '#463a56' },
  { name: 'Coral Drum',      rarity: 'uncommon',  spawn: 9,  layer: 1, zone: 2, base: 42,  perKg: 40, wMin: 0.70, wMax: 2.00, lenMin: 23, lenMax: 44, legal: 28, strength: 1.00, color: '#e07a5f', fin: '#b5502f' },
  { name: 'Salt Lantern',    rarity: 'uncommon',  spawn: 8,  layer: 2, zone: 2, base: 44,  perKg: 44, wMin: 0.50, wMax: 1.50, lenMin: 19, lenMax: 38, legal: 24, strength: 0.95, color: '#f2d38a', fin: '#c9a24d' },
  { name: 'Tide Runner',     rarity: 'uncommon',  spawn: 8,  layer: 0, zone: 2, base: 46,  perKg: 42, wMin: 0.60, wMax: 1.80, lenMin: 22, lenMax: 42, legal: 26, strength: 1.15, color: '#5fb8a6', fin: '#35796b' },
  { name: 'Inkback Eel',     rarity: 'rare',      spawn: 4,  layer: 2, zone: 0, base: 90,  perKg: 50, wMin: 1.00, wMax: 3.00, lenMin: 34, lenMax: 66, legal: 40, strength: 1.25, color: '#3d4a6b', fin: '#232c44' },
  { name: 'Emberfin',        rarity: 'rare',      spawn: 4,  layer: 1, zone: 2, base: 105, perKg: 55, wMin: 0.90, wMax: 2.60, lenMin: 26, lenMax: 50, legal: 32, strength: 1.30, color: '#f08a3c', fin: '#c2541d' },
  { name: 'King Lanternfish', rarity: 'legendary', spawn: 1.2, layer: 2, zone: 2, base: 230, perKg: 60, wMin: 2.50, wMax: 6.00, lenMin: 45, lenMax: 85, legal: 55, strength: 1.55, color: '#ffe9a3', fin: '#d9a83c' },
];
const STALLS = ['Grill Boat Sari', 'Soup Raft Mak Tin', 'Satay Skiff Pak Jo', 'Noodle Pontoon', 'Sambal Barge', 'Porridge Canoe', 'Tea Raft Lian', 'Fried-Rice Hull'];
const LAYERS = ['SURFACE', 'MID-WATER', 'DEEP CHANNEL'];
const ZONES = ['NEAR', 'MID', 'FAR'];
const BAITS = [
  { name: 'Rice Husk', cost: 0, biteMul: 1.0, rareMul: 1.0 },
  { name: 'Shrimp Paste', cost: 60, biteMul: 0.78, rareMul: 1.5 },
  { name: 'Golden Roe', cost: 160, biteMul: 0.62, rareMul: 2.3 },
];
const SHOP = [
  { id: 'bait1', name: 'Shrimp Paste bait', cost: 60, desc: 'bites sooner, rarer fish notice you' },
  { id: 'hook', name: 'Sharp Hook', cost: 90, desc: 'longer strike window, faster reel' },
  { id: 'line', name: 'Braided Line', cost: 130, desc: 'tension cap 100 -> 135 before a snap' },
  { id: 'bait2', name: 'Golden Roe bait', cost: 160, desc: 'the rare ones come looking for it' },
  { id: 'lantern', name: 'Market Lantern', cost: 100, desc: 'stalls pay +12%, dawn rares glow closer' },
];

// ---------- tide clock: turns every two game-hours ----------
// shift moves every species' effective layer; favoured is the layer the
// shoal crowds into, shown on the dial so the player can plan a cast.
const TIDES = [
  { name: 'LOW TIDE', shift: 1, favoured: 2, note: 'fish crowd the deep channel' },
  { name: 'RISING TIDE', shift: -1, favoured: 0, note: 'rising water lifts fish to the surface' },
  { name: 'HIGH TIDE', shift: 0, favoured: 1, note: 'the shoal spreads through mid-water' },
  { name: 'FALLING TIDE', shift: 1, favoured: 2, note: 'falling water drags fish back deep' },
];
const DAY_START = 4 * 60 + 30;        // 04:30
const DAY_END = 12 * 60 + 30;         // 12:30
const GOAL = 1000;
const tideAt = (mins) => TIDES[clamp(Math.floor((mins - DAY_START) / 120), 0, 3)];
const effLayer = (sp, mins) => clamp(sp.layer + tideAt(mins).shift, 0, 2);
const fmtClock = (mins) => {
  const m = Math.floor(mins);
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
};

// ---------- game state ----------
let S;
function newMorning() {
  rng = mulberry32(SEED);
  S = {
    clock: DAY_START, coins: 50, earned: 0, spent: 0, rep: 0,
    state: 'ready',            // ready | charging | waiting | bite | reeling | landed | over
    depth: 1, bait: 0, owned: { bait1: false, bait2: false, hook: false, line: false, lantern: false },
    power: 0, powerDir: 1, castZone: 1, bobX: 800, bobY: 430,
    biteIn: 0, nibbleAt: 0, biteWindow: 0, hooked: null,
    tension: 0, progress: 0, surgePhase: 'calm', surgeT: 2, holding: false,
    landedFish: null, crate: [], orders: [], log: [],
    caught: 0, kept: 0, released: 0, snapped: 0, missed: 0,
    ordersFilled: 0, ordersExpired: 0, best: null,
    paused: false, muted: false, shopOpen: false, won: false,
    banner: '', bannerT: 0, splash: [], t: 0, lastTide: 'LOW TIDE',
  };
  for (let i = 0; i < 3; i++) S.orders.push(makeOrder());
  log('04:30 — market wakes. Three tickets on the mast.');
  log('Earn 1000 coins by 12:30. Watch the tide dial.');
}
function log(msg) {
  S.log.push(msg);
  if (S.log.length > 30) S.log.shift();
}
function banner(msg) { S.banner = msg; S.bannerT = 2.6; }

// ---------- order tickets ----------
function makeOrder() {
  // Stalls mostly want the good stuff, sometimes a humble staple.
  const pool = SPECIES.filter((s) => s.rarity !== 'legendary');
  const weights = pool.map((s) => (s.rarity === 'rare' ? 3.2 : s.rarity === 'uncommon' ? 3.6 : 1.6));
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  let sp = pool[0];
  for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll <= 0) { sp = pool[i]; break; } }
  const qty = sp.rarity === 'rare' ? irand(1, 2) : irand(1, 3);
  const avgValue = sp.base + sp.perKg * (sp.wMin + sp.wMax) / 2;
  return {
    stall: pick(STALLS), species: sp.name, qty, got: 0,
    deadline: Math.min(DAY_END, S.clock + irand(95, 185)),
    bonus: Math.max(8, Math.round(avgValue * rand(0.30, 0.48))),
  };
}
function refreshOrders() {
  for (let i = 0; i < S.orders.length; i++) {
    const o = S.orders[i];
    if (o.got >= o.qty) {
      S.ordersFilled++;
      log(o.stall + ' ticket complete — the stall cheers!');
      S.orders[i] = makeOrder();
      log('New ticket: ' + S.orders[i].qty + 'x ' + S.orders[i].species + ' for ' + S.orders[i].stall + '.');
    } else if (S.clock > o.deadline && S.clock < DAY_END - 5) {
      S.ordersExpired++;
      S.rep = Math.max(0, S.rep - 1);
      log(o.stall + ' gave up waiting for ' + o.species + '. Ticket torn down.');
      S.orders[i] = makeOrder();
    }
  }
}

// ---------- money ----------
const repMult = () => 1 + Math.min(S.rep, 15) * 0.02 + (S.owned.lantern ? 0.12 : 0);
function fishValue(f) {
  return Math.max(3, Math.round((f.sp.base + f.sp.perKg * f.weight) * repMult()));
}
function pay(amount, why) {
  S.coins += amount;
  S.earned += amount;
  if (why) log('+' + amount + ' coins — ' + why);
  coinSound();
  if (S.earned >= GOAL && S.state !== 'over') endDay(true);
}

// ---------- sound: tiny WebAudio blips, no assets ----------
let audioCtx = null;
function beep(freq, dur, type, gain) {
  if (S.muted || AUTOTEST) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.05, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* silence is fine */ }
}
const castSound = () => beep(520, 0.12, 'triangle', 0.04);
const biteSound = () => { beep(880, 0.09, 'square', 0.035); setTimeout(() => beep(1174, 0.12, 'square', 0.035), 90); };
const coinSound = () => beep(1318, 0.14, 'triangle', 0.045);
const snapSound = () => beep(160, 0.3, 'sawtooth', 0.06);
const warnSound = () => beep(392, 0.16, 'square', 0.04);
const landSound = () => beep(659, 0.2, 'triangle', 0.05);

// ---------- casting: power picks the zone, keys pick the layer ----------
const zoneOfPower = (p) => (p < 38 ? 0 : p < 72 ? 1 : 2);
const zoneX = [565, 805, 1055];
const layerY = [438, 522, 606];
function startCharge() {
  if (S.state !== 'ready' || S.shopOpen || S.paused) return;
  S.state = 'charging'; S.power = 0; S.powerDir = 1;
}
function releaseCast() {
  if (S.state !== 'charging') return;
  S.castZone = zoneOfPower(S.power);
  S.bobX = zoneX[S.castZone] + rand(-46, 46);
  S.bobY = layerY[S.depth];
  S.state = 'waiting';
  // How alive is this patch of water? Species whose tide-shifted layer and
  // home zone match the cast make bites come fast; dead water is slow.
  let life = 0;
  for (const sp of SPECIES) {
    life += sp.spawn * layerMatch(sp) * zoneMatch(sp);
  }
  const bait = BAITS[S.bait];
  S.biteIn = clamp(rand(2.6, 5.2) * bait.biteMul * (17 / Math.max(5, life)), 1.4, 11);
  S.nibbleAt = S.biteIn * rand(0.35, 0.6);
  splash(S.bobX, 372, 10);
  castSound();
  log('Cast ' + ZONES[S.castZone].toLowerCase() + ', ' + LAYERS[S.depth].toLowerCase() + ' layer, ' + bait.name + ' bait.');
}
const layerMatch = (sp) => (effLayer(sp, S.clock) === S.depth ? 1 : Math.abs(effLayer(sp, S.clock) - S.depth) === 1 ? 0.2 : 0.05);
const zoneMatch = (sp) => (sp.zone === S.castZone ? 1 : Math.abs(sp.zone - S.castZone) === 1 ? 0.28 : 0.07);

function rollFish() {
  const bait = BAITS[S.bait];
  const dawnGlow = S.clock < 6 * 60 && S.owned.lantern ? 1.6 : 1;
  const weights = SPECIES.map((sp) => {
    let w = sp.spawn * layerMatch(sp) * zoneMatch(sp);
    if (sp.rarity === 'rare' || sp.rarity === 'legendary') w *= bait.rareMul * dawnGlow;
    return w;
  });
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  let sp = SPECIES[0];
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) { sp = SPECIES[i]; break; } }
  const t = Math.pow(rng(), 0.8);           // most fish middling, few whoppers
  const weight = sp.wMin + (sp.wMax - sp.wMin) * t;
  const len = Math.round(sp.lenMin + (sp.lenMax - sp.lenMin) * t);
  return { sp, weight, len, legal: len >= sp.legal };
}

// ---------- strike and the tension fight ----------
function strike() {
  if (S.state === 'waiting') {
    S.state = 'ready'; S.missed++;
    log('Struck at a shadow — the water goes quiet.');
    banner('Too early!');
    return;
  }
  if (S.state !== 'bite') return;
  S.hooked = rollFish();
  S.state = 'reeling';
  S.tension = 18; S.progress = 0;
  S.surgePhase = 'calm'; S.surgeT = rand(1.5, 2.8);
  splash(S.bobX, 372, 16);
  banner('Hooked! Hold to reel — ease off on the surge!');
}
function updateReel(dt) {
  const f = S.hooked;
  const cap = S.owned.line ? 135 : 100;
  S.surgeT -= dt;
  if (S.surgeT <= 0) {
    if (S.surgePhase === 'calm') { S.surgePhase = 'telegraph'; S.surgeT = 0.65; warnSound(); }
    else if (S.surgePhase === 'telegraph') { S.surgePhase = 'surge'; S.surgeT = rand(0.9, 1.4) * (0.8 + f.sp.strength * 0.25); splash(S.bobX, 372, 12); }
    else { S.surgePhase = 'calm'; S.surgeT = rand(1.6, 3.0) / f.sp.strength; }
  }
  if (S.holding) {
    S.progress += dt * (13.5 - f.sp.strength * 3.2) * (S.owned.hook ? 1.18 : 1);
    S.tension += dt * (13 + f.sp.strength * 11) * (S.surgePhase === 'surge' ? 2.7 : S.surgePhase === 'telegraph' ? 1.5 : 1);
  } else {
    S.tension -= dt * 34;
    S.progress -= dt * (S.surgePhase === 'surge' ? 3.6 : 1.1);
  }
  S.tension = clamp(S.tension, 0, cap + 20);
  S.progress = clamp(S.progress, 0, 100);
  if (S.tension >= cap) {
    S.snapped++; S.state = 'ready'; S.hooked = null; S.holding = false;
    snapSound();
    log('SNAP! The line parts — that one tells stories now.');
    banner('Line snapped!');
    return;
  }
  if (S.progress >= 100) {
    S.landedFish = f; S.hooked = null; S.holding = false;
    S.state = 'landed'; S.caught++;
    if (!S.best || f.weight > S.best.weight) S.best = f;
    landSound(); splash(330, 372, 20);
    log('Landed a ' + f.sp.name + ' — ' + f.weight.toFixed(2) + ' kg, ' + f.len + ' cm' + (f.legal ? '.' : ' (undersized!)'));
  }
}

// ---------- keep, release, crate, shop ----------
function keepFish() {
  if (S.state !== 'landed') return;
  const f = S.landedFish;
  const value = fishValue(f);
  S.kept++;
  const order = S.orders.find((o) => o.species === f.sp.name && o.got < o.qty);
  if (order && f.legal) {
    order.got++;
    pay(value + order.bonus, order.stall + ' pays for the ' + f.sp.name + ' (bonus +' + order.bonus + ')');
    banner(order.stall + ' delighted! +' + (value + order.bonus));
    refreshOrders();
  } else if (!f.legal) {
    S.rep = Math.max(0, S.rep - 2);
    S.crate.push({ f, value: Math.round(value / 2) });
    log('Kept an undersized ' + f.sp.name + ' — the market mutters. Reputation -2.');
    banner('Undersized kept: reputation -2');
  } else if (S.crate.length >= 8) {
    pay(Math.round(value * 0.8), 'crate full, sold the ' + f.sp.name + ' off the side');
  } else {
    S.crate.push({ f, value });
    log(f.sp.name + ' into the crate (worth ~' + value + '). Press C to sell the crate.');
    banner('Into the crate: ' + f.sp.name);
  }
  S.landedFish = null;
  if (S.state !== 'over') S.state = 'ready';
}
function releaseFish() {
  if (S.state !== 'landed') return;
  const f = S.landedFish;
  S.released++;
  const gain = f.legal ? 1 : 2;
  S.rep = Math.min(15, S.rep + gain);
  log('Released the ' + f.sp.name + (f.legal ? '' : ' (undersized — right call)') + '. Reputation +' + gain + '.');
  banner('Released: reputation +' + gain);
  S.landedFish = null;
  S.state = 'ready';
}
function sellCrate() {
  if (!S.crate.length || S.state === 'over') return;
  const total = S.crate.reduce((a, c) => a + c.value, 0);
  const n = S.crate.length;
  S.crate = [];
  pay(total, 'sold ' + n + ' fish from the crate');
  banner('Crate sold: +' + total + ' coins');
}
function buy(item) {
  if (S.owned[item.id]) return;
  if (S.coins < item.cost) { banner('Not enough coins for ' + item.name); return; }
  S.coins -= item.cost; S.spent += item.cost; S.owned[item.id] = true;
  if (item.id === 'bait1') S.bait = Math.max(S.bait, 1);
  if (item.id === 'bait2') S.bait = 2;
  log('Bought ' + item.name + ' for ' + item.cost + ' coins.');
  banner(item.name + ' fitted!');
  coinSound();
}
function cycleBait() {
  const ownedMax = S.owned.bait2 ? 2 : S.owned.bait1 ? 1 : 0;
  S.bait = (S.bait + 1) % (ownedMax + 1);
  banner('Bait: ' + BAITS[S.bait].name);
}

function endDay(won) {
  S.won = won; S.state = 'over'; S.shopOpen = false; S.holding = false;
  log(won ? '1000 coins earned — the market bell rings for you!' : '12:30 — the stalls pack up and drift home.');
}
function splash(x, y, n) {
  for (let i = 0; i < n; i++) {
    S.splash.push({ x: x + rand(-14, 14), y, vx: rand(-40, 40), vy: rand(-130, -40), life: rand(0.35, 0.7) });
  }
}

// ---------- the clock and the world tick ----------
function update(dt) {
  S.t += dt;
  if (S.bannerT > 0) S.bannerT -= dt;
  for (const p of S.splash) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt; }
  S.splash = S.splash.filter((p) => p.life > 0);
  if (S.paused || S.shopOpen || S.state === 'over' || S.state === 'landed') return;

  S.clock += dt / 0.6;                       // one game-minute per 0.6 s
  const tide = tideAt(S.clock);
  if (tide.name !== S.lastTide) {
    S.lastTide = tide.name;
    banner('THE TIDE TURNS — ' + tide.name);
    log(fmtClock(S.clock) + ' — ' + tide.name.toLowerCase() + ': ' + tide.note + '.');
    warnSound();
  }
  refreshOrders();
  if (S.clock >= DAY_END) { S.clock = DAY_END; endDay(S.earned >= GOAL); return; }

  if (S.state === 'charging') {
    S.power += S.powerDir * dt * 95;
    if (S.power >= 100) { S.power = 100; S.powerDir = -1; }
    if (S.power <= 0) { S.power = 0; S.powerDir = 1; }
  } else if (S.state === 'waiting') {
    S.biteIn -= dt;
    if (S.nibbleAt > 0 && S.biteIn <= S.nibbleAt) {
      S.nibbleAt = 0; splash(S.bobX, 372, 5); beep(740, 0.07, 'sine', 0.03);
    }
    if (S.biteIn <= 0) {
      S.state = 'bite';
      S.biteWindow = S.owned.hook ? 1.45 : 0.95;
      biteSound(); splash(S.bobX, 372, 14);
    }
  } else if (S.state === 'bite') {
    S.biteWindow -= dt;
    if (S.biteWindow <= 0) {
      S.state = 'ready'; S.missed++;
      log('The bobber settles. It tasted the bait and left.');
      banner('It got away…');
    }
  } else if (S.state === 'reeling') {
    updateReel(dt);
  }
}

// ---------- rendering: one canvas, dawn market painted fresh ----------
const canvas = document.getElementById('sea');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720, WATER_Y = 368;
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size, color, align, bold) {
  ctx.font = (bold ? 'bold ' : '') + size + 'px Georgia, serif';
  ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}
function drawFishShape(x, y, len, color, fin, flip, glow) {
  ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
  if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 18; }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-len / 2, 0);
  ctx.quadraticCurveTo(-len * 0.1, -len * 0.30, len * 0.32, -len * 0.10);
  ctx.quadraticCurveTo(len / 2, 0, len * 0.32, len * 0.10);
  ctx.quadraticCurveTo(-len * 0.1, len * 0.30, -len / 2, 0);
  ctx.fill();
  ctx.fillStyle = fin;                                   // tail
  ctx.beginPath();
  ctx.moveTo(-len / 2 + 2, 0); ctx.lineTo(-len / 2 - len * 0.28, -len * 0.26);
  ctx.lineTo(-len / 2 - len * 0.22, 0); ctx.lineTo(-len / 2 - len * 0.28, len * 0.26);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();                                       // dorsal fin
  ctx.moveTo(-len * 0.05, -len * 0.22); ctx.lineTo(len * 0.12, -len * 0.42);
  ctx.lineTo(len * 0.2, -len * 0.16); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#14202e';
  ctx.beginPath(); ctx.arc(len * 0.34, -len * 0.04, Math.max(2, len * 0.045), 0, 7); ctx.fill();
  ctx.restore();
}
function drawScene() {
  const dayFrac = clamp((S.clock - DAY_START) / (DAY_END - DAY_START), 0, 1);
  // sky: indigo dawn warming to morning blue
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, dayFrac < 0.3 ? '#2b3358' : '#5d84b8');
  sky.addColorStop(0.65, dayFrac < 0.3 ? '#8a5a72' : '#a8c4dd');
  sky.addColorStop(1, '#f4b183');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, WATER_Y);
  // sun climbing from the market roofs
  const sunX = 980, sunY = 330 - dayFrac * 190;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
  glow.addColorStop(0, 'rgba(255,214,140,0.95)'); glow.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = '#ffd98c'; ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, 7); ctx.fill();
  // clouds drifting
  ctx.fillStyle = 'rgba(255,240,225,0.5)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 317 + S.t * (4 + i)) % 1450) - 90, cy = 66 + i * 34;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 74, 15, 0, 0, 7); ctx.ellipse(cx + 44, cy + 5, 52, 12, 0, 0, 7);
    ctx.fill();
  }
  // distant stall boats with lanterns, silhouetted on the horizon
  const stalls = [[420, 1], [560, 0.8], [700, 1.15], [855, 0.85], [1120, 1.05], [1230, 0.75]];
  for (let i = 0; i < stalls.length; i++) {
    const [sx, sc] = stalls[i], bob = Math.sin(S.t * 0.9 + i * 1.7) * 2.5;
    ctx.save(); ctx.translate(sx, WATER_Y - 6 + bob); ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(38,34,58,0.92)';
    ctx.beginPath(); ctx.moveTo(-52, 0); ctx.lineTo(52, 0); ctx.lineTo(38, 14); ctx.lineTo(-38, 14); ctx.closePath(); ctx.fill();
    ctx.fillRect(-34, -30, 68, 30);
    ctx.beginPath(); ctx.moveTo(-44, -30); ctx.lineTo(0, -52); ctx.lineTo(44, -30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffca7a';                             // lantern strings
    for (let l = -3; l <= 3; l++) {
      ctx.beginPath(); ctx.arc(l * 13, -34 + Math.abs(l) * 2.2, 3.2, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,190,110,0.9)';
    ctx.fillRect(-24, -22, 13, 15); ctx.fillRect(10, -22, 13, 15);
    ctx.restore();
  }
  // water with three readable depth layers
  const sea = ctx.createLinearGradient(0, WATER_Y, 0, H);
  sea.addColorStop(0, '#2e6f8e'); sea.addColorStop(0.35, '#20506e');
  sea.addColorStop(0.7, '#163a56'); sea.addColorStop(1, '#0e2a42');
  ctx.fillStyle = sea; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  const tide = tideAt(S.clock);
  for (let l = 0; l < 3; l++) {
    const y = layerY[l];
    if (tide.favoured === l) {                             // favoured layer glows
      ctx.fillStyle = 'rgba(255,205,120,0.10)';
      ctx.fillRect(0, y - 40, W, 80);
    }
    ctx.strokeStyle = 'rgba(190,225,240,0.28)'; ctx.setLineDash([7, 9]);
    ctx.beginPath(); ctx.moveTo(0, y + 40); ctx.lineTo(W, y + 40); ctx.stroke();
    ctx.setLineDash([]);
    text(LAYERS[l] + (tide.favoured === l ? '  ★ shoal here' : ''), 1258, y - 26, 15,
      tide.favoured === l ? '#ffd98c' : 'rgba(200,228,242,0.75)', 'right', tide.favoured === l);
  }
  // surface sparkle
  ctx.strokeStyle = 'rgba(255,220,170,0.55)'; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const x = (i * 173 + Math.sin(S.t * 1.3 + i) * 16) % W;
    ctx.beginPath(); ctx.moveTo(x, WATER_Y + 4 + (i % 4) * 5);
    ctx.lineTo(x + 22 + (i % 3) * 12, WATER_Y + 4 + (i % 4) * 5); ctx.stroke();
  }
  ctx.lineWidth = 1;
  // ambient shoal: silhouettes drifting in their tide-shifted layers
  for (let i = 0; i < 14; i++) {
    const sp = SPECIES[(i * 5 + 2) % SPECIES.length];
    const layer = effLayer(sp, S.clock);
    const speed = 9 + (i % 4) * 4, dir = i % 2 ? 1 : -1;
    let x = (i * 211 + S.t * speed * dir) % (W + 160);
    if (x < -80) x += W + 160;
    const y = layerY[layer] + Math.sin(S.t * 1.6 + i * 2.1) * 9;
    ctx.globalAlpha = 0.34;
    drawFishShape(x, y, 34 + (i % 3) * 13, sp.color, sp.fin, dir < 0, false);
    ctx.globalAlpha = 1;
  }
  drawBoatAndLine();
  // splash particles
  ctx.fillStyle = 'rgba(225,245,255,0.9)';
  for (const p of S.splash) { ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, 7); ctx.fill(); }
}
function drawBoatAndLine() {
  const bob = Math.sin(S.t * 1.4) * 3;
  // your little boat, lantern at the bow, tickets pinned to the mast
  ctx.save(); ctx.translate(0, bob);
  ctx.fillStyle = '#5a3d2b';
  ctx.beginPath(); ctx.moveTo(58, 372); ctx.lineTo(352, 372); ctx.lineTo(316, 414); ctx.lineTo(96, 414); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#77543a'; ctx.fillRect(58, 362, 294, 12);
  ctx.strokeStyle = '#3d2a1c'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(128, 364); ctx.lineTo(128, 238); ctx.stroke();   // mast
  ctx.lineWidth = 1;
  ctx.fillStyle = '#ffca7a'; ctx.shadowColor = '#ffb85c'; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.arc(128, 230, 8, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  // angler silhouette, rod angled over the water
  ctx.fillStyle = '#26304a';
  ctx.beginPath(); ctx.arc(238, 296, 15, 0, 7); ctx.fill();                    // head
  ctx.beginPath(); ctx.ellipse(238, 288, 24, 6, 0, 0, 7); ctx.fill();          // hat brim
  ctx.fillRect(224, 308, 28, 52);                                              // body
  ctx.strokeStyle = '#26304a'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(246, 322); ctx.lineTo(282, 338); ctx.stroke();   // arm
  ctx.lineCap = 'butt'; ctx.lineWidth = 1;
  const bend = S.state === 'reeling' ? S.tension / 100 * 34 : S.state === 'charging' ? S.power * 0.18 : 4;
  const tipX = 438, tipY = 252 + bend;
  ctx.strokeStyle = '#2e2118'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(272, 344);
  ctx.quadraticCurveTo(360, 286 + bend * 0.5, tipX, tipY); ctx.stroke();
  ctx.lineWidth = 1;
  ctx.restore();

  // the line itself, state by state
  ctx.strokeStyle = 'rgba(240,248,255,0.85)'; ctx.lineWidth = 1.6;
  if (S.state === 'waiting' || S.state === 'bite') {
    const dip = S.state === 'bite' ? 10 + Math.sin(S.t * 26) * 4 : Math.sin(S.t * 2.2) * 3;
    ctx.beginPath(); ctx.moveTo(tipX, tipY + bob);
    ctx.quadraticCurveTo((tipX + S.bobX) / 2, Math.min(tipY, WATER_Y) + 46, S.bobX, WATER_Y + dip);
    ctx.stroke();
    ctx.setLineDash([3, 5]); ctx.strokeStyle = 'rgba(240,248,255,0.4)';
    ctx.beginPath(); ctx.moveTo(S.bobX, WATER_Y + dip); ctx.lineTo(S.bobX, S.bobY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#e4572e'; ctx.beginPath(); ctx.arc(S.bobX, WATER_Y + dip, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3e0'; ctx.beginPath(); ctx.arc(S.bobX, WATER_Y + dip - 3, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd98c'; ctx.beginPath(); ctx.arc(S.bobX, S.bobY, 4, 0, 7); ctx.fill();
    if (S.state === 'bite') {
      ctx.fillStyle = '#e4572e'; rr(S.bobX - 17, WATER_Y - 74, 34, 44, 9); ctx.fill();
      text('!', S.bobX, WATER_Y - 40, 34, '#fff7ea', 'center', true);
      text('STRIKE!', S.bobX, WATER_Y - 84, 19, '#ffe1a8', 'center', true);
    }
  } else if (S.state === 'reeling' && S.hooked) {
    const fx = S.bobX - S.progress * 2.6 + Math.sin(S.t * 7) * (S.surgePhase === 'surge' ? 13 : 5);
    const fy = clamp(S.bobY - S.progress * 1.15, WATER_Y + 26, 640);
    ctx.beginPath(); ctx.moveTo(tipX, tipY + bob); ctx.lineTo(fx + 26, fy - 6); ctx.stroke();
    drawFishShape(fx, fy, 46 + S.hooked.weight * 17, S.hooked.sp.color, S.hooked.sp.fin, true,
      S.hooked.sp.rarity === 'rare' || S.hooked.sp.rarity === 'legendary');
    if (S.surgePhase === 'telegraph') {
      ctx.fillStyle = 'rgba(228,87,46,0.92)'; rr(fx - 108, fy - 74, 216, 34, 8); ctx.fill();
      text('IT GATHERS — EASE OFF!', fx, fy - 51, 15, '#fff7ea', 'center', true);
    } else if (S.surgePhase === 'surge') {
      text('SURGE!', fx, fy - 48, 24, '#ffb59d', 'center', true);
    }
  } else if (S.state === 'charging') {
    ctx.beginPath(); ctx.moveTo(tipX, tipY + bob);
    ctx.quadraticCurveTo(tipX + 60 + S.power * 1.4, tipY - 30 - S.power * 0.5, tipX + 92 + S.power * 2.2, WATER_Y - 8);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
}

function panel(x, y, w, h, alpha) {
  ctx.fillStyle = 'rgba(16,24,40,' + (alpha || 0.78) + ')';
  rr(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.35)'; rr(x, y, w, h, 10); ctx.stroke();
}
function drawHUD() {
  // top bar: clock, coins toward the goal, catch counter, reputation
  ctx.fillStyle = 'rgba(13,19,34,0.88)'; ctx.fillRect(0, 0, W, 54);
  text('DAWN MARKET ANGLER', 18, 36, 22, '#ffd98c', 'left', true);
  text(fmtClock(S.clock) + ' / 12:30', 330, 36, 22, '#eaf4fb', 'left', true);
  // goal progress
  const gx = 486, gw = 300;
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(gx, 17, gw, 20, 9); ctx.fill();
  ctx.fillStyle = '#f2b04e'; rr(gx, 17, gw * clamp(S.earned / GOAL, 0, 1), 20, 9); ctx.fill();
  ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(20,26,44,0.85)'; ctx.lineWidth = 3;
  ctx.strokeText('earned ' + S.earned + ' / ' + GOAL, gx + gw / 2, 33);
  ctx.lineWidth = 1;
  text('earned ' + S.earned + ' / ' + GOAL, gx + gw / 2, 33, 15, '#fff7ea', 'center', true);
  text('coins ' + S.coins, 812, 36, 20, '#ffe9b0', 'left', true);
  text('caught ' + S.caught + '  ·  orders ' + S.ordersFilled, 938, 36, 18, '#cfe6f2', 'left', true);
  text('rep ' + S.rep + (S.muted ? '  ·  muted' : ''), 1258, 36, 17, '#ffd9a0', 'right', false);
  if (S.paused) text('PAUSED — P to resume', W / 2, 92, 26, '#ffe9b0', 'center', true);

  if (S.state !== 'over') { drawTickets(); drawTideDial(); }
  drawLog();
  drawControls();

  if (S.bannerT > 0 && S.banner) {
    ctx.font = 'bold 27px Georgia, serif';
    const w = ctx.measureText(S.banner).width + 44;
    ctx.fillStyle = 'rgba(20,26,44,0.85)'; rr(W / 2 - w / 2, 158, w, 46, 12); ctx.fill();
    text(S.banner, W / 2, 190, 27, '#ffe9b0', 'center', true);
  }
}
function drawTickets() {
  for (let i = 0; i < S.orders.length; i++) {
    const o = S.orders[i], x = 16 + i * 306, y = 64, w = 292, h = 80;
    const urgent = o.deadline - S.clock < 35;
    ctx.fillStyle = urgent ? '#f7e3c2' : '#f6ecd7'; rr(x, y, w, h, 8); ctx.fill();
    ctx.strokeStyle = urgent ? '#c2541d' : '#b99b62'; ctx.lineWidth = urgent ? 3 : 1.5;
    rr(x, y, w, h, 8); ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = '#e4572e'; ctx.beginPath(); ctx.arc(x + w / 2, y + 2, 6, 0, 7); ctx.fill(); // pin
    text(o.stall.toUpperCase(), x + 14, y + 26, 14, '#7a5c2e', 'left', true);
    text(o.qty + '× ' + o.species, x + 14, y + 52, 21, '#2c2114', 'left', true);
    const sp = SPECIES.find((s) => s.name === o.species);
    text(LAYERS[effLayer(sp, S.clock)].toLowerCase() + ' · ' + ZONES[sp.zone].toLowerCase() + ' water',
      x + 14, y + 72, 14, '#6d5a38', 'left', false);
    text('by ' + fmtClock(o.deadline), x + w - 14, y + 26, 15, urgent ? '#c2541d' : '#7a5c2e', 'right', true);
    text('bonus +' + o.bonus, x + w - 14, y + 50, 16, '#2e7d4f', 'right', true);
    text('got ' + o.got + '/' + o.qty, x + w - 14, y + 72, 15, '#6d5a38', 'right', true);
  }
}
function drawTideDial() {
  const cx = 1188, cy = 104, r = 40, tide = tideAt(S.clock);
  const idx = TIDES.indexOf(tide);
  const frac = ((S.clock - DAY_START) % 120) / 120;
  ctx.fillStyle = 'rgba(16,24,40,0.82)'; ctx.beginPath(); ctx.arc(cx, cy, r + 13, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.4)'; ctx.beginPath(); ctx.arc(cx, cy, r + 13, 0, 7); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a0 = -Math.PI / 2 + i * Math.PI / 2, a1 = a0 + Math.PI / 2 - 0.06;
    ctx.strokeStyle = i === idx ? '#f2b04e' : 'rgba(160,195,220,0.4)';
    ctx.lineWidth = i === idx ? 9 : 5;
    ctx.beginPath(); ctx.arc(cx, cy, r - 6, a0, a1); ctx.stroke();
  }
  ctx.lineWidth = 1;
  const na = -Math.PI / 2 + (idx + frac) * Math.PI / 2;
  ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * (r - 14), cy + Math.sin(na) * (r - 14)); ctx.stroke();
  ctx.lineWidth = 1;
  text('TIDE', cx, cy + 4, 13, '#cfe6f2', 'center', true);
  text(tide.name, cx, cy + r + 30, 15, '#ffd98c', 'center', true);
  const left = 120 - ((S.clock - DAY_START) % 120);
  text('turns in ' + Math.ceil(left) + 'm', cx, cy + r + 50, 13, '#cfe6f2', 'center', false);
}
function drawLog() {
  panel(16, 544, 452, 144, 0.72);
  text('DAY LOG', 32, 568, 14, '#ffd98c', 'left', true);
  const lines = S.log.slice(-4);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].length > 60 ? lines[i].slice(0, 59) + '…' : lines[i];
    text(line, 32, 592 + i * 17, 14.5, i === lines.length - 1 ? '#f2f7fb' : 'rgba(207,230,242,0.72)', 'left', false);
  }
  const crateVal = S.crate.reduce((a, c) => a + c.value, 0);
  text('crate: ' + S.crate.length + ' fish (~' + crateVal + ')  [C sell]     bait: ' + BAITS[S.bait].name + '  [Q]',
    32, 678, 14.5, '#ffe9b0', 'left', true);
}
function drawControls() {
  // depth buttons (clickable) + state hint + power / tension meters
  const labels = ['1 SURFACE', '2 MID-WATER', '3 DEEP'];
  for (let i = 0; i < 3; i++) {
    const x = 500 + i * 148, y = 656, w = 138, h = 40;
    ctx.fillStyle = S.depth === i ? '#f2b04e' : 'rgba(16,24,40,0.78)';
    rr(x, y, w, h, 9); ctx.fill();
    text(labels[i], x + w / 2, y + 26, 15, S.depth === i ? '#1c2438' : '#cfe6f2', 'center', true);
  }
  ctx.fillStyle = 'rgba(16,24,40,0.78)'; rr(958, 656, 150, 40, 9); ctx.fill();
  text('B  TACKLE SHOP', 1033, 682, 15, '#ffe9b0', 'center', true);
  ctx.fillStyle = 'rgba(16,24,40,0.78)'; rr(1118, 656, 146, 40, 9); ctx.fill();
  text('P pause · M mute', 1191, 682, 14, '#cfe6f2', 'center', false);

  const hint = {
    ready: 'Hold SPACE / mouse to charge the cast — release to throw',
    charging: 'Release in a zone: near · mid · far',
    waiting: 'Wait for the bite… striking early scares it off',
    bite: 'STRIKE NOW — Space / click!',
    reeling: 'Hold to reel · release when it gathers to surge',
    landed: 'Enter keep · X release',
    over: 'R — fish another morning',
  }[S.state];
  text(hint, 722, 642, 17, '#eaf4fb', 'center', true);

  if (S.state === 'charging') {
    const x = 462, y = 596, w = 520;
    ctx.fillStyle = 'rgba(13,19,34,0.85)'; rr(x - 8, y - 26, w + 16, 62, 10); ctx.fill();
    const zones = [[0, 38, '#5fb8a6', 'NEAR'], [38, 72, '#f2b04e', 'MID'], [72, 100, '#e4572e', 'FAR']];
    for (const [a, b, col, name] of zones) {
      ctx.fillStyle = col; ctx.globalAlpha = 0.85;
      ctx.fillRect(x + w * a / 100, y, w * (b - a) / 100, 18); ctx.globalAlpha = 1;
      text(name, x + w * (a + b) / 200, y - 7, 14, '#eaf4fb', 'center', true);
    }
    ctx.fillStyle = '#fff7ea';
    ctx.fillRect(x + w * S.power / 100 - 3, y - 4, 6, 26);
  }
  if (S.state === 'reeling') {
    const x = 462, y = 582, w = 520, cap = S.owned.line ? 135 : 100;
    ctx.fillStyle = 'rgba(13,19,34,0.85)'; rr(x - 8, y - 30, w + 16, 74, 10); ctx.fill();
    text('REEL', x, y - 10, 14, '#cfe6f2', 'left', true);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(x + 52, y - 22, w - 52, 13, 6); ctx.fill();
    ctx.fillStyle = '#5fb8a6'; rr(x + 52, y - 22, (w - 52) * S.progress / 100, 13, 6); ctx.fill();
    text('TENSION', x, y + 22, 14, S.tension > cap * 0.75 ? '#ffb59d' : '#cfe6f2', 'left', true);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(x + 86, y + 10, w - 86, 13, 6); ctx.fill();
    ctx.fillStyle = S.tension > cap * 0.75 ? '#e4572e' : '#f2b04e';
    rr(x + 86, y + 10, (w - 86) * clamp(S.tension / cap, 0, 1), 13, 6); ctx.fill();
    text(S.surgePhase === 'surge' ? 'SURGING — LET GO!' : S.surgePhase === 'telegraph' ? 'it gathers…' : 'reel!',
      x + w, y - 10, 15, S.surgePhase === 'calm' ? '#9fd8c9' : '#ffb59d', 'right', true);
  }
}
function drawLanded() {
  const f = S.landedFish;
  panel(430, 196, 420, 252, 0.92);
  text(f.sp.rarity.toUpperCase() + ' CATCH', 640, 232, 15, '#ffd98c', 'center', true);
  drawFishShape(640, 292, 104 + f.weight * 18, f.sp.color, f.sp.fin, false,
    f.sp.rarity === 'rare' || f.sp.rarity === 'legendary');
  text(f.sp.name, 640, 356, 30, '#fff7ea', 'center', true);
  text(f.weight.toFixed(2) + ' kg · ' + f.len + ' cm · legal ' + f.sp.legal + ' cm' +
    (f.legal ? '' : ' — UNDERSIZED'), 640, 382, 16, f.legal ? '#cfe6f2' : '#ffb59d', 'center', false);
  const order = S.orders.find((o) => o.species === f.sp.name && o.got < o.qty);
  text(order && f.legal
    ? order.stall + ' wants it: ' + fishValue(f) + ' + bonus ' + order.bonus
    : 'crate value ~' + fishValue(f) + (f.legal ? '' : ' · release for reputation +2'),
    640, 406, 16, '#ffe9b0', 'center', true);
  ctx.fillStyle = '#2e7d4f'; rr(466, 414, 160, 26, 8); ctx.fill();
  text('KEEP  [Enter]', 546, 432, 15, '#eafff2', 'center', true);
  ctx.fillStyle = '#38618c'; rr(654, 414, 160, 26, 8); ctx.fill();
  text('RELEASE  [X]', 734, 432, 15, '#eaf4fb', 'center', true);
}

function drawShop() {
  ctx.fillStyle = 'rgba(8,12,24,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(360, 150, 560, 420, 0.96);
  text('TACKLE RAFT', 640, 196, 30, '#ffd98c', 'center', true);
  text('the clock waits while you haggle · coins ' + S.coins, 640, 222, 16, '#cfe6f2', 'center', false);
  for (let i = 0; i < SHOP.length; i++) {
    const item = SHOP[i], y = 244 + i * 58, owned = S.owned[item.id];
    const afford = S.coins >= item.cost;
    ctx.fillStyle = owned ? 'rgba(46,125,79,0.35)' : afford ? 'rgba(255,205,140,0.13)' : 'rgba(255,255,255,0.05)';
    rr(392, y, 496, 48, 9); ctx.fill();
    text((i + 1) + '. ' + item.name, 410, y + 21, 18, owned ? '#9fd8c9' : '#fff7ea', 'left', true);
    text(item.desc, 410, y + 40, 14, '#cfe6f2', 'left', false);
    text(owned ? 'FITTED' : item.cost + ' coins', 872, y + 30, 17,
      owned ? '#9fd8c9' : afford ? '#ffe9b0' : '#8d99b5', 'right', true);
  }
  text('click or press 1–5 to buy · B / Esc to close', 640, 552, 15, '#cfe6f2', 'center', false);
}
function drawLedger() {
  ctx.fillStyle = 'rgba(8,12,24,0.5)'; ctx.fillRect(0, 0, W, H);
  panel(370, 118, 540, 484, 0.97);
  text('DAY LEDGER', 640, 166, 34, '#ffd98c', 'center', true);
  text(S.won ? 'The market bell rings for you.' : 'The stalls drift home without you.', 640, 194, 17, '#cfe6f2', 'center', false);
  const crateVal = S.crate.reduce((a, c) => a + c.value, 0);
  const rows = [
    ['Earned from the water', S.earned + ' coins'],
    ['Goal', GOAL + ' coins by 12:30'],
    ['Spent at the tackle raft', S.spent + ' coins'],
    ['Coins in pocket', S.coins + ''],
    ['Unsold in the crate', S.crate.length + ' fish (~' + crateVal + ')'],
    ['Fish landed / kept / released', S.caught + ' / ' + S.kept + ' / ' + S.released],
    ['Lines snapped', S.snapped + ''],
    ['Order tickets filled', S.ordersFilled + '  (expired ' + S.ordersExpired + ')'],
    ['Reputation', S.rep + '  (prices x' + repMult().toFixed(2) + ')'],
    ['Best catch', S.best ? S.best.sp.name + ' ' + S.best.weight.toFixed(2) + ' kg' : '—'],
  ];
  for (let i = 0; i < rows.length; i++) {
    const y = 232 + i * 30;
    text(rows[i][0], 412, y, 16.5, '#cfe6f2', 'left', false);
    text(rows[i][1], 868, y, 16.5, '#fff7ea', 'right', true);
    ctx.strokeStyle = 'rgba(255,205,140,0.18)';
    ctx.beginPath(); ctx.moveTo(412, y + 9); ctx.lineTo(868, y + 9); ctx.stroke();
  }
  const worth = S.earned + crateVal;
  text('What the day was worth: ' + worth + ' coins', 640, 552, 22, S.won ? '#9fd8c9' : '#ffe9b0', 'center', true);
  text(S.won ? 'Every stall fed before the tide turned. R — another morning'
             : 'Short of the bell this time. R — another morning', 640, 582, 15, '#cfe6f2', 'center', false);
}
function render() {
  drawScene();
  drawHUD();
  if (S.state === 'landed') drawLanded();
  if (S.shopOpen) drawShop();
  if (S.state === 'over') drawLedger();
}

// ---------- input: keyboard and mouse share one set of verbs ----------
function pressAction() {
  if (S.shopOpen || S.paused) return;
  if (S.state === 'ready') startCharge();
  else if (S.state === 'waiting' || S.state === 'bite') strike();
  else if (S.state === 'reeling') S.holding = true;
}
function releaseAction() {
  if (S.state === 'charging') releaseCast();
  if (S.state === 'reeling') S.holding = false;
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) pressAction(); return; }
  const k = e.key.toLowerCase();
  if (S.shopOpen) {
    if (k === 'b' || k === 'escape') S.shopOpen = false;
    const n = parseInt(k, 10);
    if (n >= 1 && n <= SHOP.length) buy(SHOP[n - 1]);
    return;
  }
  if (k === '1' || k === '2' || k === '3') S.depth = parseInt(k, 10) - 1;
  else if (k === 'q') cycleBait();
  else if (k === 'b') { if (S.state === 'ready') S.shopOpen = true; }
  else if (k === 'c') sellCrate();
  else if (k === 'enter') keepFish();
  else if (k === 'x') releaseFish();
  else if (k === 'p') S.paused = !S.paused;
  else if (k === 'm') S.muted = !S.muted;
  else if (k === 'r') newMorning();
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') { e.preventDefault(); releaseAction(); }
});
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
canvas.addEventListener('mousedown', (e) => {
  const p = canvasPos(e);
  if (S.shopOpen) {
    for (let i = 0; i < SHOP.length; i++) {
      const y = 244 + i * 58;
      if (p.x > 392 && p.x < 888 && p.y > y && p.y < y + 48) { buy(SHOP[i]); return; }
    }
    S.shopOpen = false; return;
  }
  if (S.state === 'landed') {
    if (p.x > 466 && p.x < 626 && p.y > 414 && p.y < 440) keepFish();
    else if (p.x > 654 && p.x < 814 && p.y > 414 && p.y < 440) releaseFish();
    return;
  }
  for (let i = 0; i < 3; i++) {                       // depth buttons
    const x = 500 + i * 148;
    if (p.x > x && p.x < x + 138 && p.y > 656 && p.y < 696) { S.depth = i; return; }
  }
  if (p.x > 958 && p.x < 1108 && p.y > 656 && p.y < 696) {
    if (S.state === 'ready') S.shopOpen = true;
    return;
  }
  pressAction();
});
window.addEventListener('mouseup', releaseAction);

// ---------- autotest bot: fishes the whole day, reports the ledger ----------
let botWait = 0;
function botStep(dt) {
  if (S.state === 'over') return;
  botWait -= dt;
  if (S.state === 'ready' && botWait <= 0) {
    // shop first when rich, sell a full-ish crate, else cast at the
    // earliest ticket's tide-shifted layer and home zone
    const want = ['line', 'hook', 'bait1', 'lantern', 'bait2']
      .map((id) => SHOP.find((s) => s.id === id))
      .find((s) => !S.owned[s.id] && S.coins >= s.cost + 25);
    if (want && S.clock < DAY_END - 150) { buy(want); botWait = 0.2; return; }
    if (S.crate.length >= 4 || (S.crate.length && S.clock > DAY_END - 60)) { sellCrate(); botWait = 0.2; return; }
    const order = S.orders.slice().sort((a, b) => a.deadline - b.deadline)[0];
    const sp = SPECIES.find((s) => s.name === order.species);
    S.depth = effLayer(sp, S.clock);
    startCharge();
    S.power = [20, 55, 86][sp.zone] + rand(-7, 7);
    releaseCast();
    botWait = 0.1;
  } else if (S.state === 'bite') {
    strike();
  } else if (S.state === 'reeling') {
    const cap = S.owned.line ? 135 : 100;
    S.holding = S.surgePhase === 'calm' && S.tension < cap * 0.62;
  } else if (S.state === 'landed') {
    if (S.landedFish.legal) keepFish(); else releaseFish();
    botWait = 0.15;
  }
}
function finishAutotest() {
  if (S.crate.length) sellCrateSilent();
  const result = {
    seed: SEED, won: S.won, earned: S.earned, coins: S.coins, clock: fmtClock(S.clock),
    caught: S.caught, kept: S.kept, released: S.released, snapped: S.snapped,
    missed: S.missed, ordersFilled: S.ordersFilled, ordersExpired: S.ordersExpired,
    rep: S.rep, spent: S.spent,
    best: S.best ? S.best.sp.name + ' ' + S.best.weight.toFixed(2) + 'kg' : null,
  };
  const el = document.getElementById('autotest-result');
  el.hidden = false;
  el.textContent = 'AUTOTEST ' + JSON.stringify(result);
  document.title = 'AUTOTEST DONE earned=' + S.earned + ' won=' + S.won;
  window.__autotest = result;
}
function sellCrateSilent() {
  const total = S.crate.reduce((a, c) => a + c.value, 0);
  S.crate = []; S.coins += total; S.earned += total;
  if (S.earned >= GOAL) S.won = true;
}

// ---------- screenshot staging (?shot=1..4) ----------
function stageShot(n) {
  S.clock = 6 * 60 + 42; S.coins = 318; S.earned = 642; S.rep = 6;
  S.caught = 11; S.kept = 8; S.released = 3; S.ordersFilled = 4;
  S.crate = [
    { f: { sp: SPECIES[3], weight: 0.7, len: 21, legal: true }, value: 44 },
    { f: { sp: SPECIES[6], weight: 1.4, len: 36, legal: true }, value: 104 },
  ];
  S.log = [
    '05:58 — rising tide: rising water lifts fish to the surface.',
    '06:12 — Landed a Coral Drum — 1.40 kg, 36 cm.',
    '06:20 — +148 coins — Satay Skiff Pak Jo pays for the Tide Runner (bonus +52)',
    '06:31 — Released the Glass Anchovy (undersized — right call). Reputation +2.',
    '06:42 — Cast far, mid-water layer, Shrimp Paste bait.',
  ];
  S.orders = [
    { stall: 'Grill Boat Sari', species: 'Emberfin', qty: 2, got: 1, deadline: 7 * 60 + 30, bonus: 74 },
    { stall: 'Soup Raft Mak Tin', species: 'Velvet Catfish', qty: 2, got: 0, deadline: 8 * 60 + 15, bonus: 41 },
    { stall: 'Noodle Pontoon', species: 'Brass Bream', qty: 3, got: 2, deadline: 9 * 60 + 5, bonus: 18 },
  ];
  S.owned.bait1 = true; S.bait = 1;
  if (n === 1) {           // reeling, surge telegraphed, Emberfin on the line
    S.state = 'reeling'; S.depth = 1; S.castZone = 2; S.bobX = 1010; S.bobY = layerY[1];
    S.hooked = { sp: SPECIES[10], weight: 1.86, len: 41, legal: true };
    S.progress = 46; S.tension = 74; S.surgePhase = 'telegraph'; S.holding = true;
    banner('Hooked! Hold to reel — ease off on the surge!');
  } else if (n === 2) {    // Emberfin landed, keep/release decision
    S.state = 'landed'; S.caught = 12;
    S.landedFish = { sp: SPECIES[10], weight: 1.86, len: 41, legal: true };
    S.best = S.landedFish;
    S.log.push('06:44 — Landed an Emberfin — 1.86 kg, 41 cm.');
  } else if (n === 3) {    // tackle shop open over the morning
    S.state = 'ready'; S.shopOpen = true; S.coins = 264;
    S.owned.hook = true;
  } else if (n === 4) {    // closing ledger
    S.clock = 11 * 60 + 58; S.earned = 1086; S.coins = 512; S.spent = 340;
    S.caught = 19; S.kept = 15; S.released = 4; S.snapped = 2;
    S.ordersFilled = 7; S.ordersExpired = 1; S.rep = 9;
    S.best = { sp: SPECIES[10], weight: 2.31, len: 47, legal: true };
    S.crate = [{ f: { sp: SPECIES[4], weight: 0.8, len: 24, legal: true }, value: 52 }];
    S.state = 'over'; S.won = true;
    S.log.push('11:58 — 1000 coins earned — the market bell rings for you!');
  }
}

// ---------- main loop ----------
newMorning();
if (SHOT >= 1 && SHOT <= 4) stageShot(SHOT);
if (AUTOTEST) {
  // Synchronous fast-forward: the bot fishes the whole morning in fixed
  // 0.05 s steps, so the result is identical on every machine and the
  // ledger lands in the DOM before first paint.
  for (let step = 0; step < 400000 && S.state !== 'over'; step++) {
    botStep(0.05);
    update(0.05);
  }
  finishAutotest();
}
let lastTs = performance.now();
let autotestDone = false;
function frame(ts) {
  const realDt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (SHOT) {
    S.t += realDt;                       // ambient life, frozen story
    render();
  } else if (AUTOTEST) {
    render();                            // day already fished synchronously
  } else {
    update(realDt);
    render();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
