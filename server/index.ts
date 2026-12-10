import { Server, Room, type Client } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { createGame, fire, jump, tick, type Game, type Team } from '../shared/game';

const COLORS = ['#ef6b73', '#4f9fe8', '#ffc857', '#8bcf8b', '#c996e8', '#ff9b55'];
type Player = { id: string; team: Team; valid: boolean };

class MolesRoom extends Room {
  maxClients = 2;
  players: Player[] = [];
  game: Game | null = null;
  direction = 0;
  ticks = 0;

  onCreate() {
    this.onMessage('sync', client => this.sendState(client));
    this.onMessage('team', (client, data: unknown) => {
      const player = this.players.find(p => p.id === client.sessionId);
      if (!player || this.game || !data || typeof data !== 'object') return;
      player.team.ready = false;
      player.valid = false;
      const input = data as Record<string, unknown>;
      if (typeof input.name !== 'string' || !Array.isArray(input.moles) || input.moles.length !== 2 ||
          !input.moles.every(n => typeof n === 'string') || typeof input.color !== 'string') {
        this.sendAll();
        return;
      }
      const name = input.name.trim();
      const moles = input.moles.map(n => (n as string).trim());
      if (!name || name.length > 20 || moles.some(n => !n || n.length > 16) || !COLORS.includes(input.color)) {
        client.send('error', 'Vérifie les noms et la couleur de ton équipe.');
        this.sendAll();
        return;
      }
      player.team = { name, moles: [moles[0], moles[1]], color: input.color, ready: false };
      player.valid = true;
      this.sendAll();
    });
    this.onMessage('ready', client => {
      const player = this.players.find(p => p.id === client.sessionId);
      if (!player || !player.valid || this.game) return;
      player.team.ready = !player.team.ready;
      this.sendAll();
    });
    this.onMessage('start', client => {
      if (this.game || this.players[0]?.id !== client.sessionId || this.players.length !== 2 || !this.players.every(p => p.team.ready)) return;
      this.game = createGame(this.players.map(p => p.team));
      this.lock();
      this.sendAll();
    });
    this.onMessage('move', (client, value: unknown) => {
      const team = this.players.findIndex(p => p.id === client.sessionId);
      if (!this.game || this.game.phase !== 'playing' || this.game.moles[this.game.active].team !== team) return;
      if (value === -1 || value === 0 || value === 1) this.direction = value;
    });
    this.onMessage('jump', client => {
      if (this.game) jump(this.game, this.players.findIndex(p => p.id === client.sessionId));
    });
    this.onMessage('fire', (client, data: unknown) => {
      if (!this.game || !data || typeof data !== 'object') return;
      const { angle, power } = data as Record<string, unknown>;
      if (typeof angle === 'number' && typeof power === 'number' && fire(this.game, this.players.findIndex(p => p.id === client.sessionId), angle, power)) {
        this.direction = 0;
        this.sendAll();
      }
    });
    this.setSimulationInterval(() => {
      if (!this.game || this.game.phase === 'finished') return;
      const phase = this.game.phase;
      tick(this.game, this.direction);
      if (phase !== this.game.phase) this.direction = 0;
      if (++this.ticks % 3 === 0 || phase !== this.game.phase) this.sendAll();
    }, 1000 / 30);
  }

  onJoin(client: Client) {
    const i = this.players.length;
    this.players.push({ id: client.sessionId, valid: true, team: {
      name: `Équipe ${i + 1}`, color: COLORS[i], moles: [`Taupe ${i * 2 + 1}`, `Taupe ${i * 2 + 2}`], ready: false,
    } });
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
      teams: this.players.map(p => p.team), game: this.game,
    });
  }

  sendAll() {
    for (const client of this.clients) this.sendState(client);
  }
}

const port = Number(process.env.PORT || 2567);
const server = new Server({ transport: new WebSocketTransport({ maxPayload: 4096 }) });
server.define('moles', MolesRoom);
server.listen(port);
console.log(`Serveur Moles sur le port ${port}`);
