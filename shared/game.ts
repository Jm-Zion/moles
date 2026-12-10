export const WIDTH = 800;
export const HEIGHT = 480;
export const WATER = 450;
export const TURN_SECONDS = 30;
export const MAX_JUMPS = 2;
export const MOUND_CENTERS = [150, 650];
const RADIUS = 9;
const DT = 1 / 30;
const MOUND_WIDTH = 290;
const MOUND_RISE = 34;

function moundHeight(x: number): number {
  let h = 0;
  for (const cx of MOUND_CENTERS) {
    const d = Math.abs(x - cx) / (MOUND_WIDTH / 2);
    if (d < 1) h += Math.cos(d * Math.PI / 2) ** 2 * MOUND_RISE;
  }
  return h;
}

export interface Team {
  name: string;
  color: string;
  moles: string[];
}
export interface Hole { x: number; y: number; r: number }
export interface Mole {
  x: number; y: number; vx: number; vy: number;
  hp: number; team: number; name: string; grounded: boolean;
}
export interface Projectile { x: number; y: number; vx: number; vy: number; age: number }
export interface Game {
  moles: Mole[]; holes: Hole[]; active: number; seconds: number;
  phase: 'playing' | 'projectile' | 'settling' | 'finished';
  projectile: Projectile | null; winner: number | null; settle: number;
  moves: number[]; jumps: number;
}

export function surface(x: number): number {
  return 310 + Math.sin(x / 85) * 20 + Math.sin(x / 37) * 8 - moundHeight(x);
}

export function solid(x: number, y: number, holes: Hole[]): boolean {
  if (x < 0 || x >= WIDTH || y < surface(x) || y >= WATER) return false;
  return !holes.some(h => (x - h.x) ** 2 + (y - h.y) ** 2 < h.r ** 2);
}

export function createGame(teams: Team[], count = 4): Game {
  const n0 = Math.ceil(count / 2);
  const n1 = Math.floor(count / 2);
  const teamStart = [80, WIDTH / 2 + 80];
  const teamWidth = WIDTH / 2 - 160;
  const moles: Mole[] = [];
  for (let i = 0; i < count; i++) {
    const t = i % 2;
    const k = Math.floor(i / 2);
    const n = t === 0 ? n0 : n1;
    const x = teamStart[t] + ((k + 1) / (n + 1)) * teamWidth;
    moles.push({
      x, y: surface(x) - RADIUS - 1, vx: 0, vy: 0, hp: 100,
      team: t, name: teams[t].moles[k] ?? `Taupe ${i + 1}`, grounded: false,
    });
  }
  return {
    moles, holes: [], active: 0, seconds: TURN_SECONDS, phase: 'playing',
    projectile: null, winner: null, settle: 0, moves: [1, 0], jumps: 0,
  };
}

function touching(m: Mole, holes: Hole[]): boolean {
  return [[-7, -6], [7, -6], [-7, 6], [7, 6], [0, 9]].some(([x, y]) => solid(m.x + x, m.y + y, holes));
}

function moveMole(m: Mole, game: Game): void {
  if (m.hp <= 0) return;
  m.vy = Math.min(m.vy + 380 * DT, 300);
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

export function explode(game: Game, x: number, y: number): void {
  const radius = 48;
  game.holes.push({ x, y, r: radius });
  for (const mole of game.moles) {
    if (mole.hp <= 0) continue;
    const dx = mole.x - x;
    const dy = mole.y - y;
    const distance = Math.hypot(dx, dy);
    if (distance > radius + 15) continue;
    const force = Math.max(0, 1 - distance / (radius + 15));
    mole.hp = Math.max(0, mole.hp - Math.round(65 * force));
    mole.vx += (dx / (distance || 1)) * 190 * force;
    mole.vy -= (0.5 + Math.abs(dy) / (distance || 1)) * 160 * force;
  }
  game.projectile = null;
  game.phase = 'settling';
  game.settle = 0;
}

export function fire(game: Game, actor: number, angle: number, power: number): boolean {
  const mole = game.moles[game.active];
  if (game.phase !== 'playing' || game.active !== actor || !Number.isFinite(angle) || !Number.isFinite(power)) return false;
  angle = Math.max(-180, Math.min(0, angle));
  power = Math.max(120, Math.min(300, power));
  const radians = angle * Math.PI / 180;
  const vx = Math.cos(radians) * power;
  const vy = Math.sin(radians) * power;
  game.projectile = { x: mole.x + Math.cos(radians) * 14, y: mole.y + Math.sin(radians) * 14, vx, vy, age: 0 };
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
  const nextTeam = 1 - game.moles[game.active].team;
  const candidates = game.moles.map((m, i) => ({ m, i })).filter(({ m }) => m.team === nextTeam && m.hp > 0);
  game.active = candidates[game.moves[nextTeam] % candidates.length].i;
  game.moves[nextTeam]++;
  game.jumps = 0;
  game.phase = 'playing';
  game.seconds = TURN_SECONDS;
}

export function tick(game: Game, direction: number): void {
  if (game.phase === 'finished') return;
  const active = game.moles[game.active];
  if (game.phase === 'playing' && active.hp > 0) active.vx = Math.max(-1, Math.min(1, direction)) * 85;
  for (const mole of game.moles) moveMole(mole, game);
  if (game.phase === 'playing') {
    game.seconds = Math.max(0, game.seconds - DT);
    if (game.seconds === 0 || active.hp <= 0) {
      game.phase = 'settling';
      game.settle = 0;
    }
  } else if (game.phase === 'projectile' && game.projectile) {
    const p = game.projectile;
    p.vy += 240 * DT;
    const steps = Math.ceil(Math.max(Math.abs(p.vx * DT), Math.abs(p.vy * DT), 1));
    for (let i = 0; i < steps; i++) {
      p.x += p.vx * DT / steps;
      p.y += p.vy * DT / steps;
      if (solid(p.x, p.y, game.holes) || game.moles.some(m => m.hp > 0 && Math.hypot(m.x - p.x, m.y - p.y) < RADIUS)) {
        explode(game, p.x, p.y);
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
    holes: [...game.holes], moves: [...game.moves], projectile: null,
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
  if (game.phase === 'playing' && game.active === actor && mole.hp > 0 && mole.grounded && game.jumps < MAX_JUMPS) {
    mole.vy = -180;
    mole.grounded = false;
    game.jumps++;
  }
}
