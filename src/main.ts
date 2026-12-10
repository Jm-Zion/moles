import Phaser from 'phaser';
import { Client, type Room } from 'colyseus.js';
import { HEIGHT, MOUND_CENTERS, surface, trajectory, WATER, WIDTH, type Game, type Team } from '../shared/game';
import backgroundSource from '../assets/Fond.dc.html?raw';
import moleSource from '../assets/Taupes.dc.html?raw';
import moundSource from '../assets/Motte.dc.html?raw';
import './style.css';

type Snapshot = { seat: number; teams: Team[]; players: { mole: number; ready: boolean }[]; game: Game | null };
const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = `
  <div class="shell">
    <header class="topbar"><a class="brand" href="/"><span class="brand-icon">✹</span> MOLES<span class="brand-dot">.</span></a><span class="top-note">PETITES TAUPES, GROS DÉGÂTS</span><span class="edition">BÊTA 01</span></header>
    <section id="home" class="screen home">
      <div class="hero-copy"><span class="eyebrow"><span class="live-dot"></span> LE JEU EN ÉQUIPE EN LIGNE</span><h1>Creuse ton<br><em>chemin</em> vers<br>la victoire<span class="brand-dot">.</span></h1><p>De 2 à 8 joueurs, deux équipes et beaucoup trop d'explosions. Invite tes amis et que la meilleure équipe gagne.</p><div class="hero-buttons"><button id="create" class="primary">Créer une partie <span>↗</span></button></div><div class="join"><label for="room-code">TU AS UN CODE ?</label><div class="join-row"><input id="room-code" maxlength="32" placeholder="Code du salon" autocomplete="off"><button id="join" class="secondary">Rejoindre →</button></div></div></div>
      <div class="hero-art" aria-hidden="true"><div class="art-sun"></div><div class="art-cloud cloud-one"></div><div class="art-cloud cloud-two"></div><div class="art-hill hill-back"></div><div class="art-hill hill-front"></div><div class="art-mole mole-one"><i></i><b>••</b></div><div class="art-mole mole-two"><i></i><b>••</b></div><div class="art-burst">✦</div><div class="art-label">LE TERRAIN EST<br><strong>À VOUS.</strong></div><div class="art-number">01 / 01</div></div>
    </section>
    <section id="lobby" class="screen lobby" hidden><div class="section-head"><div><span class="eyebrow">AVANT LA BATAILLE</span><h2>Prépare ton équipe<span class="brand-dot">.</span></h2><p>Partage le code avec les autres joueurs, puis prépare ta taupe.</p></div><button id="leave" class="text-button">← Quitter</button></div><div class="lobby-grid"><div class="panel team-panel"><div class="panel-title"><span>01 / TON ÉQUIPE</span><span class="small-badge">PERSONNALISATION</span></div><label>Nom de l'équipe<input id="team-name" maxlength="20" required></label><label>Couleur<select id="team-color"><option value="#ef6b73">Corail</option><option value="#4f9fe8">Bleu</option><option value="#ffc857">Jaune</option><option value="#8bcf8b">Vert</option><option value="#c996e8">Violet</option><option value="#ff9b55">Orange</option></select></label><p id="team-hint" class="hint"></p><label>Nom de ta taupe<input id="mole-name" maxlength="16" required></label><button id="ready" class="primary wide">Je suis prêt →</button></div><div class="lobby-side"><div class="code-card"><span>CODE DU SALON</span><div><strong id="display-code"></strong><button id="copy" class="copy-button" aria-label="Copier le code">COPIER ↗</button></div><p>Envoie ce code aux autres joueurs.</p></div><div class="panel players-panel"><div class="panel-title"><span>02 / JOUEURS</span><span id="player-count" class="small-badge"></span></div><div id="players"></div><button id="start" class="primary wide" disabled>Lancer la partie ↗</button><p id="lobby-hint" class="hint"></p></div></div></div></section>
    <section id="battle" class="screen battle" hidden><div class="battle-head"><div><span class="eyebrow">QUE LA MEILLEURE TAUPE GAGNE</span><h2>À l'attaque<span class="brand-dot">.</span></h2></div><button id="quit-game" class="text-button">← Quitter la partie</button></div><div class="game-bar"><div><span class="bar-label">TOUR DE</span><strong id="turn-label"></strong></div><div class="timer"><span class="bar-label">TEMPS RESTANT</span><strong id="timer"></strong></div><div id="turn-status" class="turn-status"></div></div><div id="game-canvas"></div><div class="controls"><div class="control-copy"><strong>À TOI DE JOUER</strong><span>← → déplacer &nbsp; · &nbsp; Espace sauter &nbsp; · &nbsp; Entrée tirer</span></div><label>Angle <output id="angle-value">−45°</output><input id="angle" type="range" min="-180" max="0" value="-45"></label><label>Puissance <output id="power-value">210</output><input id="power" type="range" min="120" max="300" value="210"></label><button id="fire" class="primary">Tirer ↗</button></div><div id="result" class="result" hidden><h2 id="result-text"></h2><p>Bien joué ! Relance une partie pour une revanche.</p><button id="return-home" class="primary">Retour à l'accueil →</button></div></section>
    <div id="notice" class="notice" role="status" hidden></div><footer><span>MOLES © 2026</span><span>FAIT POUR LES BONS COMBATS.</span><span>VERSION EXPÉRIMENTALE</span></footer>
  </div>`;

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const input = (id: string) => $<HTMLInputElement>(id);
const button = (id: string) => $<HTMLButtonElement>(id);
const home = $('#home');
const lobby = $('#lobby');
const battle = $('#battle');
const notice = $('#notice');
const nameInput = input('#team-name');
const colorInput = $<HTMLSelectElement>('#team-color');
const moleName = input('#mole-name');
const angle = input('#angle');
const power = input('#power');
let room: Room | null = null;
let snapshot: Snapshot | null = null;
let renderer: Phaser.Game | null = null;
let initialized = false;
let noticeTimeout: ReturnType<typeof setTimeout>;
let moving = { left: false, right: false };

function showNotice(message: string) {
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(noticeTimeout);
  noticeTimeout = setTimeout(() => { notice.hidden = true; }, 5000);
}
function showScreen(screen: HTMLElement) {
  home.hidden = screen !== home;
  lobby.hidden = screen !== lobby;
  battle.hidden = screen !== battle;
}
function reset() {
  const old = room;
  room = null;
  snapshot = null;
  initialized = false;
  moving = { left: false, right: false };
  renderer?.destroy(true);
  renderer = null;
  $('#result').hidden = true;
  showScreen(home);
  if (old) void old.leave();
}

const serverUrl = import.meta.env.VITE_SERVER_URL || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.hostname}:2567`;
const client = new Client(serverUrl);
async function connect(create: boolean) {
  button('#create').disabled = true;
  button('#join').disabled = true;
  try {
    const code = input('#room-code').value.trim();
    if (!create && !code) { showNotice('Entre le code du salon.'); return; }
    room = create ? await client.create('moles') : await client.joinById(code);
    const current = room;
    $('#display-code').textContent = room.roomId;
    showScreen(lobby);
    current.onMessage('snapshot', (data: Snapshot) => {
      if (room !== current) return;
      snapshot = data;
      renderSnapshot(data);
    });
    current.onMessage('error', (message: string) => showNotice(message));
    current.onMessage('closed', (message: string) => { reset(); showNotice(message); });
    current.onLeave(() => { if (room === current) { reset(); showNotice('Connexion au salon perdue.'); } });
    current.send('sync');
  } catch {
    showNotice('Connexion impossible. Vérifie le code et que le serveur est démarré.');
  } finally {
    button('#create').disabled = false;
    button('#join').disabled = false;
  }
}

function renderSnapshot(data: Snapshot) {
  const me = data.players[data.seat];
  if (!me) return;
  const team = data.teams[me.mole % 2];
  if (!initialized) {
    nameInput.value = team.name;
    colorInput.value = team.color;
    moleName.value = team.moles[Math.floor(me.mole / 2)];
    nameInput.disabled = colorInput.disabled = data.seat >= 2;
    $('#team-hint').textContent = data.seat < 2 ? 'Tu es capitaine : tu choisis le nom et la couleur de ton équipe.' : 'Le capitaine choisit le nom et la couleur de ton équipe.';
    initialized = true;
  }
  if (!data.game) {
    if (data.seat >= 2) { nameInput.value = team.name; colorInput.value = team.color; }
    $('#player-count').textContent = `${data.players.length} / 8`;
    const players = $('#players');
    players.replaceChildren();
    for (const [i, player] of data.players.entries()) {
      const playerTeam = data.teams[player.mole % 2];
      const row = document.createElement('div');
      row.className = 'player-row';
      const dot = document.createElement('span');
      dot.className = 'team-dot';
      dot.style.background = playerTeam.color;
      const text = document.createElement('strong');
      text.textContent = `${playerTeam.moles[Math.floor(player.mole / 2)]} · ${playerTeam.name}${i === data.seat ? ' (toi)' : ''}`;
      const status = document.createElement('span');
      status.className = player.ready ? 'status ready-status' : 'status';
      status.textContent = player.ready ? 'PRÊT' : 'EN PRÉPARATION';
      row.append(dot, text, status);
      players.append(row);
    }
    button('#ready').textContent = me.ready ? 'Annuler « prêt »' : 'Je suis prêt →';
    button('#start').disabled = data.seat !== 0 || data.players.length < 2 || !data.players.every(p => p.ready);
    $('#lobby-hint').textContent = data.seat === 0 ? 'Au moins deux joueurs doivent être prêts.' : "L'hôte lance la partie.";
    return;
  }
  showScreen(battle);
  if (!renderer) createRenderer();
  const game = data.game;
  const active = game.moles[game.active];
  $('#turn-label').textContent = `${data.teams[active.team].name} · ${active.name}`;
  $('#timer').textContent = `${Math.ceil(game.seconds)}s`;
  const myTurn = game.active === me.mole && game.phase === 'playing';
  $('#turn-status').textContent = game.phase === 'finished' ? 'PARTIE TERMINÉE' : myTurn ? 'TON TOUR' : game.phase === 'playing' ? 'TOUR EN COURS' : 'EN COURS…';
  button('#fire').disabled = !myTurn;
  angle.disabled = power.disabled = !myTurn;
  if (game.phase === 'finished') {
    $('#result').hidden = false;
    $('#result-text').textContent = game.winner === null ? 'Égalité !' : `${data.teams[game.winner].name} gagne !`;
  }
}

function createRenderer() {
  let lastHoles = -1;
  let previewGame: Game | null = null;
  let previewAngle = '';
  let previewPower = '';
  let previewPoints: { x: number; y: number }[] = [];
  renderer = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game-canvas', width: WIDTH, height: HEIGHT,
    backgroundColor: '#b7def0', scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: {
      preload() {
        const scene = this as Phaser.Scene;
        const svgUrl = (svg: string) => `data:image/svg+xml;base64,${btoa(Array.from(new TextEncoder().encode(svg), byte => String.fromCharCode(byte)).join(''))}`;
        const background = backgroundSource.match(/<svg\b[\s\S]*?<\/svg>/)?.[0];
        const mound = moundSource.match(/<svg\b[\s\S]*?<\/svg>/)?.[0];
        const moleDefs = moleSource.match(/<defs>[\s\S]*?<\/defs>/)?.[0];
        if (background) {
          const colors: Record<string, string> = { sky1: '#6fbde9', sky2: '#bfe3f3', sky3: '#f4edd2', sun: '#ffe08a', cloud: '#ffffff', warm: '0' };
          scene.load.svg('background', svgUrl(background.replace('viewBox="0 0 1920 1080"', 'viewBox="0 0 1920 880" preserveAspectRatio="none"').replace(/{{(\w+)}}/g, (_, key: string) => colors[key] ?? '')), { width: WIDTH, height: HEIGHT });
        }
        if (mound) scene.load.svg('mound', svgUrl(mound), { width: 300, height: 152 });
        if (moleDefs) {
          snapshot?.teams.forEach((team, teamIndex) => {
            for (const pose of ['repos', 'marche-a', 'marche-b', 'saut']) {
              const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="170" viewBox="-10 0 180 170" style="color:${team.color}">${moleDefs}<use href="#pose-${pose}"/></svg>`;
              scene.load.svg(`mole-${teamIndex}-${pose}`, svgUrl(svg), { width: 180, height: 170 });
            }
          });
        }
      },
      create() {
        const scene = this as Phaser.Scene;
        if (scene.textures.exists('background')) scene.add.image(0, 0, 'background').setOrigin(0);
        const canvas = document.createElement('canvas');
        canvas.width = WIDTH; canvas.height = HEIGHT;
        const context = canvas.getContext('2d')!;
        const texture = scene.textures.addCanvas('terrain', canvas)!;
        scene.add.image(0, 0, 'terrain').setOrigin(0);
        const graphics = scene.add.graphics();
        const moles = Array.from({ length: 4 }, () => scene.add.image(0, 0, '__MISSING').setDisplaySize(36, 34).setOrigin(0.5, 0.76));
        const labels = Array.from({ length: 4 }, () => scene.add.text(0, 0, '', { fontFamily: 'Arial', fontSize: '12px', fontStyle: 'bold', color: '#22332f', backgroundColor: '#fff9e9', padding: { x: 4, y: 2 } }).setOrigin(0.5));
        scene.events.on('update', () => {
          const data = snapshot;
          if (!data?.game) return;
          const game = data.game;
          if (lastHoles !== game.holes.length) {
            const newHoles = game.holes.slice(lastHoles);
            lastHoles = game.holes.length;
            context.clearRect(0, 0, WIDTH, HEIGHT);
            context.fillStyle = '#a97855';
            context.beginPath(); context.moveTo(0, WATER);
            for (let x = 0; x <= WIDTH; x++) context.lineTo(x, surface(x));
            context.lineTo(WIDTH, WATER); context.closePath(); context.fill();
            if (scene.textures.exists('mound')) {
              context.save(); context.clip();
              const mound = scene.textures.get('mound').getSourceImage();
              if (mound instanceof HTMLImageElement || mound instanceof HTMLCanvasElement) {
                // shortcut: aligns hump top (image y≈15) with the raised surface so the mound reads as a bump, not a buried decal.
                for (const cx of MOUND_CENTERS) context.drawImage(mound, cx - 150, surface(cx) - 15, 300, 152);
              }
              context.restore();
            }
            context.strokeStyle = '#6b8a50'; context.lineWidth = 8; context.beginPath();
            for (let x = 0; x <= WIDTH; x++) x === 0 ? context.moveTo(x, surface(x)) : context.lineTo(x, surface(x));
            context.stroke();
            context.globalCompositeOperation = 'destination-out';
            for (const hole of game.holes) { context.beginPath(); context.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2); context.fill(); }
            context.globalCompositeOperation = 'source-over';
            texture.refresh();
            for (const hole of newHoles) {
              for (let i = 0; i < 10; i++) {
                const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
                const dist = 30 + Math.random() * 25;
                const p = scene.add.circle(hole.x, hole.y, 2 + Math.random() * 3, 0x8a5631).setDepth(10);
                scene.tweens.add({ targets: p, x: hole.x + Math.cos(a) * dist, y: hole.y + Math.sin(a) * dist + 25, alpha: 0, duration: 450 + Math.random() * 200, onComplete: () => p.destroy() });
              }
            }
          }
          graphics.clear();
          graphics.fillStyle(0x558fa9, 1); graphics.fillRect(0, WATER, WIDTH, HEIGHT - WATER);
          if (game.phase === 'playing' && game.active === data.players[data.seat]?.mole) {
            if (previewGame !== game || previewAngle !== angle.value || previewPower !== power.value) {
              previewGame = game;
              previewAngle = angle.value;
              previewPower = power.value;
              previewPoints = trajectory(game, Number(angle.value), Number(power.value));
            }
            graphics.fillStyle(0xfff4ce, 0.9);
            for (const point of previewPoints) graphics.fillCircle(point.x, point.y, 2.5);
            const impact = previewPoints.at(-1);
            if (impact) { graphics.lineStyle(2, 0xfff4ce, 0.9); graphics.strokeCircle(impact.x, impact.y, 5); }
          }
          game.moles.forEach((m, i) => {
            labels[i].setVisible(m.hp > 0);
            moles[i].setVisible(m.hp > 0);
            if (m.hp <= 0) return;
            const color = Phaser.Display.Color.HexStringToColor(data.teams[m.team].color).color;
            const pose = !m.grounded ? 'saut' : Math.abs(m.vx) > 5 ? (Math.floor(scene.time.now / 180) % 2 ? 'marche-a' : 'marche-b') : 'repos';
            const textureKey = `mole-${m.team}-${pose}`;
            if (scene.textures.exists(textureKey)) {
              moles[i].setTexture(textureKey).setDisplaySize(36, 34).setPosition(m.x, m.y).setFlipX(m.team === 1);
            } else {
              moles[i].setVisible(false);
              graphics.fillStyle(color, 1); graphics.fillCircle(m.x, m.y, 9);
            }
            if (i === game.active) { graphics.lineStyle(2, color, 1); graphics.strokeCircle(m.x, m.y, 13); }
            labels[i].setText(`${m.name} · ${m.hp}`).setPosition(m.x, m.y - 29);
            if (i === game.active && game.phase === 'playing' && i === data.players[data.seat]?.mole) {
              const a = Number(angle.value) * Math.PI / 180;
              graphics.lineStyle(3, 0x26392e, 1); graphics.lineBetween(m.x, m.y, m.x + Math.cos(a) * 25, m.y + Math.sin(a) * 25);
            }
          });
          if (game.projectile) { graphics.fillStyle(0x253b34, 1); graphics.fillCircle(game.projectile.x, game.projectile.y, 4); }
        });
      },
    },
  });
}

function sendProfile() {
  room?.send('profile', { name: nameInput.value, color: colorInput.value, mole: moleName.value });
}
function fireShot() { room?.send('fire', { angle: Number(angle.value), power: Number(power.value) }); }
button('#create').onclick = () => void connect(true);
button('#join').onclick = () => void connect(false);
button('#leave').onclick = reset;
button('#quit-game').onclick = reset;
button('#return-home').onclick = reset;
button('#ready').onclick = () => room?.send('ready');
button('#start').onclick = () => room?.send('start');
button('#fire').onclick = fireShot;
button('#copy').onclick = async () => {
  try { await navigator.clipboard.writeText(room?.roomId || ''); showNotice('Code copié !'); }
  catch { showNotice('Copie le code affiché dans le salon.'); }
};
for (const field of [nameInput, colorInput, moleName]) field.addEventListener('input', sendProfile);
angle.addEventListener('input', () => { $('#angle-value').textContent = `${angle.value}°`; });
power.addEventListener('input', () => { $('#power-value').textContent = power.value; });
window.addEventListener('keydown', event => {
  if (!snapshot?.game || ['INPUT', 'SELECT'].includes((event.target as HTMLElement).tagName)) return;
  if (['ArrowLeft', 'ArrowRight', ' ', 'Enter'].includes(event.key)) event.preventDefault();
  if (event.key === 'ArrowLeft') moving.left = true;
  if (event.key === 'ArrowRight') moving.right = true;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') room?.send('move', Number(moving.right) - Number(moving.left));
  if (!event.repeat && event.key === ' ') room?.send('jump');
  if (!event.repeat && event.key === 'Enter') fireShot();
});
window.addEventListener('keyup', event => {
  if (event.key === 'ArrowLeft') moving.left = false;
  if (event.key === 'ArrowRight') moving.right = false;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') room?.send('move', Number(moving.right) - Number(moving.left));
});
window.addEventListener('blur', () => { moving = { left: false, right: false }; room?.send('move', 0); });
