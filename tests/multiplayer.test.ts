import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { it } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { Client, type Room } from 'colyseus.js';
import type { Game, Team } from '../shared/game';

type Snapshot = { seat: number; players: { mole: number; ready: boolean; variant?: number }[]; teams: Team[]; game: Game | null };

function waitFor(room: Room, matches: (snapshot: Snapshot) => boolean, action?: () => void): Promise<Snapshot> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { off(); reject(new Error('État du salon non reçu')); }, 4000);
    const off = room.onMessage('snapshot', (snapshot: Snapshot) => {
      if (!matches(snapshot)) return;
      clearTimeout(timeout);
      off();
      resolve(snapshot);
    });
    action?.();
    room.send('sync');
  });
}

it('réserve chaque taupe à un joueur et exige quatre joueurs prêts', { timeout: 15000 }, async t => {
  const reservation = createServer().listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const address = reservation.address();
  assert.ok(address && typeof address !== 'string');
  const port = address.port;
  await new Promise<void>((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()));
  const server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => { server.kill('SIGTERM'); });
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Serveur non démarré')), 5000);
    server.stdout.on('data', chunk => {
      if (String(chunk).includes('Serveur Moles sur le port')) { clearTimeout(timeout); resolve(); }
    });
    server.once('exit', code => { clearTimeout(timeout); reject(new Error(`Serveur arrêté : ${code}`)); });
  });

  const client = new Client(`ws://127.0.0.1:${port}`);
  const rooms = [await client.create('moles')];
  rooms[0].onMessage('snapshot', () => {});
  rooms[0].onMessage('closed', () => {});
  for (let i = 1; i < 8; i++) {
    const room = await client.joinById(rooms[0].roomId);
    room.onMessage('snapshot', () => {});
    room.onMessage('closed', () => {});
    rooms.push(room);
  }
  t.after(async () => { await Promise.allSettled(rooms.map(room => room.leave())); });
  await assert.rejects(client.joinById(rooms[0].roomId));
  const full = await waitFor(rooms[0], state => state.players.length === 8);
  assert.deepEqual(full.players.map(player => player.mole), [0, 1, 2, 3, 4, 5, 6, 7]);

  await waitFor(rooms[0], state => state.players[0].variant === 424242, () => {
    rooms[0].send('profile', { mole: 'Taupe 1', name: 'Équipe 1', color: '#ef6b73', variant: 424242 });
  });

  const unchanged = await waitFor(rooms[2], state => state.teams[0].moles[1] === 'Allié', () => {
    rooms[2].send('profile', { mole: 'Allié', name: 'Équipe volée', color: '#ffc857' });
  });
  assert.equal(unchanged.teams[0].name, 'Équipe 1');
  assert.equal(unchanged.teams[0].color, '#ef6b73');

  await waitFor(rooms[0], state => state.game === null, () => rooms[0].send('start'));
  await waitFor(rooms[0], state => state.players[2].ready, () => rooms[2].send('ready'));
  await waitFor(rooms[0], state => state.teams[0].name === 'Jardiniers', () => {
    rooms[0].send('profile', { mole: 'Taupe 1', name: 'Jardiniers', color: '#ef6b73' });
  }).then(state => assert.equal(state.players[2].ready, false));
  for (const room of rooms) room.send('ready');
  await waitFor(rooms[0], state => state.players.every(player => player.ready));
  const started = await waitFor(rooms[0], state => state.game !== null, () => rooms[0].send('start'));
  assert.equal(started.game?.active, 0);

  rooms[2].send('fire', { angle: -45, power: 210 });
  rooms[2].send('jump');
  rooms[2].send('move', 1);
  await delay(250);
  const afterForbidden = await waitFor(rooms[2], state => state.game?.phase === 'playing');
  assert.equal(afterForbidden.game?.active, 0);
  assert.equal(afterForbidden.game?.moles[0].x, started.game?.moles[0].x);
  await waitFor(rooms[0], state => state.game !== null && state.game.phase !== 'playing', () => {
    rooms[0].send('fire', { angle: -45, power: 210 });
  });
  const next = await waitFor(rooms[1], state => state.game?.phase === 'playing' && state.game.active === 1);
  assert.equal(next.players[1].mole, next.game?.active);
});
