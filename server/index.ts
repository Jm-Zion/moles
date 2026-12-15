import { Server, Room, type Client } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { createGame, fire, jump, tick, type Game, type Team } from '../shared/game';

const COLORS = ['#ef6b73', '#4f9fe8', '#ffc857', '#8bcf8b', '#c996e8', '#ff9b55'];
const MOLE_NAMES = ['Taupe 1', 'Taupe 2', 'Taupe 3', 'Taupe 4'];
type Player = { id: string; mole: number; ready: boolean; valid: boolean; variant: number };

class MolesRoom extends Room {
  maxClients = 8;
  players: Player[] = [];
  teams: Team[] = [
    { name: 'Équipe 1', color: COLORS[0], moles: [...MOLE_NAMES] },
    { name: 'Équipe 2', color: COLORS[1], moles: [...MOLE_NAMES] },
  ];
  game: Game | null = null;
  direction = 0;
  jetHeld = false;
  ticks = 0;

  onCreate() {
    this.onMessage('sync', client => this.sendState(client));
    this.onMessage('profile', (client, data: unknown) => {
      const seat = this.players.findIndex(p => p.id === client.sessionId);
      const player = this.players[seat];
      if (!player || this.game || !data || typeof data !== 'object') return;
      player.ready = false;
      player.valid = false;
      const input = data as Record<string, unknown>;
      const teamIndex = player.mole % 2;
      const team = this.teams[teamIndex];
      const captain = seat < 2;
      if (typeof input.mole !== 'string' || (captain && (typeof input.name !== 'string' || typeof input.color !== 'string'))) {
        this.sendAll();
        return;
      }
      const mole = input.mole.trim();
      const name = captain ? (input.name as string).trim() : team.name;
      const color = captain ? input.color as string : team.color;
      if (!mole || mole.length > 16 || !name || name.length > 20 || !COLORS.includes(color)) {
        client.send('error', 'Vérifie le nom de ta taupe et les réglages de ton équipe.');
        this.sendAll();
        return;
      }
      if (name !== team.name || color !== team.color) {
        for (const teammate of this.players) if (teammate.mole % 2 === teamIndex) teammate.ready = false;
      }
      team.name = name;
      team.color = color;
      team.moles[Math.floor(player.mole / 2)] = mole;
      if (Number.isInteger(input.variant) && (input.variant as number) >= 0 && (input.variant as number) <= 999999999) player.variant = input.variant as number;
      player.valid = true;
      this.sendAll();
    });
    this.onMessage('ready', client => {
      const player = this.players.find(p => p.id === client.sessionId);
      if (!player || !player.valid || this.game) return;
      player.ready = !player.ready;
      this.sendAll();
    });
    this.onMessage('start', client => {
      if (this.game || this.players[0]?.id !== client.sessionId || this.players.length < 2 || !this.players.every(p => p.ready)) return;
      const variants: number[] = [];
      for (const p of this.players) variants[p.mole] = p.variant;
      this.game = createGame(this.teams, this.players.length, variants);
      this.lock();
      this.sendAll();
    });
    this.onMessage('move', (client, value: unknown) => {
      const player = this.players.find(p => p.id === client.sessionId);
      if (!this.game || !player) return;
      if (this.game.phase === 'projectile' && this.game.projectile?.rabbit && this.game.active === player.mole) {
        if (value === -1 || value === 0 || value === 1) this.direction = value;
        return;
      }
      if (this.game.phase !== 'playing' || this.game.active !== player.mole) return;
      if (value === -1 || value === 0 || value === 1) this.direction = value;
    });
    this.onMessage('jet', (client, value: unknown) => {
      if (value === 0) { this.jetHeld = false; return; }
      const player = this.players.find(p => p.id === client.sessionId);
      if (this.game && this.game.phase === 'playing' && player && this.game.active === player.mole) this.jetHeld = value === 1;
    });
    this.onMessage('jump', client => {
      if (this.game) jump(this.game, this.players.find(p => p.id === client.sessionId)?.mole ?? -1);
    });
    this.onMessage('fire', (client, data: unknown) => {
      if (!this.game || !data || typeof data !== 'object') return;
      const { angle, power } = data as Record<string, unknown>;
      if (typeof angle === 'number' && typeof power === 'number' && fire(this.game, this.players.find(p => p.id === client.sessionId)?.mole ?? -1, angle, power)) {
        this.direction = 0;
        this.sendAll();
      }
    });
    this.setSimulationInterval(() => {
      if (!this.game || this.game.phase === 'finished') return;
      const phase = this.game.phase;
      tick(this.game, this.direction, this.jetHeld);
      if (phase !== this.game.phase) { this.direction = 0; this.jetHeld = false; }
      if (++this.ticks % 2 === 0 || phase !== this.game.phase) this.sendAll();
    }, 1000 / 30);
  }

  onJoin(client: Client) {
    this.players.push({ id: client.sessionId, mole: this.players.length, ready: false, valid: true, variant: Math.floor(Math.random() * 1000000) });
    this.sendAll();
  }

  onLeave(client: Client) {
    if (!this.players.some(p => p.id === client.sessionId)) return;
    // shortcut: no reconnection, close the room until persistent sessions are implemented.
    this.broadcast('closed', 'Un joueur a quitté la partie. Le salon est fermé.');
    this.disconnect();
  }

  sendState(client: Client) {
    client.send('snapshot', {
      seat: this.players.findIndex(p => p.id === client.sessionId),
      teams: this.teams, players: this.players.map(({ mole, ready, variant }) => ({ mole, ready, variant })), game: this.game,
    });
  }

  sendAll() {
    for (const client of this.clients) this.sendState(client);
  }
}

const port = Number(process.env.PORT || 2567);
const server = new Server({ transport: new WebSocketTransport({ maxPayload: 4096 }) });
server.define('moles', MolesRoom);
await server.listen(port);
console.log(`Serveur Moles sur le port ${port}`);
