export const WIDTH = 1200;
export const HEIGHT = 720;
export const WATER = 690;
export const TURN_SECONDS = 30;
export const MAX_JUMPS = 2;
export const MOVE_BUDGET = 360;
export type MoundKind = 'dirt' | 'grass' | 'rock';
export interface Mound { x: number; width: number; rise: number; kind: MoundKind }
export const MOUNDS: Mound[] = [
  { x: 225, width: 450, rise: 51, kind: 'dirt' },
  { x: 600, width: 360, rise: 39, kind: 'grass' },
  { x: 975, width: 360, rise: 72, kind: 'rock' },
];
export const MOUND_CENTERS = MOUNDS.map(m => m.x);
export interface Platform { x: number; y: number; w: number; h: number }
export const PLATFORMS: Platform[] = [
  { x: 330, y: 375, w: 120, h: 16 },
  { x: 510, y: 295, w: 120, h: 16 },
  { x: 810, y: 375, w: 120, h: 16 },
];
export const SPRINGS = [{ x: 255 }, { x: 760 }];
export interface Ring { x: number; y: number; r: number }
export const RING_DEFS: Ring[] = [
  { x: 600, y: 350, r: 30 },
  { x: 300, y: 430, r: 30 },
];
const RADIUS = 13;
const DT = 1 / 30;

function moundHeight(x: number): number {
  let h = 0;
  for (const m of MOUNDS) {
    const d = Math.abs(x - m.x) / (m.width / 2);
    if (d < 1) { const c = Math.cos(d * Math.PI / 2); h += (m.kind === 'rock' ? c ** 3 : c ** 2) * m.rise; }
  }
  return h;
}

export interface Team {
  name: string;
  color: string;
  moles: string[];
}
export interface Hole { x: number; y: number; r: number }
export type PickupType = 'shield' | 'heal' | 'mega' | 'boost' | 'pierce' | 'bouncy' | 'root' | 'shackle' | 'rusty' | 'beehive' | 'banana' | 'confetti' | 'magnet' | 'rocket' | 'holy' | 'rabbit' | 'grapple' | 'jetpack';
export const PICKUP_TYPES: PickupType[] = ['shield', 'heal', 'mega', 'boost', 'pierce', 'bouncy', 'root', 'shackle', 'rusty', 'beehive', 'banana', 'confetti', 'magnet', 'rocket', 'holy', 'rabbit', 'grapple', 'jetpack'];
export interface Pickup { id: number; x: number; y: number; type: PickupType }
export interface Mole {
  x: number; y: number; vx: number; vy: number;
  hp: number; team: number; name: string; grounded: boolean;
  shield: boolean; mega: boolean; boost: boolean; dropped: boolean;
  pierce: boolean; bouncy: boolean; rooted: boolean; noJump: boolean; rusty: boolean;
  beehive: boolean; banana: boolean; confetti: boolean; variant: number; rocket: boolean;
  holy: boolean; rabbit: boolean; grapple: boolean; swing: boolean;
  jetpack: boolean; jetFuel: number;
}
export interface Projectile { x: number; y: number; vx: number; vy: number; age: number; mega?: boolean; pierce?: boolean; bounces?: number; beehive?: boolean; banana?: boolean; confetti?: boolean; team?: number; holy?: boolean; rabbit?: boolean; grapple?: boolean; shooter?: number }
export interface Game {
  moles: Mole[]; holes: Hole[]; active: number; seconds: number;
  phase: 'playing' | 'projectile' | 'settling' | 'finished';
  projectile: Projectile | null; winner: number | null; settle: number;
  moves: number[]; jumps: number; moveLeft: number; pickups: Pickup[]; nextPickupId: number; rings: Ring[];
}

export function surface(x: number): number {
  return 465 + Math.sin(x / 128) * 30 + Math.sin(x / 56) * 12 - moundHeight(x);
}

export function solid(x: number, y: number, holes: Hole[]): boolean {
  if (PLATFORMS.some(p => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h)) return true;
  if (x < 0 || x >= WIDTH || y < surface(x) || y >= WATER) return false;
  return !holes.some(h => (x - h.x) ** 2 + (y - h.y) ** 2 < h.r ** 2);
}

function spawnPickup(game: Game, x: number, y: number): void {
  const type = PICKUP_TYPES[Math.floor(Math.random() * PICKUP_TYPES.length)];
  game.pickups.push({ id: game.nextPickupId++, x, y, type });
}

function randomPickupX(): number {
  return 60 + Math.random() * (WIDTH - 120);
}

function spawnRandomPickup(game: Game): void {
  for (let t = 0; t < 6; t++) {
    const px = randomPickupX();
    if (!game.moles.some(m => m.hp > 0 && Math.abs(m.x - px) < 39)) {
      spawnPickup(game, px, surface(px) - 24);
      return;
    }
  }
  const px = randomPickupX();
  spawnPickup(game, px, surface(px) - 24);
}

export function createGame(teams: Team[], count = 4, variants?: number[]): Game {
  const n0 = Math.ceil(count / 2);
  const n1 = Math.floor(count / 2);
  const teamStart = [120, WIDTH / 2 + 120];
  const teamWidth = WIDTH / 2 - 240;
  const moles: Mole[] = [];
  for (let i = 0; i < count; i++) {
    const t = i % 2;
    const k = Math.floor(i / 2);
    const n = t === 0 ? n0 : n1;
    const x = teamStart[t] + ((k + 1) / (n + 1)) * teamWidth;
    moles.push({
      x, y: surface(x) - RADIUS - 1, vx: 0, vy: 0, hp: 100,
      team: t, name: teams[t].moles[k] ?? `Taupe ${i + 1}`, grounded: false,
      shield: false, mega: false, boost: false, dropped: false,
      pierce: false, bouncy: false, rooted: false, noJump: false, rusty: false,
      beehive: false, banana: false, confetti: false, variant: variants?.[i] ?? Math.floor(Math.random() * 1000000), rocket: false,
      holy: false, rabbit: false, grapple: false, swing: false, jetpack: false, jetFuel: 0,
    });
  }
  const game: Game = {
    moles, holes: [], active: 0, seconds: TURN_SECONDS, phase: 'playing',
    projectile: null, winner: null, settle: 0, moves: [1, 0], jumps: 0, moveLeft: MOVE_BUDGET,
    pickups: [], nextPickupId: 0, rings: RING_DEFS.map(r => ({ ...r })),
  };
  for (let i = 0; i < 3; i++) spawnRandomPickup(game);
  return game;
}

function touching(m: Mole, holes: Hole[]): boolean {
  return [[-10, -9], [10, -9], [-10, 9], [10, 9], [0, 13]].some(([x, y]) => solid(m.x + x, m.y + y, holes));
}

function moveMole(m: Mole, game: Game): void {
  if (m.hp <= 0) return;
  m.vy = Math.min(m.vy + 570 * DT, 450);
  const dx = m.vx * DT;
  const dy = m.vy * DT;
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), 1));
  m.grounded = false;
  for (let i = 0; i < steps; i++) {
    m.x += dx / steps;
    if (m.x < RADIUS || m.x > WIDTH - RADIUS || touching(m, game.holes)) {
      m.x -= dx / steps;
      m.vx = 0;
    }
    m.y += dy / steps;
    if (touching(m, game.holes)) {
      m.y -= dy / steps;
      if (dy > 0) m.grounded = true;
      m.vy = 0;
      break;
    }
  }
  m.vx *= m.grounded ? 0.75 : 0.99;
  if (m.y + RADIUS >= WATER || m.hp <= 0) m.hp = 0;
}

export function explode(game: Game, x: number, y: number, opts: { mega?: boolean; banana?: boolean; confetti?: boolean; holy?: boolean } = {}): void {
  const radius = opts.holy ? 144 : opts.mega ? 108 : opts.confetti ? 96 : 72;
  game.holes.push({ x, y, r: radius });
  for (const mole of game.moles) {
    if (mole.hp <= 0) continue;
    const dx = mole.x - x;
    const dy = mole.y - y;
    const distance = Math.hypot(dx, dy);
    if (distance > radius + 22) continue;
    const force = Math.max(0, 1 - distance / (radius + 22));
    const shielded = mole.shield;
    if (shielded) mole.shield = false;
    const baseDmg = opts.confetti ? 0 : (opts.holy ? 120 : opts.mega ? 90 : 33) * (opts.banana ? 0.5 : 1);
    if (!shielded) mole.hp = Math.max(0, mole.hp - Math.round(baseDmg * force));
    const k = (opts.holy ? 1.5 : opts.mega ? 1.3 : 1) * (opts.banana ? 1.8 : 1) * (opts.confetti ? 1.6 : 1) * (shielded ? 0.25 : 1);
    mole.vx += (dx / (distance || 1)) * 285 * force * k;
    mole.vy -= (0.5 + Math.abs(dy) / (distance || 1)) * 240 * force * k;
  }
  game.projectile = null;
  game.phase = 'settling';
  game.settle = 0;
}

export function fire(game: Game, actor: number, angle: number, power: number): boolean {
  const mole = game.moles[game.active];
  if (game.phase !== 'playing' || game.active !== actor || !Number.isFinite(angle) || !Number.isFinite(power)) return false;
  angle = Math.max(-180, Math.min(0, angle));
  power = Math.max(180, Math.min(450, power));
  if (mole.rusty) {
    mole.rusty = false;
    angle = -180 - angle;
    power = Math.max(180, power * 0.6);
  }
  const radians = angle * Math.PI / 180;
  let vx = Math.cos(radians) * power;
  let vy = Math.sin(radians) * power;
  const mega = mole.mega;
  const pierce = mole.pierce;
  const holy = mole.holy;
  const rabbit = mole.rabbit;
  const grapple = mole.grapple;
  const bounces = holy ? 3 : mole.bouncy ? 2 : 0;
  const beehive = mole.beehive;
  const banana = mole.banana;
  const confetti = mole.confetti;
  if (rabbit) { vx *= 1.25; vy *= 1.25; }
  if (grapple) { vx *= 1.45; vy *= 1.45; }
  mole.mega = false;
  mole.pierce = false;
  mole.bouncy = false;
  mole.beehive = false;
  mole.banana = false;
  mole.confetti = false;
  mole.holy = false;
  mole.rabbit = false;
  mole.grapple = false;
  game.projectile = { x: mole.x + Math.cos(radians) * 21, y: mole.y + Math.sin(radians) * 21, vx, vy, age: 0, mega, pierce, bounces, beehive, banana, confetti, team: mole.team, holy, rabbit, grapple, shooter: game.active };
  game.phase = 'projectile';
  return true;
}

function nextTurn(game: Game): void {
  const alive = [0, 1].filter(team => game.moles.some(m => m.team === team && m.hp > 0));
  if (alive.length < 2) {
    game.phase = 'finished';
    game.winner = alive[0] ?? null;
    return;
  }
  const outgoing = game.moles[game.active];
  outgoing.noJump = false;
  const nextTeam = 1 - outgoing.team;
  const candidates = game.moles.map((m, i) => ({ m, i })).filter(({ m }) => m.team === nextTeam && m.hp > 0);
  game.active = candidates[game.moves[nextTeam] % candidates.length].i;
  game.moves[nextTeam]++;
  game.jumps = 0;
  game.moveLeft = MOVE_BUDGET;
  const incoming = game.moles[game.active];
  if (incoming.rooted) {
    incoming.rooted = false;
    game.moveLeft = 0;
  }
  game.phase = 'playing';
  game.seconds = TURN_SECONDS;
  if (Math.random() < 0.5 && game.pickups.length < 5) spawnRandomPickup(game);
}

function collectPickups(game: Game): void {
  for (let i = game.pickups.length - 1; i >= 0; i--) {
    const p = game.pickups[i];
    const mole = game.moles.find(m => m.hp > 0 && Math.hypot(m.x - p.x, m.y - p.y) < 30);
    if (!mole) continue;
    if (p.type === 'heal') mole.hp = Math.min(100, mole.hp + 30);
    else if (p.type === 'shield') mole.shield = true;
    else if (p.type === 'mega') mole.mega = true;
    else if (p.type === 'boost') mole.boost = true;
    else if (p.type === 'pierce') mole.pierce = true;
    else if (p.type === 'bouncy') mole.bouncy = true;
    else if (p.type === 'beehive') mole.beehive = true;
    else if (p.type === 'banana') mole.banana = true;
    else if (p.type === 'confetti') mole.confetti = true;
    else if (p.type === 'holy') mole.holy = true;
    else if (p.type === 'rabbit') mole.rabbit = true;
    else if (p.type === 'grapple') mole.grapple = true;
    else if (p.type === 'jetpack') { mole.jetpack = true; mole.jetFuel = 2.5; }
    else if (p.type === 'rocket') {
      const dir = mole.x < WIDTH / 2 ? 1 : -1;
      mole.vx = dir * 645;
      mole.vy = -495;
      mole.rocket = true;
    }
    else if (p.type === 'magnet') {
      const foes = game.moles.filter(m => m.hp > 0 && m.team !== mole.team);
      foes.sort((a, b) => Math.hypot(a.x - mole.x, a.y - mole.y) - Math.hypot(b.x - mole.x, b.y - mole.y));
      const foe = foes[0];
      if (foe) {
        const dx = mole.x - foe.x;
        const dy = mole.y - foe.y;
        const d = Math.hypot(dx, dy) || 1;
        foe.vx += (dx / d) * 420;
        foe.vy += (dy / d) * 180 - 135;
      }
    }
    else if (p.type === 'rusty') mole.rusty = true;
    else if (p.type === 'shackle') mole.noJump = true;
    else if (mole === game.moles[game.active] && game.phase === 'playing') game.moveLeft = 0;
    else mole.rooted = true;
    game.pickups.splice(i, 1);
  }
}

function bounceSprings(game: Game): void {
  if (game.phase !== 'playing') return;
  const mole = game.moles[game.active];
  if (!mole || mole.hp <= 0 || !mole.grounded) return;
  for (const s of SPRINGS) {
    const topY = surface(s.x) - 14;
    if (Math.abs(mole.vx) > 30 && Math.abs(mole.x - s.x) < 20 && Math.abs(mole.y - topY) < 26) {
      mole.vy = -580;
      mole.grounded = false;
    }
  }
}

function collectRings(game: Game): void {
  for (let i = game.rings.length - 1; i >= 0; i--) {
    const r = game.rings[i];
    const mole = game.moles.find(m => m.hp > 0 && Math.hypot(m.vx, m.vy) > 240 && Math.hypot(m.x - r.x, m.y - r.y) < r.r);
    if (!mole) continue;
    mole.hp = Math.min(100, mole.hp + 25);
    mole.vx *= 1.35;
    mole.vy *= 1.35;
    game.rings.splice(i, 1);
  }
}

function dropDeadPickups(game: Game): void {
  for (const mole of game.moles) {
    if (mole.hp > 0 || mole.dropped) continue;
    mole.dropped = true;
    spawnPickup(game, mole.x, Math.min(mole.y - 18, WATER - 21));
  }
}

export function tick(game: Game, direction: number, jet = false): void {
  if (game.phase === 'finished') return;
  const active = game.moles[game.active];
  const prevX = active.x;
  if (game.phase === 'playing' && active.hp > 0 && active.jetpack && jet && active.jetFuel > 0) {
    active.vy = Math.max(active.vy - 950 * DT, -280);
    active.jetFuel -= DT;
    if (active.jetFuel <= 0) active.jetpack = false;
  }
  if (game.phase === 'playing' && active.hp > 0 && !active.rocket && !active.swing) {
    active.vx = game.moveLeft > 0 ? Math.max(-1, Math.min(1, direction)) * 128 : 0;
  }
  for (const mole of game.moles) moveMole(mole, game);
  bounceSprings(game);
  collectRings(game);
  for (const mole of game.moles) if ((mole.rocket || mole.swing) && mole.grounded) { mole.rocket = false; mole.swing = false; }
  if (game.phase === 'playing') game.moveLeft = Math.max(0, game.moveLeft - Math.abs(active.x - prevX));
  collectPickups(game);
  dropDeadPickups(game);
  if (game.phase === 'playing') {
    game.seconds = Math.max(0, game.seconds - DT);
    if (game.seconds === 0 || active.hp <= 0) {
      game.phase = 'settling';
      game.settle = 0;
    }
  } else if (game.phase === 'projectile' && game.projectile) {
    const p = game.projectile;
    p.vy += (p.rabbit ? 150 : p.grapple ? 0 : 360) * DT;
    if (p.rabbit && direction) p.vy += direction * 620 * DT;
    if (p.rabbit) {
      const foes = game.moles.filter(m => m.hp > 0 && m.team !== p.team);
      foes.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
      const target = foes[0];
      if (target) {
        const speed = Math.hypot(p.vx, p.vy) || 1;
        const cur = Math.atan2(p.vy, p.vx);
        const want = Math.atan2(target.y - p.y, target.x - p.x);
        let diff = want - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const na = cur + diff * 0.03;
        p.vx = Math.cos(na) * speed;
        p.vy = Math.sin(na) * speed;
      }
    }
    if (p.beehive) {
      const foes = game.moles.filter(m => m.hp > 0 && m.team !== p.team);
      foes.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
      const target = foes[0];
      if (target) {
        const speed = Math.hypot(p.vx, p.vy) || 1;
        const cur = Math.atan2(p.vy, p.vx);
        const want = Math.atan2(target.y - p.y, target.x - p.x);
        let diff = want - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const na = cur + diff * 0.12;
        p.vx = Math.cos(na) * speed;
        p.vy = Math.sin(na) * speed;
      }
    }
    const steps = Math.ceil(Math.max(Math.abs(p.vx * DT), Math.abs(p.vy * DT), 1));
    for (let i = 0; i < steps; i++) {
      p.x += p.vx * DT / steps;
      p.y += p.vy * DT / steps;
      if (solid(p.x, p.y, game.holes) || game.moles.some(m => m.hp > 0 && Math.hypot(m.x - p.x, m.y - p.y) < RADIUS)) {
        const hitMole = game.moles.some(m => m.hp > 0 && Math.hypot(m.x - p.x, m.y - p.y) < RADIUS);
        if (p.grapple && p.shooter !== undefined) {
          const sh = game.moles[p.shooter];
          if (sh && sh.hp > 0) {
            const dx = p.x - sh.x, dy = p.y - sh.y;
            const d = Math.hypot(dx, dy) || 1;
            sh.vx = (dx / d) * 620;
            sh.vy = (dy / d) * 620;
            sh.swing = true;
          }
          game.projectile = null;
          game.phase = 'settling';
          game.settle = 0;
          break;
        }
        if (!hitMole && p.pierce) continue;
        if (!hitMole && (p.bounces ?? 0) > 0) {
          p.bounces = (p.bounces ?? 1) - 1;
          p.vy = -p.vy * 0.55;
          p.vx *= 0.85;
          if (p.x >= 0 && p.x < WIDTH) p.y = surface(p.x) - 3;
          break;
        }
        explode(game, p.x, p.y, { mega: p.mega, banana: p.banana, confetti: p.confetti, holy: p.holy });
        break;
      }
    }
    p.age += DT;
    if (game.projectile && (p.x < 0 || p.x > WIDTH || p.y > WATER || p.age > 8)) {
      game.projectile = null;
      game.phase = 'settling';
      game.settle = 0;
    }
  } else if (game.phase === 'settling') {
    game.settle += DT;
    if (game.settle >= 1 && (game.moles.every(m => m.hp <= 0 || m.grounded) || game.settle >= 5)) nextTurn(game);
  }
}

export function trajectory(game: Game, angle: number, power: number): { x: number; y: number }[] {
  if (game.phase !== 'playing') return [];
  const preview: Game = {
    ...game, moles: game.moles.map(mole => ({ ...mole })),
    holes: [...game.holes], moves: [...game.moves], pickups: game.pickups.map(p => ({ ...p })), rings: game.rings.map(r => ({ ...r })), projectile: null,
  };
  if (!fire(preview, preview.active, angle, power)) return [];
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i < 241 && preview.projectile; i++) {
    const projectile = preview.projectile;
    tick(preview, 0);
    if (i % 3 === 0 || !preview.projectile) points.push({ x: projectile.x, y: projectile.y });
  }
  return points;
}

export function jump(game: Game, actor: number): void {
  const mole = game.moles[game.active];
  if (game.phase === 'playing' && game.active === actor && mole.hp > 0 && mole.grounded && !mole.noJump && game.jumps < MAX_JUMPS) {
    mole.vy = mole.boost ? -460 : -320;
    mole.boost = false;
    mole.grounded = false;
    game.jumps++;
  }
}
