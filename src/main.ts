import Phaser from 'phaser';
import { Client, type Room } from 'colyseus.js';
import { HEIGHT, MOUNDS, surface, trajectory, WATER, WIDTH, type Game, type Team } from '../shared/game';
import backgroundSource from '../assets/Fond.dc.html?raw';
import moleSource from '../assets/Taupes.dc.html?raw';
import moundSource from '../assets/Motte.dc.html?raw';
import './style.css';

type Snapshot = { seat: number; teams: Team[]; players: { mole: number; ready: boolean }[]; game: Game | null };
const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = `
  <div class="shell">
    <header class="topbar"><a class="brand" href="/"><span class="brand-icon">✹</span> MOLES<span class="brand-dot">.</span></a><span class="top-note">DES TAUPES, DU BAZOOKA, ZÉRO JARDIN ÉPARGNÉ</span><span class="edition">BÊTA 01 — FUN GARANTI</span></header>
    <section id="home" class="screen home">
      <div class="hero-copy"><span class="eyebrow"><span class="live-dot"></span> 100% TAUPES · 0% SAGESSE</span><h1>Creuse fort,<br>tire loin, fais<br>des <em>BOUM</em><span class="brand-dot"> !</span></h1><p>De 2 à 8 joueurs, des bazookas, des mottes explosives et de la terre partout. La meilleure équipe remporte le jardin… ou ce qu'il en reste.</p><div class="hero-buttons"><button id="create" class="primary">Créer une partie <span>↗</span></button></div></div>
      <div class="hero-art" aria-hidden="true"><div class="art-sun"></div><div class="art-cloud cloud-one"></div><div class="art-cloud cloud-two"></div><div class="art-hill hill-back"></div><div class="art-hill hill-front"></div><div class="art-mole mole-one"><i></i><b>••</b></div><div class="art-mole mole-two"><i></i><b>••</b></div><div class="art-burst">✦</div><div class="art-label">LE TERRAIN EST<br><strong>À VOUS… ENFIN, PRESQUE.</strong></div><div class="art-number">01 / 01</div><div class="sticker sticker-boom" aria-hidden="true">BOUM !</div><div class="sticker sticker-friends" aria-hidden="true">2–8 copains</div><div class="join ticket"><label for="room-code">TON TICKET — TU AS UN CODE ?</label><div class="join-row"><input id="room-code" maxlength="32" placeholder="Code du salon" autocomplete="off"><button id="join" class="secondary">Rejoindre →</button></div></div></div><div class="marquee" aria-hidden="true"><div class="marquee-track">CREUSE ✹ TIRE ✹ BOUM ✹ SAUTE ✹ RAMASSE ✹ CREUSE ✹ TIRE ✹ BOUM ✹ SAUTE ✹ RAMASSE ✹ CREUSE ✹ TIRE ✹ BOUM ✹ SAUTE ✹ RAMASSE ✹ CREUSE ✹ TIRE ✹ BOUM ✹ SAUTE ✹ RAMASSE ✹ </div></div>
    </section>
    <section id="lobby" class="screen lobby" hidden><div class="section-head"><div><span class="eyebrow">CHUT… ÇA CREUSE</span><h2>Prépare tes taupes<span class="brand-dot"> !</span></h2><p>Balance le code à ta bande, choisis des noms ridicules et deviens le cauchemar du jardin.</p></div><button id="leave" class="text-button">← Quitter</button></div><div class="lobby-grid"><div class="panel team-panel"><div class="panel-title"><span>01 / TON ÉQUIPE</span><span class="small-badge">PERSONNALISATION</span></div><label>Nom de l'équipe<input id="team-name" maxlength="20" required></label><label>Couleur<select id="team-color"><option value="#ef6b73">Corail</option><option value="#4f9fe8">Bleu</option><option value="#ffc857">Jaune</option><option value="#8bcf8b">Vert</option><option value="#c996e8">Violet</option><option value="#ff9b55">Orange</option></select></label><p id="team-hint" class="hint"></p><label>Nom de ta taupe<input id="mole-name" maxlength="16" required></label><button id="ready" class="primary wide">Je suis prêt →</button></div><div class="lobby-side"><div class="code-card"><span>CODE DU SALON</span><div><strong id="display-code"></strong><button id="copy" class="copy-button" aria-label="Copier le code">COPIER ↗</button></div><p>Envoie ce code aux autres joueurs.</p></div><div class="panel players-panel"><div class="panel-title"><span>02 / JOUEURS</span><span id="player-count" class="small-badge"></span></div><div id="players"></div><button id="start" class="primary wide" disabled>Lancer la partie ↗</button><p id="lobby-hint" class="hint"></p></div></div></div></section>
    <section id="battle" class="screen battle" hidden><div class="battle-head"><div><span class="eyebrow">QUE LA PLUS MALINE TAUPE GAGNE</span><h2>C'est l'heure du BOUM<span class="brand-dot"> !</span></h2></div><button id="quit-game" class="text-button">← Quitter la partie</button></div><div class="game-bar"><div><span class="bar-label">TOUR DE</span><strong id="turn-label"></strong></div><div class="timer"><span class="bar-label">TEMPS RESTANT</span><strong id="timer"></strong></div><div id="my-effects" class="my-effects" aria-label="Tes bonus et malus"></div><div id="turn-status" class="turn-status"></div></div><div id="game-canvas"></div><div class="controls"><div class="control-copy"><strong>À TOI DE JOUER</strong><span>← → déplacer &nbsp; · &nbsp; Espace sauter &nbsp; · &nbsp; Entrée tirer &nbsp; · &nbsp; Marche sur un bonus pour le ramasser</span></div><label>Angle <output id="angle-value">−45°</output><input id="angle" type="range" min="-180" max="0" value="-45"></label><label>Puissance <output id="power-value">210</output><input id="power" type="range" min="120" max="300" value="210"></label><button id="fire" class="primary">Tirer ↗</button></div><div id="result" class="result" hidden><h2 id="result-text"></h2><p>Bien joué ! Relance une partie pour une revanche.</p><button id="return-home" class="primary">Retour à l'accueil →</button></div></section>
    <div id="notice" class="notice" role="status" hidden></div><footer><span>MOLES © 2026</span><span>FAIT AVEC DE LA TERRE ET DES BÊTISES.</span><span>VERSION EXPÉRIMENTALE</span></footer>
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
  const mine = game.moles[me.mole];
  if (mine) {
    const effects: [boolean, string, boolean][] = [
      [mine.shield, '🛡 Bouclier', false],
      [mine.mega, '💣 Méga-motte', false],
      [mine.boost, '↥ Ressort', false],
      [mine.pierce, '◆ Perce-terre', false],
      [mine.bouncy, '● Rebond ×2', false],
      [mine.beehive, '🐝 Rucher guidé', false],
      [mine.banana, '🍌 Banane glissante', false],
      [mine.confetti, '🎉 Confettis (inoffensif)', false],
      [mine.rooted, '🌿 Racines : bloqué !', true],
      [mine.noJump, '⛓ Pas de saut !', true],
      [mine.rusty, '🔧 Rouillé : visée inversée', true],
    ];
    const active2 = effects.filter(([on]) => on);
    const effectsEl = $('#my-effects');
    const key = active2.map(([, label]) => label).join('|') || 'none';
    if (effectsEl.dataset.key !== key) {
      effectsEl.dataset.key = key;
      effectsEl.replaceChildren();
      if (!active2.length) {
        const s = document.createElement('span');
        s.className = 'effect-chip effect-none';
        s.textContent = 'Aucun bonus/malus';
        effectsEl.append(s);
      } else {
        for (const [, label, bad] of active2) {
          const s = document.createElement('span');
          s.className = `effect-chip ${bad ? 'effect-bad' : 'effect-good'}`;
          s.textContent = label;
          effectsEl.append(s);
        }
      }
    }
  }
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
    type: Phaser.AUTO, parent: 'game-canvas', width: WIDTH * 2, height: HEIGHT * 2,
    backgroundColor: '#b7def0', scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: {
      preload() {
        const scene = this as Phaser.Scene;
        const svgUrl = (svg: string) => `data:image/svg+xml;base64,${btoa(Array.from(new TextEncoder().encode(svg), byte => String.fromCharCode(byte)).join(''))}`;
        const background = backgroundSource.match(/<svg\b[\s\S]*?<\/svg>/)?.[0];
        const mound = moundSource.match(/<svg\b[\s\S]*?<\/svg>/)?.[0];
        const moleDefs = moleSource.match(/<defs>[\s\S]*?<\/defs>/)?.[0];
        if (background) {
          const palettes: Record<string, string>[] = [
            { sky1: '#6fbde9', sky2: '#bfe3f3', sky3: '#f4edd2', sun: '#ffe08a', cloud: '#ffffff', warm: '0' },
            { sky1: '#6b5aa8', sky2: '#e8836b', sky3: '#ffd9a0', sun: '#ffb347', cloud: '#ffe6d5', warm: '0.22' },
            { sky1: '#101736', sky2: '#2b3a67', sky3: '#647fae', sun: '#eef3ff', cloud: '#8fa5c8', warm: '0' },
            { sky1: '#3d7be0', sky2: '#8fd0c9', sky3: '#eaf7c9', sun: '#fff3b0', cloud: '#ffffff', warm: '0' },
          ];
          const colors = palettes[Math.floor(Math.random() * palettes.length)];
          scene.load.svg('background', svgUrl(background.replace('viewBox="0 0 1920 1080"', 'viewBox="0 0 1920 880" preserveAspectRatio="none"').replace(/{{(\w+)}}/g, (_, key: string) => colors[key] ?? '')), { width: WIDTH * 2, height: HEIGHT * 2 });
        }
        if (mound) scene.load.svg('mound-dirt', svgUrl(mound), { width: 600, height: 304 });
        const moundSprites: Record<string, string> = {
          rock: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="152" viewBox="0 0 300 152"><polygon points="15,152 55,72 105,28 155,14 208,44 258,82 288,152" fill="#9aa4ae" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><polygon points="105,28 155,14 170,80 120,95" fill="#c3cbd2" opacity="0.85"/><polygon points="208,44 258,82 230,152 185,110" fill="#7d8894" opacity="0.8"/><g stroke="#2e221d" stroke-width="3" fill="none" stroke-linecap="round"><path d="M120 95 L140 118 L132 140"/><path d="M185 110 L205 128"/></g><g fill="#6a7682"><circle cx="70" cy="110" r="6"/><circle cx="235" cy="120" r="5"/><circle cx="160" cy="60" r="4"/></g></svg>`,
          grass: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="152" viewBox="0 0 300 152"><path d="M8,152 C40,70 95,18 150,14 C205,18 260,70 292,152 Z" fill="#6aa84f" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><path d="M40,140 C80,80 115,45 150,38 C120,70 95,110 80,148 Z" fill="#8fce6a" opacity="0.7"/><g stroke="#2e5d23" stroke-width="3" fill="none" stroke-linecap="round"><path d="M70 60 l-6 -14 M78 58 l2 -15 M225 55 l6 -14 M218 58 l-2 -15 M150 30 l0 -14"/></g><g><circle cx="95" cy="42" r="5" fill="#ffd34d" stroke="#2e221d" stroke-width="2"/><circle cx="205" cy="40" r="5" fill="#ef95a6" stroke="#2e221d" stroke-width="2"/><circle cx="150" cy="26" r="4" fill="#ffffff" stroke="#2e221d" stroke-width="2"/></g><g fill="#4c7d38"><ellipse cx="80" cy="115" rx="14" ry="7"/><ellipse cx="220" cy="120" rx="16" ry="8"/></g></svg>`,
        };
        for (const [kind, svg] of Object.entries(moundSprites)) scene.load.svg(`mound-${kind}`, svgUrl(svg), { width: 600, height: 304 });
        if (moleDefs) {
          const hats = [
            `<polygon points="82,8 108,62 56,62" fill="#ef6b73" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><path d="M70 34 L96 34 M75 48 L101 48" stroke="#ffd166" stroke-width="5"/><circle cx="82" cy="8" r="8" fill="#4f9fe8" stroke="#2e221d" stroke-width="3"/>`,
            `<path d="M56 60 L56 34 L70 48 L82 28 L94 48 L108 34 L108 60 Z" fill="#ffd34d" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><circle cx="82" cy="54" r="4" fill="#e0483e"/><circle cx="64" cy="56" r="3" fill="#4f9fe8"/>`,
            `<path d="M52 62 C52 38 68 28 84 28 C100 28 112 42 112 62 Z" fill="#ffd34d" stroke="#2e221d" stroke-width="4"/><rect x="50" y="58" width="64" height="8" rx="4" fill="#2e221d"/><circle cx="104" cy="48" r="8" fill="#fff7cc" stroke="#2e221d" stroke-width="3"/>`,
            `<g fill="#ffffff" stroke="#2e221d" stroke-width="4"><circle cx="66" cy="34" r="15"/><circle cx="84" cy="24" r="17"/><circle cx="102" cy="34" r="15"/><rect x="56" y="42" width="56" height="20" rx="6"/></g>`,
            `<g fill="#ef95a6" stroke="#2e221d" stroke-width="3"><circle cx="52" cy="34" r="8"/><circle cx="76" cy="34" r="8"/><circle cx="64" cy="24" r="8"/><circle cx="64" cy="46" r="8"/></g><circle cx="64" cy="35" r="6" fill="#ffd34d" stroke="#2e221d" stroke-width="3"/>`,
            `<line x1="82" y1="58" x2="82" y2="32" stroke="#2e221d" stroke-width="5"/><ellipse cx="60" cy="26" rx="24" ry="7" fill="#4f9fe8" stroke="#2e221d" stroke-width="3" transform="rotate(-14 60 26)"/><ellipse cx="104" cy="26" rx="24" ry="7" fill="#ef6b73" stroke="#2e221d" stroke-width="3" transform="rotate(14 104 26)"/><circle cx="82" cy="30" r="6" fill="#ffd34d" stroke="#2e221d" stroke-width="3"/>`,
            `<path d="M84 58 C92 40 100 34 112 30" fill="none" stroke="#2e221d" stroke-width="4" stroke-linecap="round"/><circle cx="116" cy="28" r="10" fill="#ffffff" stroke="#2e221d" stroke-width="3"/><circle cx="118" cy="28" r="4" fill="#1b1411"/>`,
            `<path d="M58 60 L66 28 L76 50 L86 22 L96 48 L104 30 L110 60 Z" fill="#e0483e" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/>`,
          ];
          const faces = [
            ``,
            `<rect x="90" y="70" width="36" height="18" rx="8" fill="#1b1411"/><line x1="90" y1="76" x2="64" y2="72" stroke="#1b1411" stroke-width="5"/>`,
            `<circle cx="106" cy="80" r="13" fill="rgba(255,255,255,0.18)" stroke="#c9972f" stroke-width="4"/><path d="M116 90 C124 104 122 116 112 126" fill="none" stroke="#c9972f" stroke-width="3"/>`,
            `<path d="M112 104 C122 98 134 100 142 106 C134 112 122 112 112 104 Z" fill="#8a5631" stroke="#2e221d" stroke-width="3"/>`,
            `<polygon points="104,118 88,108 88,128" fill="#e0483e" stroke="#2e221d" stroke-width="3"/><polygon points="104,118 120,108 120,128" fill="#e0483e" stroke="#2e221d" stroke-width="3"/><circle cx="104" cy="118" r="5" fill="#ffd34d" stroke="#2e221d" stroke-width="2"/>`,
          ];
          const scarfColors = ['#4f9fe8', '#ef6b73', '#8bcf8b', '#ffc857'];
          const scarf = (c: string) => `<path d="M58 116 C76 108 96 108 110 118 L104 132 C88 124 72 124 60 130 Z" fill="${c}" stroke="#2e221d" stroke-width="3"/><polygon points="96,128 112,150 92,146" fill="${c}" stroke="#2e221d" stroke-width="3"/>`;
          const gameMoles = snapshot?.game?.moles ?? [];
          const count = Math.max(gameMoles.length, 8);
          for (let idx = 0; idx < count; idx++) {
            const mole = gameMoles[idx];
            const teamIndex = mole?.team ?? idx % 2;
            const team = snapshot?.teams[teamIndex];
            if (!team) continue;
            let seed = (mole?.variant ?? idx * 997 + 13) >>> 0 || 1;
            const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
            const accessories = hats[rnd(hats.length)] + faces[rnd(faces.length)] + (rnd(3) === 0 ? scarf(scarfColors[rnd(scarfColors.length)]) : '');
            for (const pose of ['repos', 'marche-a', 'marche-b', 'saut', 'ko', 'visee']) {
              const offset = pose === 'saut' ? 'translate(0,-28)' : pose === 'marche-a' ? 'translate(0,-3)' : '';
              const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="170" viewBox="-10 0 180 170" style="color:${team.color}">${moleDefs}<g transform="${offset}"><use href="#pose-${pose}"/>${accessories}</g></svg>`;
              scene.load.svg(`mole-${idx}-${pose}`, svgUrl(svg), { width: 360, height: 340 });
            }
          }
        }
        const pickupSprites: Record<string, string> = {
          shield: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><path d="M60 10 L100 27 V58 C100 86 83 102 60 112 C37 102 20 86 20 58 V27 Z" fill="#4f9fe8" stroke="#2e221d" stroke-width="6" stroke-linejoin="round"/><path d="M60 22 L88 34 V58 C88 78 76 92 60 100 C44 92 32 78 32 58 V34 Z" fill="#bfe3f3" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><path d="M44 52 L56 64 L78 40" fill="none" stroke="#2e221d" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
          heal: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><circle cx="60" cy="60" r="44" fill="#fffdf2" stroke="#2e221d" stroke-width="6"/><path d="M60 32 v56 M32 60 h56" stroke="#e0483e" stroke-width="15" stroke-linecap="round"/></svg>`,
          mega: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><circle cx="58" cy="74" r="34" fill="#8a5631" stroke="#2e221d" stroke-width="5"/><g fill="#a56d3e"><circle cx="45" cy="62" r="8"></circle><circle cx="72" cy="86" r="7"></circle><circle cx="43" cy="88" r="5"></circle></g><path d="M78 50 q8 -18 22 -21" fill="none" stroke="#2e221d" stroke-width="4" stroke-linecap="round"/><polygon points="104,14 107,22 115,22 109,27 111,35 104,30 97,35 99,27 93,22 101,22" fill="#ffd34d" stroke="#2e221d" stroke-width="2" stroke-linejoin="round"/></svg>`,
          boost: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><path d="M60 104 V48" stroke="#2e221d" stroke-width="12" stroke-linecap="round"/><path d="M60 104 V48" stroke="#3d7be0" stroke-width="7" stroke-linecap="round"/><path d="M34 66 L60 30 L86 66" fill="none" stroke="#2e221d" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="M34 66 L60 30 L86 66" fill="none" stroke="#7fa6d6" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 104 h60" stroke="#2e221d" stroke-width="9" stroke-linecap="round"/></svg>`,
          pierce: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><polygon points="60,12 84,52 60,108 36,52" fill="#9aa4ae" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><polygon points="60,12 84,52 60,60 36,52" fill="#c3cbd2"/><path d="M60 60 L60 108" stroke="#2e221d" stroke-width="4"/><g stroke="#7fd4ff" stroke-width="5" stroke-linecap="round"><path d="M18 40 h20 M14 62 h22 M20 84 h18"/></g></svg>`,
          bouncy: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><circle cx="60" cy="52" r="34" fill="#ff8a2b" stroke="#2e221d" stroke-width="5"/><path d="M30 44 C50 34 70 34 90 44 M28 64 C50 54 70 54 92 64" fill="none" stroke="#2e221d" stroke-width="4" stroke-linecap="round"/><path d="M22 98 C45 86 75 86 98 98" fill="none" stroke="#2e221d" stroke-width="5" stroke-linecap="round"/><circle cx="48" cy="40" r="5" fill="#fff3d6"/></svg>`,
          root: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><path d="M60 14 V52 M60 52 C45 66 30 70 18 84 M60 52 C75 66 90 70 102 84 M60 52 C58 72 52 88 40 102 M60 52 C64 74 72 88 84 100 M60 30 C48 38 38 38 26 32 M60 30 C72 38 82 38 94 32" fill="none" stroke="#8a5631" stroke-width="7" stroke-linecap="round"/><path d="M60 14 C52 24 68 24 60 14" fill="#6aa84f" stroke="#2e221d" stroke-width="3"/></svg>`,
          shackle: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><circle cx="36" cy="72" r="20" fill="none" stroke="#2e221d" stroke-width="12"/><circle cx="36" cy="72" r="20" fill="none" stroke="#9aa4ae" stroke-width="7"/><circle cx="84" cy="72" r="20" fill="none" stroke="#2e221d" stroke-width="12"/><circle cx="84" cy="72" r="20" fill="none" stroke="#9aa4ae" stroke-width="7"/><path d="M52 66 L68 78 M54 80 L70 64" stroke="#2e221d" stroke-width="8" stroke-linecap="round"/><path d="M60 26 v18 M48 36 h24" stroke="#e0483e" stroke-width="7" stroke-linecap="round"/></svg>`,
          rusty: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect x="18" y="44" width="74" height="30" rx="9" fill="#c97a45" stroke="#2e221d" stroke-width="5" transform="rotate(-18 55 59)"/><circle cx="92" cy="38" r="15" fill="#37505c" stroke="#2e221d" stroke-width="4"/><g fill="#8a4a26"><circle cx="40" cy="56" r="4"/><circle cx="62" cy="64" r="5"/><circle cx="30" cy="68" r="3"/></g><path d="M34 84 l30 0" stroke="#2e221d" stroke-width="7" stroke-linecap="round"/></svg>`,
          beehive: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><ellipse cx="42" cy="34" rx="20" ry="12" fill="#ffffff" stroke="#2e221d" stroke-width="4" transform="rotate(-25 42 34)"/><ellipse cx="72" cy="30" rx="18" ry="11" fill="#ffffff" stroke="#2e221d" stroke-width="4" transform="rotate(20 72 30)"/><ellipse cx="58" cy="66" rx="38" ry="28" fill="#ffd34d" stroke="#2e221d" stroke-width="5"/><path d="M44 46 C40 62 40 74 44 88 M62 40 C58 58 58 76 62 94 M80 48 C76 62 76 74 80 86" fill="none" stroke="#2e221d" stroke-width="6"/><path d="M28 58 C18 52 12 58 10 68 M88 58 C98 52 104 58 106 68" fill="none" stroke="#2e221d" stroke-width="4" stroke-linecap="round"/></svg>`,
          banana: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><path d="M24 34 C30 78 58 104 96 102 C70 88 48 64 40 30 Z" fill="#ffd34d" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><path d="M40 30 C44 18 54 12 64 12 C58 22 52 28 48 34 Z" fill="#6aa84f" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><path d="M40 48 C50 76 68 92 88 96" fill="none" stroke="#e0a92e" stroke-width="4" stroke-linecap="round"/></svg>`,
          confetti: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><path d="M34 106 L58 52 L84 70 Z" fill="#e0483e" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><path d="M58 52 L84 70 L72 84 L48 68 Z" fill="#ffd34d" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><g><circle cx="34" cy="34" r="5" fill="#4f9fe8"/><circle cx="60" cy="20" r="5" fill="#8bcf8b"/><circle cx="86" cy="32" r="5" fill="#ef6b73"/><rect x="44" y="40" width="10" height="6" fill="#ffc857" transform="rotate(24 49 43)"/><rect x="70" y="46" width="10" height="6" fill="#c996e8" transform="rotate(-20 75 49)"/></g></svg>`,
          magnet: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><path d="M28 18 V62 C28 86 46 102 60 102 C74 102 92 86 92 62 V18" fill="none" stroke="#2e221d" stroke-width="34"/><path d="M28 18 V62 C28 86 46 102 60 102 C74 102 92 86 92 62 V18" fill="none" stroke="#e0483e" stroke-width="24"/><rect x="14" y="10" width="28" height="26" fill="#e8edf2" stroke="#2e221d" stroke-width="4"/><rect x="78" y="10" width="28" height="26" fill="#e8edf2" stroke="#2e221d" stroke-width="4"/></svg>`,
        };
        for (const [type, svg] of Object.entries(pickupSprites)) scene.load.svg(`pickup-${type}`, svgUrl(svg), { width: 240, height: 240 });
      },
      create() {
        const scene = this as Phaser.Scene;
        // shortcut: internal resolution x2 + camera zoom 2 keeps world coords, kills pixelation on large screens.
        scene.cameras.main.setZoom(2).centerOn(WIDTH / 2, HEIGHT / 2);
        if (scene.textures.exists('background')) scene.add.image(0, 0, 'background').setOrigin(0).setDisplaySize(WIDTH, HEIGHT);
        const canvas = document.createElement('canvas');
        canvas.width = WIDTH * 2; canvas.height = HEIGHT * 2;
        const context = canvas.getContext('2d')!;
        context.scale(2, 2);
        const texture = scene.textures.addCanvas('terrain', canvas)!;
        scene.add.image(0, 0, 'terrain').setOrigin(0).setDisplaySize(WIDTH, HEIGHT);
        const graphics = scene.add.graphics();
        const moles = Array.from({ length: 8 }, () => scene.add.image(0, 0, '__MISSING').setDisplaySize(36, 34).setOrigin(0.5, 0.76));
        const labels = Array.from({ length: 8 }, () => scene.add.text(0, 0, '', { fontFamily: 'Arial', fontSize: '12px', fontStyle: 'bold', color: '#22332f', backgroundColor: '#fff9e9', padding: { x: 4, y: 2 }, resolution: 2 }).setOrigin(0.5));
        const pickups = Array.from({ length: 16 }, () => scene.add.image(0, 0, '__MISSING').setDisplaySize(34, 34).setDepth(5));
        const projectileImg = scene.add.image(0, 0, 'pickup-mega').setDisplaySize(18, 18).setDepth(6).setVisible(false);
        const hpPrev = new Array(8).fill(100);
        const hpShown = new Array(8).fill(100);
        const hpGhost = new Array(8).fill(100);
        const hpHitAt = new Array(8).fill(-10000);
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
            context.save(); context.clip();
            for (const mnt of MOUNDS) {
              const img = scene.textures.exists(`mound-${mnt.kind}`) ? scene.textures.get(`mound-${mnt.kind}`).getSourceImage() : null;
              if (img instanceof HTMLImageElement || img instanceof HTMLCanvasElement) {
                const h = mnt.width * 152 / 300;
                const top = surface(mnt.x) - 15 * (mnt.width / 300);
                context.drawImage(img, mnt.x - mnt.width / 2, top, mnt.width, h);
                const grad = context.createLinearGradient(0, top + h - 40, 0, top + h + 6);
                grad.addColorStop(0, 'rgba(169,120,85,0)');
                grad.addColorStop(1, 'rgba(169,120,85,1)');
                context.fillStyle = grad;
                context.fillRect(mnt.x - mnt.width / 2, top + h - 40, mnt.width, 46);
              }
            }
            context.restore();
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
            const color = Phaser.Display.Color.HexStringToColor(data.teams[m.team].color).color;
            const dead = m.hp <= 0;
            const aiming = i === game.active && game.phase === 'playing';
            const pose = dead ? 'ko' : !m.grounded ? 'saut' : aiming ? 'visee' : Math.abs(m.vx) > 5 ? (Math.floor(scene.time.now / 180) % 2 ? 'marche-a' : 'marche-b') : 'repos';
            const textureKey = `mole-${i}-${pose}`;
            const size = 34 + (m.variant % 4) * 3;
            if (scene.textures.exists(textureKey)) {
              moles[i].setVisible(true).setTexture(textureKey).setDisplaySize(size, size * 0.94).setPosition(m.x, m.y).setFlipX(m.team === 1);
            } else {
              moles[i].setVisible(!dead);
              if (!dead) { graphics.fillStyle(color, 1); graphics.fillCircle(m.x, m.y, 9); }
            }
            if (dead) return;
            const now = scene.time.now;
            if (m.hp < hpPrev[i]) {
              const dmg = hpPrev[i] - m.hp;
              hpHitAt[i] = now;
              const t = scene.add.text(m.x, m.y - 64, `-${dmg}`, { fontFamily: 'Arial', fontSize: '17px', fontStyle: 'bold', color: '#e0483e', stroke: '#fffdf2', strokeThickness: 4 }).setOrigin(0.5).setDepth(20);
              scene.tweens.add({ targets: t, y: m.y - 94, alpha: 0, duration: 850, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
            } else if (m.hp > hpPrev[i]) {
              const t = scene.add.text(m.x, m.y - 64, `+${m.hp - hpPrev[i]}`, { fontFamily: 'Arial', fontSize: '15px', fontStyle: 'bold', color: '#3d9b4f', stroke: '#fffdf2', strokeThickness: 4 }).setOrigin(0.5).setDepth(20);
              scene.tweens.add({ targets: t, y: m.y - 88, alpha: 0, duration: 750, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
            }
            hpPrev[i] = m.hp;
            hpShown[i] += (m.hp - hpShown[i]) * 0.18;
            if (Math.abs(m.hp - hpShown[i]) < 0.6) hpShown[i] = m.hp;
            if (now - hpHitAt[i] > 450) hpGhost[i] += (m.hp - hpGhost[i]) * 0.07;
            else hpGhost[i] = Math.max(hpGhost[i], m.hp);
            if (hpGhost[i] < m.hp || Math.abs(m.hp - hpGhost[i]) < 0.6) hpGhost[i] = m.hp;
            const sinceHit = now - hpHitAt[i];
            if (sinceHit < 140) { moles[i].x += (Math.random() - 0.5) * 4; moles[i].y += (Math.random() - 0.5) * 3; }
            const bx = m.x - 25, by = m.y - 46, bw = 50, bh = 10;
            const frac = Phaser.Math.Clamp(hpShown[i] / 100, 0, 1);
            const ghostFrac = Phaser.Math.Clamp(hpGhost[i] / 100, 0, 1);
            const lowPulse = m.hp <= 25 ? 0.65 + 0.35 * Math.sin(now / 130) : 1;
            graphics.fillStyle(0x2e221d, 1); graphics.fillRoundedRect(bx, by, bw, bh, 5);
            graphics.fillStyle(0xf3e6cf, 1); graphics.fillRoundedRect(bx + 2, by + 2, bw - 4, bh - 4, 3);
            if (ghostFrac > 0) { graphics.fillStyle(0xffb199, 0.95); graphics.fillRoundedRect(bx + 2, by + 2, (bw - 4) * ghostFrac, bh - 4, 3); }
            const barColor = frac > 0.5 ? 0x63c74d : frac > 0.25 ? 0xffc857 : 0xe0483e;
            if (frac > 0) { graphics.fillStyle(barColor, lowPulse); graphics.fillRoundedRect(bx + 2, by + 2, (bw - 4) * frac, bh - 4, 3); }
            const flash = Math.max(0, 1 - sinceHit / 350);
            if (flash > 0 && frac > 0) { graphics.fillStyle(0xffffff, flash * 0.75); graphics.fillRoundedRect(bx + 2, by + 2, (bw - 4) * frac, bh - 4, 3); }
            graphics.lineStyle(2, 0x2e221d, 0.35);
            for (const q of [0.25, 0.5, 0.75]) { const tx = bx + 2 + (bw - 4) * q; graphics.lineBetween(tx, by + 2, tx, by + bh - 2); }
            if (m.shield) { graphics.lineStyle(2, 0x4f9fe8, 1); graphics.strokeCircle(m.x, m.y, 16); }
            if (m.mega) { graphics.fillStyle(0xff8a2b, 1); graphics.fillCircle(m.x + 13, m.y - 14, 4); }
            if (m.boost) { graphics.fillStyle(0x3d7be0, 1); graphics.fillTriangle(m.x - 15, m.y - 18, m.x - 8, m.y - 18, m.x - 11, m.y - 24); }
            if (m.pierce) { graphics.fillStyle(0x7fd4ff, 1); graphics.fillCircle(m.x + 13, m.y + 2, 3); }
            if (m.bouncy) { graphics.fillStyle(0xffb84d, 1); graphics.fillCircle(m.x - 13, m.y + 2, 3); }
            if (m.beehive) { graphics.fillStyle(0xffd34d, 1); graphics.fillCircle(m.x - 13, m.y - 6, 3); }
            if (m.banana) { graphics.fillStyle(0xffe066, 1); graphics.fillCircle(m.x + 13, m.y - 6, 3); }
            if (m.confetti) { graphics.fillStyle(0xef6b73, 1); graphics.fillCircle(m.x, m.y + 14, 3); }
            if (m.rusty) { graphics.fillStyle(0xc97a45, 1); graphics.fillCircle(m.x, m.y - 19, 3); }
            if (m.noJump) { graphics.fillStyle(0x555555, 1); graphics.fillCircle(m.x - 13, m.y - 14, 3); }
            if (m.rooted) { graphics.fillStyle(0x8a5631, 1); graphics.fillCircle(m.x + 13, m.y - 6, 3); }
            if (i === game.active) { graphics.lineStyle(2, color, 1); graphics.strokeCircle(m.x, m.y, 13); }
            labels[i].setText(m.name).setPosition(m.x, m.y - 56);
            if (i === game.active && game.phase === 'playing' && i === data.players[data.seat]?.mole) {
              const a = Number(angle.value) * Math.PI / 180;
              graphics.lineStyle(3, 0x26392e, 1); graphics.lineBetween(m.x, m.y, m.x + Math.cos(a) * 25, m.y + Math.sin(a) * 25);
            }
          });
          game.pickups.forEach((p, i) => {
            const img = pickups[i];
            const key = `pickup-${p.type}`;
            if (!img || !scene.textures.exists(key)) return;
            img.setVisible(true).setTexture(key).setDisplaySize(34, 34)
              .setPosition(p.x, p.y + Math.sin(scene.time.now / 300 + p.id * 1.7) * 3);
          });
          for (let i = game.pickups.length; i < pickups.length; i++) pickups[i].setVisible(false);
          if (game.projectile) {
            const pr = game.projectile;
            const pkey = pr.pierce ? 'pickup-pierce' : pr.beehive ? 'pickup-beehive' : pr.confetti ? 'pickup-confetti' : pr.banana ? 'pickup-banana' : pr.bounces !== undefined && pr.bounces > 0 ? 'pickup-bouncy' : 'pickup-mega';
            if (scene.textures.exists(pkey)) {
              const size = pr.mega ? 26 : 18;
              projectileImg.setVisible(true).setTexture(pkey).setDisplaySize(size, size)
                .setTint(pr.pierce ? 0x7fd4ff : pr.bounces ? 0xffb84d : 0xffffff)
                .setPosition(pr.x, pr.y).setRotation(pr.age * 9);
            }
          } else projectileImg.setVisible(false);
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
