import Phaser from 'phaser';
import { Client, type Room } from 'colyseus.js';
import { HEIGHT, MOUNDS, PLATFORMS, SPRINGS, surface, trajectory, WATER, WIDTH, type Game, type Team } from '../shared/game';
import backgroundSource from '../assets/Fond.dc.html?raw';
import moleSource from '../assets/Taupes.dc.html?raw';
import moundSource from '../assets/Motte.dc.html?raw';
import './style.css';

type Snapshot = { seat: number; teams: Team[]; players: { mole: number; ready: boolean; variant?: number }[]; game: Game | null };
const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = `
  <div class="shell">
    <header class="topbar"><a class="brand" href="/"><span class="brand-icon">✹</span> MOLES<span class="brand-dot">.</span></a><span class="top-note">DES TAUPES, DU BAZOOKA, ZÉRO JARDIN ÉPARGNÉ</span><span class="edition">BÊTA 01 — FUN GARANTI</span></header>
    <section id="home" class="screen home">
      <div class="hero-copy"><span class="eyebrow"><span class="live-dot"></span> 100% TAUPES · 0% SAGESSE</span><h1>Creuse fort,<br>tire loin, fais<br>des <em>BOUM</em><span class="brand-dot"> !</span></h1><p>De 2 à 8 joueurs, des bazookas, des mottes explosives et de la terre partout. La meilleure équipe remporte le jardin… ou ce qu'il en reste.</p><div class="hero-buttons"><button id="create" class="primary">Créer une partie <span>↗</span></button></div></div>
      <div class="hero-art" aria-hidden="true"><div class="art-sun"></div><div class="art-cloud cloud-one"></div><div class="art-cloud cloud-two"></div><div class="art-hill hill-back"></div><div class="art-hill hill-front"></div><div class="art-mole mole-one"><i></i><b>••</b></div><div class="art-mole mole-two"><i></i><b>••</b></div><div class="art-burst">✦</div><div class="art-label">LE TERRAIN EST<br><strong>À VOUS… ENFIN, PRESQUE.</strong></div><div class="art-number">01 / 01</div><div class="sticker sticker-boom" aria-hidden="true">BOUM !</div><div class="sticker sticker-friends" aria-hidden="true">2–8 copains</div><div class="join ticket"><label for="room-code">TON TICKET — TU AS UN CODE ?</label><div class="join-row"><input id="room-code" maxlength="32" placeholder="Code du salon" autocomplete="off"><button id="join" class="secondary">Rejoindre →</button></div></div></div><div class="marquee" aria-hidden="true"><div class="marquee-track">CREUSE ✹ TIRE ✹ BOUM ✹ SAUTE ✹ RAMASSE ✹ CREUSE ✹ TIRE ✹ BOUM ✹ SAUTE ✹ RAMASSE ✹ CREUSE ✹ TIRE ✹ BOUM ✹ SAUTE ✹ RAMASSE ✹ CREUSE ✹ TIRE ✹ BOUM ✹ SAUTE ✹ RAMASSE ✹ </div></div>
    </section>
    <section id="lobby" class="screen lobby" hidden><div class="section-head"><div><span class="eyebrow">CHUT… ÇA CREUSE</span><h2>Prépare tes taupes<span class="brand-dot"> !</span></h2><p>Balance le code à ta bande, choisis des noms ridicules et deviens le cauchemar du jardin.</p></div><button id="leave" class="text-button">← Quitter</button></div><div class="lobby-grid"><div class="panel team-panel"><div class="panel-title"><span>01 / TON ÉQUIPE</span><span class="small-badge">PERSONNALISATION</span></div><label>Nom de l'équipe<input id="team-name" maxlength="20" required></label><label>Couleur<select id="team-color"><option value="#ef6b73">Corail</option><option value="#4f9fe8">Bleu</option><option value="#ffc857">Jaune</option><option value="#8bcf8b">Vert</option><option value="#c996e8">Violet</option><option value="#ff9b55">Orange</option></select></label><p id="team-hint" class="hint"></p><label>Nom de ta taupe<input id="mole-name" maxlength="16" required></label><div id="mole-preview" class="mole-preview" aria-label="Aperçu de ta taupe"></div><button id="random-style" class="secondary wide" type="button">🎲 Style aléatoire</button><button id="ready" class="primary wide">Je suis prêt →</button></div><div class="lobby-side"><div class="code-card"><span>CODE DU SALON</span><div><strong id="display-code"></strong><button id="copy" class="copy-button" aria-label="Copier le code">COPIER ↗</button></div><p>Envoie ce code aux autres joueurs.</p></div><div class="panel players-panel"><div class="panel-title"><span>02 / JOUEURS</span><span id="player-count" class="small-badge"></span></div><div id="players"></div><button id="start" class="primary wide" disabled>Lancer la partie ↗</button><p id="lobby-hint" class="hint"></p></div></div></div></section>
    <section id="battle" class="screen battle" hidden><div class="battle-head"><div><span class="eyebrow">QUE LA PLUS MALINE TAUPE GAGNE</span><h2>C'est l'heure du BOUM<span class="brand-dot"> !</span></h2></div><button id="quit-game" class="text-button">← Quitter la partie</button></div><div class="game-bar"><div><span class="bar-label">TOUR DE</span><strong id="turn-label"></strong></div><div class="timer"><span class="bar-label">TEMPS RESTANT</span><strong id="timer"></strong></div><div id="my-effects" class="my-effects" aria-label="Tes bonus et malus"></div><div id="turn-status" class="turn-status"></div></div><div id="game-canvas"></div><div class="controls"><div class="control-copy"><strong>À TOI DE JOUER</strong><span>← → déplacer &nbsp; · &nbsp; Espace sauter &nbsp; · &nbsp; Entrée tirer &nbsp; · &nbsp; Marche sur un bonus pour le ramasser &nbsp; · &nbsp; ↑↓ piloter le lapin &nbsp; · &nbsp; Espace maintenu = jetpack</span></div><label>Angle <output id="angle-value">−45°</output><input id="angle" type="range" min="-180" max="0" value="-45"></label><label>Puissance <output id="power-value">315</output><input id="power" type="range" min="180" max="450" value="315"></label><button id="fire" class="primary">Tirer ↗</button></div><div id="result" class="result" hidden><h2 id="result-text"></h2><p>Bien joué ! Relance une partie pour une revanche.</p><button id="return-home" class="primary">Retour à l'accueil →</button></div></section>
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
let myVariant = Math.floor(Math.random() * 1000000);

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
    if (typeof me.variant === 'number') myVariant = me.variant;
    initialized = true;
    renderMolePreview();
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
    renderMolePreview();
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
      [mine.holy, '✝ Sainte Grenade', false],
      [mine.rabbit, '🐰 Super Lapin', false],
      [mine.grapple, '🪝 Grapin', false],
      [mine.jetpack, '🎒 Jetpack (Espace)', false],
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

const MOLE_DEFS = moleSource.match(/<defs>[\s\S]*?<\/defs>/)?.[0] ?? '';
const MOLE_HATS = [
  `<polygon points="82,8 108,62 56,62" fill="#ef6b73" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><path d="M70 34 L96 34 M75 48 L101 48" stroke="#ffd166" stroke-width="5"/><circle cx="82" cy="8" r="8" fill="#4f9fe8" stroke="#2e221d" stroke-width="3"/>`,
  `<path d="M56 60 L56 34 L70 48 L82 28 L94 48 L108 34 L108 60 Z" fill="#ffd34d" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><circle cx="82" cy="54" r="4" fill="#e0483e"/><circle cx="64" cy="56" r="3" fill="#4f9fe8"/>`,
  `<path d="M52 62 C52 38 68 28 84 28 C100 28 112 42 112 62 Z" fill="#ffd34d" stroke="#2e221d" stroke-width="4"/><rect x="50" y="58" width="64" height="8" rx="4" fill="#2e221d"/><circle cx="104" cy="48" r="8" fill="#fff7cc" stroke="#2e221d" stroke-width="3"/>`,
  `<g fill="#ffffff" stroke="#2e221d" stroke-width="4"><circle cx="66" cy="34" r="15"/><circle cx="84" cy="24" r="17"/><circle cx="102" cy="34" r="15"/><rect x="56" y="42" width="56" height="20" rx="6"/></g>`,
  `<g fill="#ef95a6" stroke="#2e221d" stroke-width="3"><circle cx="52" cy="34" r="8"/><circle cx="76" cy="34" r="8"/><circle cx="64" cy="24" r="8"/><circle cx="64" cy="46" r="8"/></g><circle cx="64" cy="35" r="6" fill="#ffd34d" stroke="#2e221d" stroke-width="3"/>`,
  `<line x1="82" y1="58" x2="82" y2="32" stroke="#2e221d" stroke-width="5"/><ellipse cx="60" cy="26" rx="24" ry="7" fill="#4f9fe8" stroke="#2e221d" stroke-width="3" transform="rotate(-14 60 26)"/><ellipse cx="104" cy="26" rx="24" ry="7" fill="#ef6b73" stroke="#2e221d" stroke-width="3" transform="rotate(14 104 26)"/><circle cx="82" cy="30" r="6" fill="#ffd34d" stroke="#2e221d" stroke-width="3"/>`,
  `<path d="M84 58 C92 40 100 34 112 30" fill="none" stroke="#2e221d" stroke-width="4" stroke-linecap="round"/><circle cx="116" cy="28" r="10" fill="#ffffff" stroke="#2e221d" stroke-width="3"/><circle cx="118" cy="28" r="4" fill="#1b1411"/>`,
  `<path d="M58 60 L66 28 L76 50 L86 22 L96 48 L104 30 L110 60 Z" fill="#e0483e" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/>`,
];
const MOLE_FACES = [
  ``,
  `<rect x="90" y="70" width="36" height="18" rx="8" fill="#1b1411"/><line x1="90" y1="76" x2="64" y2="72" stroke="#1b1411" stroke-width="5"/>`,
  `<circle cx="106" cy="80" r="13" fill="rgba(255,255,255,0.18)" stroke="#c9972f" stroke-width="4"/><path d="M116 90 C124 104 122 116 112 126" fill="none" stroke="#c9972f" stroke-width="3"/>`,
  `<path d="M112 104 C122 98 134 100 142 106 C134 112 122 112 112 104 Z" fill="#8a5631" stroke="#2e221d" stroke-width="3"/>`,
  `<polygon points="104,118 88,108 88,128" fill="#e0483e" stroke="#2e221d" stroke-width="3"/><polygon points="104,118 120,108 120,128" fill="#e0483e" stroke="#2e221d" stroke-width="3"/><circle cx="104" cy="118" r="5" fill="#ffd34d" stroke="#2e221d" stroke-width="2"/>`,
];
const SCARF_COLORS = ['#4f9fe8', '#ef6b73', '#8bcf8b', '#ffc857'];
function accessorySvg(seed: number): string {
  let s = seed >>> 0 || 1;
  const rnd = (n: number) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s % n; };
  const hat = MOLE_HATS[rnd(MOLE_HATS.length)];
  const face = MOLE_FACES[rnd(MOLE_FACES.length)];
  const scarfColor = SCARF_COLORS[rnd(SCARF_COLORS.length)];
  const scarf = rnd(3) === 0 ? `<path d="M58 116 C76 108 96 108 110 118 L104 132 C88 124 72 124 60 130 Z" fill="${scarfColor}" stroke="#2e221d" stroke-width="3"/><polygon points="96,128 112,150 92,146" fill="${scarfColor}" stroke="#2e221d" stroke-width="3"/>` : '';
  return hat + face + scarf;
}
function buildMoleSvg(defs: string, color: string, pose: string, seed: number): string {
  const offset = pose === 'saut' ? 'translate(0,-28)' : pose === 'marche-a' ? 'translate(0,-3)' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="170" viewBox="-10 0 180 170" style="color:${color}">${defs}<g transform="${offset}"><use href="#pose-${pose}"/>${accessorySvg(seed)}</g></svg>`;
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
        if (mound) scene.load.svg('mound-dirt', svgUrl(mound), { width: 900, height: 456 });
        const moundSprites: Record<string, string> = {
          rock: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="152" viewBox="0 0 300 152"><polygon points="15,152 55,72 105,28 155,14 208,44 258,82 288,152" fill="#9aa4ae" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><polygon points="105,28 155,14 170,80 120,95" fill="#c3cbd2" opacity="0.85"/><polygon points="208,44 258,82 230,152 185,110" fill="#7d8894" opacity="0.8"/><g stroke="#2e221d" stroke-width="3" fill="none" stroke-linecap="round"><path d="M120 95 L140 118 L132 140"/><path d="M185 110 L205 128"/></g><g fill="#6a7682"><circle cx="70" cy="110" r="6"/><circle cx="235" cy="120" r="5"/><circle cx="160" cy="60" r="4"/></g></svg>`,
          grass: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="152" viewBox="0 0 300 152"><path d="M8,152 C40,70 95,18 150,14 C205,18 260,70 292,152 Z" fill="#6aa84f" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><path d="M40,140 C80,80 115,45 150,38 C120,70 95,110 80,148 Z" fill="#8fce6a" opacity="0.7"/><g stroke="#2e5d23" stroke-width="3" fill="none" stroke-linecap="round"><path d="M70 60 l-6 -14 M78 58 l2 -15 M225 55 l6 -14 M218 58 l-2 -15 M150 30 l0 -14"/></g><g><circle cx="95" cy="42" r="5" fill="#ffd34d" stroke="#2e221d" stroke-width="2"/><circle cx="205" cy="40" r="5" fill="#ef95a6" stroke="#2e221d" stroke-width="2"/><circle cx="150" cy="26" r="4" fill="#ffffff" stroke="#2e221d" stroke-width="2"/></g><g fill="#4c7d38"><ellipse cx="80" cy="115" rx="14" ry="7"/><ellipse cx="220" cy="120" rx="16" ry="8"/></g></svg>`,
        };
        for (const [kind, svg] of Object.entries(moundSprites)) scene.load.svg(`mound-${kind}`, svgUrl(svg), { width: 900, height: 456 });
        if (moleDefs) {
          // accessories: accessorySvg() (module level, shared with lobby preview)
          const gameMoles = snapshot?.game?.moles ?? [];
          const count = Math.max(gameMoles.length, 8);
          for (let idx = 0; idx < count; idx++) {
            const mole = gameMoles[idx];
            const teamIndex = mole?.team ?? idx % 2;
            const team = snapshot?.teams[teamIndex];
            if (!team) continue;
            for (const pose of ['repos', 'marche-a', 'marche-b', 'saut', 'ko', 'visee']) {
              const svg = buildMoleSvg(moleDefs, team.color, pose, mole?.variant ?? idx * 997 + 13);
              scene.load.svg(`mole-${idx}-${pose}`, svgUrl(svg), { width: 360, height: 340 });
            }
          }
        }
        const pickupSprites: Record<string, string> = {
          shield: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc4ff"/><stop offset="1" stop-color="#2f7fd0"/></linearGradient></defs><ellipse cx="60" cy="110" rx="34" ry="7" fill="#2e221d" opacity="0.18"/><path d="M60 10 L100 27 V58 C100 86 83 102 60 112 C37 102 20 86 20 58 V27 Z" fill="url(#g)" stroke="#2e221d" stroke-width="6" stroke-linejoin="round"/><path d="M60 22 L88 34 V58 C88 78 76 92 60 100 C44 92 32 78 32 58 V34 Z" fill="#dcefff" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><path d="M40 66 L58 82 L84 48" fill="none" stroke="#1f6fb8" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 44 L52 30" stroke="#ffffff" stroke-width="6" stroke-linecap="round" opacity="0.55"/><g fill="#ffd34d" stroke="#2e221d" stroke-width="2"><polygon points="102,14 104,20 110,22 104,24 102,30 100,24 94,22 100,20"/><polygon points="14,62 16,67 21,69 16,71 14,76 12,71 7,69 12,67"/></g></svg>`,
          heal: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ffe9c9"/></linearGradient></defs><ellipse cx="60" cy="110" rx="34" ry="7" fill="#2e221d" opacity="0.18"/><circle cx="60" cy="60" r="45" fill="url(#g)" stroke="#2e221d" stroke-width="6"/><circle cx="60" cy="60" r="35" fill="#fffdf2" stroke="#e8b4a0" stroke-width="3"/><g transform="translate(4,4)"><rect x="50" y="30" width="20" height="60" rx="9" fill="#b03327"/><rect x="30" y="50" width="60" height="20" rx="9" fill="#b03327"/></g><rect x="50" y="30" width="20" height="60" rx="9" fill="#e0483e" stroke="#2e221d" stroke-width="4"/><rect x="30" y="50" width="60" height="20" rx="9" fill="#e0483e" stroke="#2e221d" stroke-width="4"/><ellipse cx="46" cy="38" rx="10" ry="5" fill="#ffffff" opacity="0.5" transform="rotate(-24 46 38)"/></svg>`,
          mega: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a56d3e"/><stop offset="1" stop-color="#6f4525"/></linearGradient></defs><ellipse cx="60" cy="110" rx="36" ry="7" fill="#2e221d" opacity="0.18"/><circle cx="58" cy="76" r="36" fill="url(#g)" stroke="#2e221d" stroke-width="5"/><ellipse cx="44" cy="58" rx="12" ry="7" fill="#ffffff" opacity="0.3" transform="rotate(-24 44 58)"/><g fill="#96603a"><circle cx="45" cy="64" r="8"/><circle cx="74" cy="88" r="7"/><circle cx="42" cy="90" r="6"/><circle cx="84" cy="66" r="5"/></g><path d="M52 84 L62 94 L56 104 M76 62 L84 74" fill="none" stroke="#4a2b14" stroke-width="3" stroke-linecap="round"/><g stroke="#4f8f3a" stroke-width="4" fill="none" stroke-linecap="round"><path d="M54 42 q-3 -12 -10 -16 M60 40 q0 -14 3 -20 M66 42 q5 -12 12 -15"/></g><path d="M78 50 q9 -19 24 -23" fill="none" stroke="#2e221d" stroke-width="4" stroke-linecap="round"/><polygon points="106,12 110,21 119,22 112,28 114,37 106,31 98,37 100,28 93,22 102,21" fill="#ffd34d" stroke="#ff8a2b" stroke-width="2" stroke-linejoin="round"/><circle cx="106" cy="24" r="4" fill="#ff8a2b"/></svg>`,
          boost: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><ellipse cx="60" cy="112" rx="36" ry="7" fill="#2e221d" opacity="0.18"/><path d="M60 100 V50" stroke="#2e221d" stroke-width="13" stroke-linecap="round"/><path d="M60 100 V50" stroke="#3d7be0" stroke-width="7" stroke-linecap="round"/><path d="M32 68 L60 26 L88 68" fill="none" stroke="#2e221d" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 68 L60 26 L88 68" fill="none" stroke="#7fa6d6" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M28 104 L44 96 L60 104 L76 96 L92 104" fill="none" stroke="#2e221d" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><g stroke="#7fa6d6" stroke-width="5" stroke-linecap="round"><path d="M16 48 v22 M104 48 v22 M22 80 v14 M98 80 v14"/></g></svg>`,
          pierce: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d7dee6"/><stop offset="1" stop-color="#7d8894"/></linearGradient></defs><ellipse cx="60" cy="112" rx="30" ry="6" fill="#2e221d" opacity="0.18"/><polygon points="60,10 86,52 60,110 34,52" fill="url(#g)" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><polygon points="60,10 86,52 60,62 34,52" fill="#eef3f8" opacity="0.85"/><g stroke="#4a5560" stroke-width="5" stroke-linecap="round"><path d="M42 44 L72 58 M46 64 L68 76 M52 84 L64 94"/></g><path d="M60 62 L60 110" stroke="#2e221d" stroke-width="4"/><rect x="48" y="6" width="24" height="12" rx="4" fill="#37505c" stroke="#2e221d" stroke-width="3"/><g stroke="#7fd4ff" stroke-width="5" stroke-linecap="round"><path d="M14 36 h22 M10 58 h24 M16 80 h20"/></g><polygon points="96,92 101,101 110,102 103,108 106,117 96,111 87,117 90,108 83,102 92,101" fill="#ffd34d" stroke="#2e221d" stroke-width="2" stroke-linejoin="round"/></svg>`,
          bouncy: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb84d"/><stop offset="1" stop-color="#f2762e"/></linearGradient></defs><ellipse cx="60" cy="108" rx="38" ry="7" fill="#2e221d" opacity="0.2"/><circle cx="60" cy="52" r="35" fill="url(#g)" stroke="#2e221d" stroke-width="5"/><path d="M29 44 C50 33 70 33 91 44 M27 66 C50 55 70 55 93 66" fill="none" stroke="#2e221d" stroke-width="5" stroke-linecap="round"/><ellipse cx="45" cy="36" rx="12" ry="7" fill="#ffffff" opacity="0.45" transform="rotate(-24 45 36)"/><g fill="none" stroke="#2e221d" stroke-width="5" stroke-linecap="round"><path d="M18 96 C45 84 75 84 102 96"/><path d="M30 108 C50 100 70 100 90 108" opacity="0.55"/></g></svg>`,
          root: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><ellipse cx="60" cy="110" rx="40" ry="7" fill="#2e221d" opacity="0.18"/><g fill="none" stroke-linecap="round"><path d="M60 22 V50 M60 50 C46 64 30 68 18 84 M60 50 C74 64 90 68 102 84 M60 50 C57 70 50 88 38 102 M60 50 C64 72 72 88 84 100" stroke="#2e221d" stroke-width="11"/><path d="M60 22 V50 M60 50 C46 64 30 68 18 84 M60 50 C74 64 90 68 102 84 M60 50 C57 70 50 88 38 102 M60 50 C64 72 72 88 84 100" stroke="#8a5631" stroke-width="6"/></g><g fill="#6aa84f" stroke="#2e221d" stroke-width="3"><ellipse cx="44" cy="24" rx="13" ry="7" transform="rotate(-32 44 24)"/><ellipse cx="76" cy="24" rx="13" ry="7" transform="rotate(32 76 24)"/><ellipse cx="60" cy="16" rx="12" ry="7"/></g><g fill="#a56d3e" stroke="#2e221d" stroke-width="2"><circle cx="24" cy="90" r="6"/><circle cx="96" cy="90" r="6"/><circle cx="44" cy="104" r="5"/></g><g><path d="M84 78 C84 68 94 68 94 78 Z" fill="#e0483e" stroke="#2e221d" stroke-width="3"/><rect x="86" y="78" width="7" height="10" fill="#fff3d6" stroke="#2e221d" stroke-width="2"/></g></svg>`,
          shackle: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><ellipse cx="60" cy="108" rx="42" ry="7" fill="#2e221d" opacity="0.18"/><circle cx="32" cy="74" r="21" fill="none" stroke="#2e221d" stroke-width="13"/><circle cx="32" cy="74" r="21" fill="none" stroke="#aab6c2" stroke-width="7"/><circle cx="88" cy="74" r="21" fill="none" stroke="#2e221d" stroke-width="13"/><circle cx="88" cy="74" r="21" fill="none" stroke="#aab6c2" stroke-width="7"/><g fill="none" stroke="#5b6a77" stroke-width="5"><ellipse cx="52" cy="70" rx="8" ry="5" transform="rotate(38 52 70)"/><ellipse cx="68" cy="80" rx="8" ry="5" transform="rotate(38 68 80)"/></g><path d="M52 24 C52 12 68 12 68 24" fill="none" stroke="#2e221d" stroke-width="6"/><rect x="46" y="22" width="28" height="22" rx="6" fill="#ffd34d" stroke="#2e221d" stroke-width="4"/><circle cx="60" cy="34" r="4" fill="#2e221d"/><path d="M34 64 l10 10" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity="0.6"/></svg>`,
          rusty: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d99a63"/><stop offset="1" stop-color="#9a5b33"/></linearGradient></defs><ellipse cx="60" cy="108" rx="40" ry="7" fill="#2e221d" opacity="0.18"/><g transform="rotate(-16 58 58)"><rect x="14" y="44" width="80" height="32" rx="10" fill="url(#g)" stroke="#2e221d" stroke-width="5"/><rect x="14" y="44" width="18" height="32" rx="8" fill="#37505c" stroke="#2e221d" stroke-width="4"/><ellipse cx="94" cy="60" rx="9" ry="15" fill="#2b3d47" stroke="#2e221d" stroke-width="4"/><ellipse cx="94" cy="60" rx="4" ry="8" fill="#101a20"/><path d="M36 52 L54 68 L44 72 M64 50 L76 64" fill="none" stroke="#5e351c" stroke-width="3" stroke-linecap="round"/></g><g fill="#8a4a26"><circle cx="38" cy="66" r="5"/><circle cx="62" cy="54" r="4"/><circle cx="50" cy="80" r="4"/></g><path d="M46 82 q4 10 0 16 q-6 -6 0 -16" fill="#a85f2f"/><path d="M66 78 q4 8 0 13 q-5 -5 0 -13" fill="#a85f2f"/><rect x="30" y="88" width="34" height="10" rx="5" fill="#37505c" stroke="#2e221d" stroke-width="3" transform="rotate(-16 47 93)"/></svg>`,
          beehive: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><g id="b"><ellipse cx="-6" cy="-13" rx="13" ry="7" fill="#ffffff" opacity="0.92" stroke="#2e221d" stroke-width="2.5" transform="rotate(-28 -6 -13)"/><ellipse cx="8" cy="-14" rx="11" ry="6" fill="#ffffff" opacity="0.85" stroke="#2e221d" stroke-width="2.5" transform="rotate(22 8 -14)"/><polygon points="-17,0 -26,-4 -26,4" fill="#2e221d"/><ellipse cx="0" cy="0" rx="17" ry="12" fill="#ffd34d" stroke="#2e221d" stroke-width="3.5"/><path d="M-7 -10 C-10 0 -10 0 -7 11 M3 -11 C0 0 0 0 3 11" fill="none" stroke="#2e221d" stroke-width="4.5"/><circle cx="13" cy="-1" r="7" fill="#2e221d"/><circle cx="15" cy="-3" r="2.2" fill="#ffffff"/><path d="M20 -6 l7 -5 M21 -1 l8 -2" stroke="#2e221d" stroke-width="2.5" stroke-linecap="round"/><path d="M9 -8 l8 -3" stroke="#2e221d" stroke-width="3" stroke-linecap="round"/></g></defs><ellipse cx="60" cy="108" rx="40" ry="7" fill="#2e221d" opacity="0.18"/><ellipse cx="60" cy="62" rx="53" ry="40" fill="none" stroke="#2e221d" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 11" opacity="0.4" transform="rotate(-10 60 62)"/><use href="#b" transform="translate(58,58) rotate(-6) scale(1.15)"/><use href="#b" transform="translate(24,36) rotate(-22) scale(0.78)"/><use href="#b" transform="translate(90,34) rotate(16) scale(0.72)"/><use href="#b" transform="translate(28,88) rotate(12) scale(0.68)"/><use href="#b" transform="translate(92,88) rotate(-14) scale(0.82)"/></svg>`,
          banana: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe066"/><stop offset="1" stop-color="#ffc42e"/></linearGradient></defs><ellipse cx="60" cy="110" rx="38" ry="7" fill="#2e221d" opacity="0.18"/><path d="M16 46 C22 80 44 98 72 102 C50 86 34 64 28 42 Z" fill="#ffcf4d" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><path d="M26 28 C32 76 60 104 100 102 C72 88 50 62 42 26 Z" fill="url(#g)" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><path d="M42 26 C46 14 56 8 66 8 C60 18 54 24 50 32 Z" fill="#6aa84f" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><path d="M42 46 C52 74 70 92 90 98" fill="none" stroke="#e0a92e" stroke-width="4" stroke-linecap="round"/><path d="M38 52 C46 74 62 90 80 97" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity="0.5"/><polygon points="98,96 108,100 100,108 90,104" fill="#8a5631" stroke="#2e221d" stroke-width="3" stroke-linejoin="round"/><g fill="#c98a1b"><circle cx="58" cy="70" r="3"/><circle cx="72" cy="84" r="3"/></g></svg>`,
          confetti: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><ellipse cx="60" cy="110" rx="36" ry="7" fill="#2e221d" opacity="0.18"/><g fill="none" stroke-width="4" stroke-linecap="round"><path d="M28 18 q10 10 2 18 q-7 7 2 12" stroke="#ef6b73"/><path d="M92 24 q-10 8 -2 16 q7 6 0 12" stroke="#4f9fe8"/><path d="M62 8 q8 8 0 14 q-6 5 1 10" stroke="#8bcf8b"/></g><g><circle cx="36" cy="34" r="5" fill="#4f9fe8" stroke="#2e221d" stroke-width="2"/><circle cx="58" cy="18" r="5" fill="#8bcf8b" stroke="#2e221d" stroke-width="2"/><circle cx="88" cy="36" r="5" fill="#ef6b73" stroke="#2e221d" stroke-width="2"/><rect x="42" y="38" width="11" height="7" fill="#ffc857" stroke="#2e221d" stroke-width="2" transform="rotate(24 47 41)"/><rect x="72" y="44" width="11" height="7" fill="#c996e8" stroke="#2e221d" stroke-width="2" transform="rotate(-20 77 47)"/><polygon points="48,22 50,27 55,27 51,30 52,35 48,32 44,35 45,30 41,27 46,27" fill="#ffd34d" stroke="#2e221d" stroke-width="1.5"/></g><path d="M32 108 L56 50 L86 68 Z" fill="#e0483e" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><polygon points="56,50 63,66 47,80 40,94 32,108" fill="#ffffff" opacity="0.22"/><path d="M58 52 L84 70 L72 86 L48 70 Z" fill="#ffd34d" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><ellipse cx="66" cy="62" rx="13" ry="8" fill="#37505c" stroke="#2e221d" stroke-width="3" transform="rotate(28 66 62)"/></svg>`,
          magnet: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f26d5d"/><stop offset="1" stop-color="#c93327"/></linearGradient></defs><ellipse cx="60" cy="108" rx="40" ry="7" fill="#2e221d" opacity="0.18"/><path d="M28 16 V62 C28 88 46 104 60 104 C74 104 92 88 92 62 V16" fill="none" stroke="#2e221d" stroke-width="36"/><path d="M28 16 V62 C28 88 46 104 60 104 C74 104 92 88 92 62 V16" fill="none" stroke="url(#g)" stroke-width="26"/><path d="M22 30 V58" stroke="#ffffff" stroke-width="6" stroke-linecap="round" opacity="0.45"/><rect x="13" y="8" width="30" height="28" rx="4" fill="#e8edf2" stroke="#2e221d" stroke-width="4"/><rect x="77" y="8" width="30" height="28" rx="4" fill="#e8edf2" stroke="#2e221d" stroke-width="4"/><g fill="#5b6a77"><circle cx="28" cy="22" r="4"/><circle cx="92" cy="22" r="4"/></g><path d="M46 44 L56 56 L48 62 L62 74" fill="none" stroke="#ffd34d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M74 44 L64 56 L72 62 L58 74" fill="none" stroke="#7fd4ff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
          rocket: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f26d5d"/><stop offset="1" stop-color="#c93327"/></linearGradient></defs><ellipse cx="60" cy="112" rx="32" ry="6" fill="#2e221d" opacity="0.18"/><path d="M60 8 C76 26 82 44 82 64 L38 64 C38 44 44 26 60 8 Z" fill="url(#g)" stroke="#2e221d" stroke-width="5" stroke-linejoin="round"/><rect x="38" y="62" width="44" height="28" rx="6" fill="#eef3f8" stroke="#2e221d" stroke-width="5"/><circle cx="60" cy="48" r="13" fill="#7fd4ff" stroke="#2e221d" stroke-width="4"/><circle cx="55" cy="43" r="4" fill="#ffffff" opacity="0.8"/><polygon points="38,78 16,104 38,98" fill="#e0483e" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><polygon points="82,78 104,104 82,98" fill="#e0483e" stroke="#2e221d" stroke-width="4" stroke-linejoin="round"/><path d="M48 90 C50 104 56 110 60 116 C64 110 70 104 72 90 Z" fill="#ff8a2b" stroke="#2e221d" stroke-width="3" stroke-linejoin="round"/><path d="M54 94 C56 102 58 106 60 110 C62 106 64 102 66 94 Z" fill="#ffd34d"/><path d="M34 58 q-8 14 -2 28 M86 58 q8 14 2 28" fill="none" stroke="#37505c" stroke-width="5" stroke-linecap="round"/><polygon points="96,16 98,22 104,24 98,26 96,32 94,26 88,24 94,22" fill="#ffd34d" stroke="#2e221d" stroke-width="2"/></svg>`,
          holy: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe066"/><stop offset="1" stop-color="#e0a92e"/></linearGradient></defs><ellipse cx="60" cy="112" rx="34" ry="6" fill="#2e221d" opacity="0.18"/><ellipse cx="60" cy="13" rx="29" ry="8" fill="none" stroke="#2e221d" stroke-width="9" transform="rotate(-8 60 13)"/><ellipse cx="60" cy="13" rx="29" ry="8" fill="none" stroke="#ffd34d" stroke-width="5" transform="rotate(-8 60 13)"/><circle cx="90" cy="32" r="10" fill="none" stroke="#2e221d" stroke-width="7"/><circle cx="90" cy="32" r="10" fill="none" stroke="#c9972f" stroke-width="3.5"/><rect x="46" y="26" width="28" height="17" rx="4" fill="#8a6d2f" stroke="#2e221d" stroke-width="4"/><ellipse cx="60" cy="76" rx="33" ry="40" fill="url(#g)" stroke="#2e221d" stroke-width="5"/><path d="M43 46 C51 66 51 88 43 106 M77 46 C69 66 69 88 77 106 M60 38 V114" fill="none" stroke="#b8862e" stroke-width="4"/><rect x="53" y="54" width="14" height="42" rx="5" fill="#fffdf2" stroke="#2e221d" stroke-width="3"/><rect x="39" y="68" width="42" height="14" rx="5" fill="#fffdf2" stroke="#2e221d" stroke-width="3"/><polygon points="18,30 20,36 26,38 20,40 18,46 16,40 10,38 16,36" fill="#ffd34d" stroke="#2e221d" stroke-width="2"/><polygon points="102,86 104,91 109,93 104,95 102,100 100,95 95,93 100,91" fill="#ffffff" stroke="#2e221d" stroke-width="2"/></svg>`,
          rabbit: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e8dcc8"/></linearGradient></defs><ellipse cx="60" cy="110" rx="40" ry="7" fill="#2e221d" opacity="0.18"/><ellipse cx="40" cy="40" rx="11" ry="30" fill="#fffdf2" stroke="#2e221d" stroke-width="4" transform="rotate(52 40 40)"/><ellipse cx="40" cy="40" rx="5" ry="20" fill="#f6a8bd" transform="rotate(52 40 40)"/><ellipse cx="56" cy="32" rx="11" ry="30" fill="#fffdf2" stroke="#2e221d" stroke-width="4" transform="rotate(38 56 32)"/><ellipse cx="56" cy="32" rx="5" ry="20" fill="#f6a8bd" transform="rotate(38 56 32)"/><path d="M20 58 C10 60 4 66 2 74 C10 76 18 74 24 70 Z" fill="#ff8a2b" stroke="#2e221d" stroke-width="3" stroke-linejoin="round"/><path d="M22 62 C15 64 11 68 9 73 C14 74 19 72 23 69 Z" fill="#ffd34d"/><rect x="22" y="38" width="27" height="23" rx="7" fill="#9aa4ae" stroke="#2e221d" stroke-width="4" transform="rotate(-8 35 49)"/><polygon points="26,58 38,68 24,74" fill="#37505c" stroke="#2e221d" stroke-width="3" stroke-linejoin="round"/><circle cx="26" cy="72" r="9" fill="#fffdf2" stroke="#2e221d" stroke-width="3"/><ellipse cx="62" cy="68" rx="38" ry="25" fill="url(#g)" stroke="#2e221d" stroke-width="5" transform="rotate(-6 62 68)"/><circle cx="96" cy="60" r="19" fill="url(#g)" stroke="#2e221d" stroke-width="5"/><circle cx="100" cy="56" r="3.5" fill="#2e221d"/><path d="M93 47 L107 51" stroke="#2e221d" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="113" cy="64" rx="5" ry="4" fill="#ef6b73" stroke="#2e221d" stroke-width="2"/><rect x="103" y="70" width="10" height="9" rx="2" fill="#ffffff" stroke="#2e221d" stroke-width="2"/><ellipse cx="86" cy="87" rx="11" ry="6" fill="#fffdf2" stroke="#2e221d" stroke-width="3" transform="rotate(-18 86 87)"/><ellipse cx="36" cy="88" rx="15" ry="7" fill="#fffdf2" stroke="#2e221d" stroke-width="3" transform="rotate(-12 36 88)"/></svg>`,
          grapple: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><ellipse cx="60" cy="112" rx="38" ry="6" fill="#2e221d" opacity="0.18"/><path d="M8 12 C28 28 44 32 58 36" fill="none" stroke="#2e221d" stroke-width="10" stroke-linecap="round"/><path d="M8 12 C28 28 44 32 58 36" fill="none" stroke="#a9743f" stroke-width="5" stroke-linecap="round" stroke-dasharray="8 6"/><path d="M58 30 V68 M58 68 C58 94 76 108 94 100 C106 95 110 82 102 72" fill="none" stroke="#2e221d" stroke-width="12" stroke-linecap="round"/><path d="M58 30 V68 M58 68 C58 94 76 108 94 100 C106 95 110 82 102 72" fill="none" stroke="#aab6c2" stroke-width="6" stroke-linecap="round"/><rect x="40" y="22" width="36" height="11" rx="5" fill="#37505c" stroke="#2e221d" stroke-width="3"/><rect x="50" y="42" width="16" height="7" rx="3" fill="#e0483e" stroke="#2e221d" stroke-width="2"/><rect x="50" y="56" width="16" height="7" rx="3" fill="#e0483e" stroke="#2e221d" stroke-width="2"/><polygon points="100,58 116,74 92,80" fill="#2e221d" stroke="#2e221d" stroke-width="2" stroke-linejoin="round"/></svg>`,
          jetpack: `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8edf2"/><stop offset="1" stop-color="#9aa4ae"/></linearGradient></defs><ellipse cx="60" cy="112" rx="36" ry="6" fill="#2e221d" opacity="0.18"/><rect x="34" y="30" width="52" height="56" rx="12" fill="#37505c" stroke="#2e221d" stroke-width="5"/><rect x="40" y="16" width="17" height="54" rx="8" fill="url(#g)" stroke="#2e221d" stroke-width="4"/><rect x="63" y="16" width="17" height="54" rx="8" fill="url(#g)" stroke="#2e221d" stroke-width="4"/><rect x="40" y="16" width="17" height="12" rx="5" fill="#e0483e" stroke="#2e221d" stroke-width="3"/><rect x="63" y="16" width="17" height="12" rx="5" fill="#e0483e" stroke="#2e221d" stroke-width="3"/><polygon points="42,70 55,70 48,84" fill="#2b3d47" stroke="#2e221d" stroke-width="3" stroke-linejoin="round"/><polygon points="65,70 78,70 72,84" fill="#2b3d47" stroke="#2e221d" stroke-width="3" stroke-linejoin="round"/><path d="M42 84 C44 96 48 104 48 112 C52 104 54 96 54 84 Z" fill="#ff8a2b" stroke="#2e221d" stroke-width="2.5" stroke-linejoin="round"/><path d="M66 84 C68 96 72 104 72 112 C76 104 78 96 78 84 Z" fill="#ff8a2b" stroke="#2e221d" stroke-width="2.5" stroke-linejoin="round"/><path d="M46 88 C47 95 48 99 48 104 C50 99 51 95 52 88 Z" fill="#ffd34d"/><path d="M70 88 C71 95 72 99 72 104 C74 99 75 95 76 88 Z" fill="#ffd34d"/><circle cx="60" cy="54" r="10" fill="#fffdf2" stroke="#2e221d" stroke-width="3"/><path d="M60 54 L65 48" stroke="#e0483e" stroke-width="3" stroke-linecap="round"/><path d="M28 44 C20 58 20 72 28 84 M92 44 C100 58 100 72 92 84" fill="none" stroke="#2e221d" stroke-width="5" stroke-linecap="round"/></svg>`,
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
        const platG = scene.add.graphics().setDepth(2);
        const balloonColors = [0xe0483e, 0xffb703, 0x4f9fe8];
        PLATFORMS.forEach((p, pi) => {
          const bc = balloonColors[pi % balloonColors.length];
          platG.lineStyle(3, 0x8a5631, 1);
          platG.lineBetween(p.x + 12, p.y, p.x + 4, p.y - 44);
          platG.lineBetween(p.x + p.w - 12, p.y, p.x + p.w - 4, p.y - 44);
          platG.fillStyle(bc, 1); platG.fillEllipse(p.x + 4, p.y - 60, 34, 42);
          platG.lineStyle(3, 0x2e221d, 1); platG.strokeEllipse(p.x + 4, p.y - 60, 34, 42);
          platG.fillStyle(bc, 1); platG.fillEllipse(p.x + p.w - 4, p.y - 52, 30, 38);
          platG.strokeEllipse(p.x + p.w - 4, p.y - 52, 30, 38);
          platG.fillStyle(0xffffff, 0.5); platG.fillEllipse(p.x - 4, p.y - 68, 10, 14);
          platG.fillStyle(0x2e221d, 1); platG.fillRoundedRect(p.x - 3, p.y - 3, p.w + 6, p.h + 6, 8);
          platG.fillStyle(0xb07a45, 1); platG.fillRoundedRect(p.x, p.y, p.w, p.h, 6);
          platG.fillStyle(0xffffff, 0.22); platG.fillRoundedRect(p.x, p.y, p.w, 5, 3);
          platG.lineStyle(2, 0x2e221d, 0.4);
          for (let kx = 1; kx < 4; kx++) platG.lineBetween(p.x + (p.w * kx) / 4, p.y + 2, p.x + (p.w * kx) / 4, p.y + p.h - 2);
          platG.fillStyle(0x2e221d, 1);
          for (const nx of [8, p.w - 8]) { platG.fillCircle(p.x + nx, p.y + p.h / 2, 2.5); }
        });
        const cloudG = scene.add.graphics().setDepth(1);
        const graphics = scene.add.graphics();
        const moles = Array.from({ length: 8 }, () => scene.add.image(0, 0, '__MISSING').setDisplaySize(54, 51).setOrigin(0.5, 0.76).setDepth(4));
        const labels = Array.from({ length: 8 }, () => scene.add.text(0, 0, '', { fontFamily: 'Arial', fontSize: '18px', fontStyle: 'bold', color: '#22332f', backgroundColor: '#fff9e9', padding: { x: 6, y: 3 }, resolution: 2 }).setOrigin(0.5));
        const pickups = Array.from({ length: 16 }, () => scene.add.image(0, 0, '__MISSING').setDisplaySize(51, 51).setDepth(5));
        const projectileImg = scene.add.image(0, 0, 'pickup-mega').setDisplaySize(27, 27).setDepth(6).setVisible(false);
        const hpPrev = new Array(8).fill(100);
        const hpShown = new Array(8).fill(100);
        const hpGhost = new Array(8).fill(100);
        const hpHitAt = new Array(8).fill(-10000);
        const prevGrounded = new Array(8).fill(false);
        const prevVy = new Array(8).fill(0);
        scene.events.on('update', () => {
          const data = snapshot;
          if (!data?.game) return;
          const game = data.game;
          if (lastHoles !== game.holes.length) {
            const newHoles = game.holes.slice(lastHoles);
            lastHoles = game.holes.length;
            context.clearRect(0, 0, WIDTH, HEIGHT);
            const hash = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
            const grad = context.createLinearGradient(0, 300, 0, WATER);
            grad.addColorStop(0, '#b57e4b'); grad.addColorStop(0.55, '#7c5230'); grad.addColorStop(1, '#5f3d22');
            context.fillStyle = grad;
            context.beginPath(); context.moveTo(0, WATER);
            for (let x = 0; x <= WIDTH; x++) context.lineTo(x, surface(x));
            context.lineTo(WIDTH, WATER); context.closePath(); context.fill();
            for (let i = 0; i < 240; i++) {
              const px = hash(i * 3 + 1) * WIDTH;
              const top = surface(px);
              const py = top + 10 + hash(i * 3 + 2) * Math.max(10, WATER - top - 18);
              const r = 2 + hash(i * 3 + 3) * 5;
              context.fillStyle = hash(i * 7 + 4) > 0.5 ? 'rgba(70,45,25,0.35)' : 'rgba(214,164,110,0.35)';
              context.beginPath(); context.ellipse(px, py, r * 1.6, r, 0, 0, Math.PI * 2); context.fill();
            }
            for (let i = 0; i < 22; i++) {
              const px = hash(i * 11 + 40) * WIDTH;
              const top = surface(px);
              const py = top + 16 + hash(i * 13 + 2) * Math.max(10, WATER - top - 26);
              context.fillStyle = 'rgba(155,155,155,0.5)';
              context.beginPath(); context.ellipse(px, py, 6 + hash(i * 5) * 8, 4 + hash(i * 7) * 5, 0, 0, Math.PI * 2); context.fill();
            }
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
            context.strokeStyle = '#4c7d38'; context.lineWidth = 12; context.lineCap = 'round'; context.beginPath();
            for (let x = 0; x <= WIDTH; x++) x === 0 ? context.moveTo(x, surface(x)) : context.lineTo(x, surface(x));
            context.stroke();
            context.strokeStyle = '#7ab648'; context.lineWidth = 6; context.beginPath();
            for (let x = 0; x <= WIDTH; x++) x === 0 ? context.moveTo(x, surface(x) - 4) : context.lineTo(x, surface(x) - 4);
            context.stroke();
            context.strokeStyle = '#69a84f'; context.lineWidth = 3; context.beginPath();
            for (let gx = 18; gx < WIDTH; gx += 41) {
              const gy = surface(gx);
              const th = 8 + hash(gx) * 7;
              context.moveTo(gx, gy - 2); context.lineTo(gx - 4, gy - th);
              context.moveTo(gx + 3, gy - 2); context.lineTo(gx + 3, gy - th - 3);
              context.moveTo(gx + 7, gy - 2); context.lineTo(gx + 10, gy - th + 2);
            }
            context.stroke();
            for (let fx = 90; fx < WIDTH; fx += 173) {
              const fy = surface(fx) - 9;
              context.fillStyle = '#f6a8bd';
              for (let k = 0; k < 5; k++) {
                const a = (k / 5) * Math.PI * 2;
                context.beginPath(); context.arc(fx + Math.cos(a) * 4, fy + Math.sin(a) * 4, 3.2, 0, Math.PI * 2); context.fill();
              }
              context.fillStyle = '#ffd34d';
              context.beginPath(); context.arc(fx, fy, 3, 0, Math.PI * 2); context.fill();
            }
            context.globalCompositeOperation = 'destination-out';
            for (const hole of game.holes) { context.beginPath(); context.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2); context.fill(); }
            context.globalCompositeOperation = 'source-over';
            texture.refresh();
            if (newHoles.length) scene.cameras.main.shake(140, 0.0045);
            for (const hole of newHoles) {
              const flash = scene.add.circle(hole.x, hole.y, 12, 0xffd34d, 0.9).setDepth(16);
              scene.tweens.add({ targets: flash, scaleX: hole.r / 12, scaleY: hole.r / 12, alpha: 0, duration: 240, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
              const rg = scene.add.graphics().setDepth(15);
              rg.lineStyle(6, 0xffe9b0, 0.95); rg.strokeCircle(0, 0, hole.r * 0.35);
              rg.setPosition(hole.x, hole.y);
              scene.tweens.add({ targets: rg, scaleX: 2.6, scaleY: 2.6, alpha: 0, duration: 380, ease: 'Quad.easeOut', onComplete: () => rg.destroy() });
              for (let j = 0; j < 6; j++) {
                const a2 = (Math.PI * 2 * j) / 6 + Math.random() * 0.5;
                const d2 = 40 + Math.random() * 45;
                const pc = scene.add.circle(hole.x, hole.y, 3 + Math.random() * 3, [0xffb84d, 0xff8a2b, 0xffe066][j % 3]).setDepth(10);
                scene.tweens.add({ targets: pc, x: hole.x + Math.cos(a2) * d2, y: hole.y + Math.sin(a2) * d2 + 30, alpha: 0, duration: 400 + Math.random() * 200, onComplete: () => pc.destroy() });
              }
              for (let i = 0; i < 10; i++) {
                const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
                const dist = 45 + Math.random() * 38;
                const p = scene.add.circle(hole.x, hole.y, 3 + Math.random() * 4, 0x8a5631).setDepth(10);
                scene.tweens.add({ targets: p, x: hole.x + Math.cos(a) * dist, y: hole.y + Math.sin(a) * dist + 38, alpha: 0, duration: 450 + Math.random() * 200, onComplete: () => p.destroy() });
              }
            }
          }
          graphics.clear();
          cloudG.clear();
          cloudG.fillStyle(0xffffff, 0.75);
          for (const cl of [{ y: 90, s: 1.2, v: 12, o: 0 }, { y: 155, s: 0.8, v: 8, o: 420 }, { y: 215, s: 1.5, v: 17, o: 820 }, { y: 60, s: 0.6, v: 6, o: 620 }]) {
            const cx = ((cl.o + (scene.time.now / 1000) * cl.v) % (WIDTH + 280)) - 140;
            cloudG.fillEllipse(cx, cl.y, 130 * cl.s, 42 * cl.s);
            cloudG.fillEllipse(cx - 42 * cl.s, cl.y + 8 * cl.s, 80 * cl.s, 30 * cl.s);
            cloudG.fillEllipse(cx + 46 * cl.s, cl.y + 6 * cl.s, 86 * cl.s, 32 * cl.s);
          }
          graphics.fillGradientStyle(0x6fb3cc, 0x6fb3cc, 0x2f6d8a, 0x2f6d8a, 1);
          graphics.fillRect(0, WATER, WIDTH, HEIGHT - WATER);
          graphics.lineStyle(3, 0xffffff, 0.45);
          graphics.beginPath();
          graphics.moveTo(0, WATER + 4);
          for (let x = 40; x <= WIDTH; x += 40) graphics.lineTo(x, WATER + 4 + Math.sin(scene.time.now / 280 + x / 55) * 2.5);
          graphics.strokePath();
          if (game.phase === 'playing' && game.active === data.players[data.seat]?.mole) {
            if (previewGame !== game || previewAngle !== angle.value || previewPower !== power.value) {
              previewGame = game;
              previewAngle = angle.value;
              previewPower = power.value;
              previewPoints = trajectory(game, Number(angle.value), Number(power.value));
            }
            graphics.fillStyle(0xfff4ce, 0.9);
            for (const point of previewPoints) graphics.fillCircle(point.x, point.y, 4);
            const impact = previewPoints.at(-1);
            if (impact) { graphics.lineStyle(3, 0xfff4ce, 0.9); graphics.strokeCircle(impact.x, impact.y, 8); }
          }
          game.moles.forEach((m, i) => {
            labels[i].setVisible(m.hp > 0);
            const color = Phaser.Display.Color.HexStringToColor(data.teams[m.team].color).color;
            const dead = m.hp <= 0;
            const aiming = i === game.active && game.phase === 'playing';
            const pose = dead ? 'ko' : !m.grounded ? 'saut' : aiming ? 'visee' : Math.abs(m.vx) > 5 ? (Math.floor(scene.time.now / 180) % 2 ? 'marche-a' : 'marche-b') : 'repos';
            const textureKey = `mole-${i}-${pose}`;
            const size = 51 + (m.variant % 4) * 4;
            if (scene.textures.exists(textureKey)) {
              const stretch = dead || m.grounded ? 0 : Phaser.Math.Clamp(Math.abs(m.vy) / 800, 0, 0.3);
              moles[i].setVisible(true).setTexture(textureKey).setDisplaySize(size * (1 - stretch * 0.25), size * 0.94 * (1 + stretch)).setPosition(m.x, m.y).setFlipX(m.team === 1);
            } else {
              moles[i].setVisible(!dead);
              if (!dead) { graphics.fillStyle(color, 1); graphics.fillCircle(m.x, m.y, 9); }
            }
            if (dead) return;
            let groundY = surface(m.x) + 6;
            for (const p of PLATFORMS) if (m.x >= p.x && m.x <= p.x + p.w && m.y < p.y) groundY = Math.min(groundY, p.y + 5);
            const shScale = Phaser.Math.Clamp(1 - (groundY - m.y) / 300, 0.25, 1);
            graphics.fillStyle(0x2e221d, 0.28 * shScale);
            graphics.fillEllipse(m.x, groundY, 40 * shScale, 11 * shScale);
            if (m.grounded && !prevGrounded[i] && prevVy[i] > 180) {
              for (let k = 0; k < 7; k++) {
                const a = Math.PI * (k / 6);
                const dust = scene.add.circle(m.x, m.y + 12, 3 + Math.random() * 3, 0xd9b98a, 0.8).setDepth(9);
                scene.tweens.add({ targets: dust, x: m.x + Math.cos(a) * (18 + Math.random() * 14) * (k % 2 ? 1 : -1), y: m.y + 12 - Math.random() * 8, alpha: 0, duration: 380, onComplete: () => dust.destroy() });
              }
            }
            if (m.grounded && Math.abs(m.vx) > 40 && Math.random() < 0.03) {
              const puff = scene.add.circle(m.x - Math.sign(m.vx) * 12, m.y + 12, 4, 0xd9b98a, 0.55).setDepth(9);
              scene.tweens.add({ targets: puff, y: m.y + 2, alpha: 0, duration: 320, onComplete: () => puff.destroy() });
            }
            prevGrounded[i] = m.grounded;
            prevVy[i] = m.vy;
            const now = scene.time.now;
            if (m.hp < hpPrev[i]) {
              const dmg = hpPrev[i] - m.hp;
              hpHitAt[i] = now;
              const t = scene.add.text(m.x, m.y - 96, `-${dmg}`, { fontFamily: 'Arial', fontSize: '26px', fontStyle: 'bold', color: '#e0483e', stroke: '#fffdf2', strokeThickness: 6 }).setOrigin(0.5).setDepth(20);
              scene.tweens.add({ targets: t, y: m.y - 141, alpha: 0, duration: 850, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
            } else if (m.hp > hpPrev[i]) {
              const t = scene.add.text(m.x, m.y - 96, `+${m.hp - hpPrev[i]}`, { fontFamily: 'Arial', fontSize: '23px', fontStyle: 'bold', color: '#3d9b4f', stroke: '#fffdf2', strokeThickness: 6 }).setOrigin(0.5).setDepth(20);
              scene.tweens.add({ targets: t, y: m.y - 132, alpha: 0, duration: 750, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
            }
            hpPrev[i] = m.hp;
            hpShown[i] += (m.hp - hpShown[i]) * 0.18;
            if (Math.abs(m.hp - hpShown[i]) < 0.6) hpShown[i] = m.hp;
            if (now - hpHitAt[i] > 450) hpGhost[i] += (m.hp - hpGhost[i]) * 0.07;
            else hpGhost[i] = Math.max(hpGhost[i], m.hp);
            if (hpGhost[i] < m.hp || Math.abs(m.hp - hpGhost[i]) < 0.6) hpGhost[i] = m.hp;
            const sinceHit = now - hpHitAt[i];
            if (sinceHit < 140) { moles[i].x += (Math.random() - 0.5) * 4; moles[i].y += (Math.random() - 0.5) * 3; }
            const bx = m.x - 38, by = m.y - 69, bw = 76, bh = 15;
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
            const speed = Math.hypot(m.vx, m.vy);
            if (speed > 260) {
              const ang = Math.atan2(m.vy, m.vx);
              const bx = m.x - Math.cos(ang) * 12, by = m.y - 4 - Math.sin(ang) * 12;
              const px = Math.cos(ang + Math.PI / 2), py = Math.sin(ang + Math.PI / 2);
              const len = 20 + Math.sin(now / 40) * 5;
              graphics.fillStyle(0xff8a2b, 0.9);
              graphics.fillTriangle(bx + px * 7, by + py * 7, bx - px * 7, by - py * 7, bx - Math.cos(ang) * len, by - Math.sin(ang) * len);
              graphics.fillStyle(0xffd34d, 0.95);
              graphics.fillTriangle(bx + px * 4, by + py * 4, bx - px * 4, by - py * 4, bx - Math.cos(ang) * len * 0.6, by - Math.sin(ang) * len * 0.6);
            }
            if (m.shield) { graphics.lineStyle(3, 0x4f9fe8, 1); graphics.strokeCircle(m.x, m.y, 24); }
            if (m.mega) { graphics.fillStyle(0xff8a2b, 1); graphics.fillCircle(m.x + 20, m.y - 21, 6); }
            if (m.boost) { graphics.fillStyle(0x3d7be0, 1); graphics.fillTriangle(m.x - 23, m.y - 27, m.x - 12, m.y - 27, m.x - 17, m.y - 36); }
            if (m.pierce) { graphics.fillStyle(0x7fd4ff, 1); graphics.fillCircle(m.x + 20, m.y + 3, 5); }
            if (m.bouncy) { graphics.fillStyle(0xffb84d, 1); graphics.fillCircle(m.x - 20, m.y + 3, 5); }
            if (m.beehive) { graphics.fillStyle(0xffd34d, 1); graphics.fillCircle(m.x - 20, m.y - 9, 5); }
            if (m.banana) { graphics.fillStyle(0xffe066, 1); graphics.fillCircle(m.x + 20, m.y - 9, 5); }
            if (m.confetti) { graphics.fillStyle(0xef6b73, 1); graphics.fillCircle(m.x, m.y + 21, 5); }
            if (m.rusty) { graphics.fillStyle(0xc97a45, 1); graphics.fillCircle(m.x, m.y - 29, 5); }
            if (m.noJump) { graphics.fillStyle(0x555555, 1); graphics.fillCircle(m.x - 20, m.y - 21, 5); }
            if (m.rooted) { graphics.fillStyle(0x8a5631, 1); graphics.fillCircle(m.x + 20, m.y - 9, 5); }
            if (i === game.active) { graphics.lineStyle(3, color, 1); graphics.strokeCircle(m.x, m.y, 20); }
            labels[i].setText(m.name).setPosition(m.x, m.y - 84);
            if (i === game.active && game.phase === 'playing' && i === data.players[data.seat]?.mole) {
              const a = Number(angle.value) * Math.PI / 180;
              graphics.lineStyle(5, 0x26392e, 1); graphics.lineBetween(m.x, m.y, m.x + Math.cos(a) * 38, m.y + Math.sin(a) * 38);
            }
          });
          game.pickups.forEach((p, i) => {
            const img = pickups[i];
            const key = `pickup-${p.type}`;
            if (!img || !scene.textures.exists(key)) return;
            img.setVisible(true).setTexture(key).setDisplaySize(51, 51)
              .setPosition(p.x, p.y + Math.sin(scene.time.now / 300 + p.id * 1.7) * 3);
          });
          for (let i = game.pickups.length; i < pickups.length; i++) pickups[i].setVisible(false);
          for (const s of SPRINGS) {
            const sy = surface(s.x) - 16 + Math.sin(scene.time.now / 220 + s.x) * 1.5;
            const gy = surface(s.x) + 4;
            graphics.lineStyle(5, 0x2e221d, 1);
            graphics.beginPath();
            graphics.moveTo(s.x - 16, gy);
            for (let k = 1; k <= 5; k++) graphics.lineTo(s.x + (k % 2 ? 14 : -14), gy - ((gy - sy) * k) / 5);
            graphics.lineTo(s.x, sy + 8);
            graphics.strokePath();
            graphics.fillStyle(0xe0483e, 1); graphics.fillRoundedRect(s.x - 26, sy - 6, 52, 14, 7);
            graphics.lineStyle(3, 0x2e221d, 1); graphics.strokeRoundedRect(s.x - 26, sy - 6, 52, 14, 7);
            graphics.fillStyle(0xffffff, 0.5); graphics.fillRoundedRect(s.x - 20, sy - 4, 40, 4, 2);
          }
          for (const r of game.rings) {
            const rr = r.r + Math.sin(scene.time.now / 300 + r.x) * 2;
            graphics.lineStyle(7, 0x2e221d, 1); graphics.strokeCircle(r.x, r.y, rr);
            graphics.lineStyle(5, 0xffd34d, 1); graphics.strokeCircle(r.x, r.y, rr);
            graphics.fillStyle(0xfff3b0, 1);
            for (let k = 0; k < 3; k++) {
              const a = scene.time.now / 500 + k * 2.1 + r.x;
              graphics.fillCircle(r.x + Math.cos(a) * rr, r.y + Math.sin(a) * rr, 4);
            }
          }
          if (game.projectile) {
            const pr = game.projectile;
            const pkey = pr.grapple ? 'pickup-grapple' : pr.rabbit ? 'pickup-rabbit' : pr.holy ? 'pickup-holy' : pr.pierce ? 'pickup-pierce' : pr.beehive ? 'pickup-beehive' : pr.confetti ? 'pickup-confetti' : pr.banana ? 'pickup-banana' : pr.bounces !== undefined && pr.bounces > 0 ? 'pickup-bouncy' : 'pickup-mega';
            if (scene.textures.exists(pkey)) {
              const size = pr.mega ? 39 : 27;
              const rot = pr.grapple ? Math.atan2(pr.vy, pr.vx) : pr.rabbit || pr.beehive ? Math.sin(pr.age * 14) * 0.3 : pr.age * 9;
              projectileImg.setVisible(true).setTexture(pkey).setDisplaySize(size, size)
                .setTint(pr.pierce ? 0x7fd4ff : pr.bounces ? 0xffb84d : 0xffffff)
                .setFlipX(pr.rabbit ? pr.vx < 0 : false)
                .setPosition(pr.x, pr.y).setRotation(rot);
            }
          } else projectileImg.setVisible(false);
        });
      },
    },
  });
}

function renderMolePreview() {
  const el = document.querySelector<HTMLElement>('#mole-preview');
  if (!el || !MOLE_DEFS) return;
  el.innerHTML = buildMoleSvg(MOLE_DEFS, colorInput.value || '#ef6b73', 'repos', myVariant);
}
function sendProfile() {
  room?.send('profile', { name: nameInput.value, color: colorInput.value, mole: moleName.value, variant: myVariant });
}
function fireShot() { room?.send('fire', { angle: Number(angle.value), power: Number(power.value) }); }
button('#create').onclick = () => void connect(true);
button('#join').onclick = () => void connect(false);
button('#leave').onclick = reset;
button('#quit-game').onclick = reset;
button('#return-home').onclick = reset;
button('#ready').onclick = () => room?.send('ready');
button('#random-style').onclick = () => { myVariant = Math.floor(Math.random() * 1000000); renderMolePreview(); sendProfile(); };
colorInput.addEventListener('input', renderMolePreview);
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
  if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && snapshot?.game) {
    event.preventDefault();
    room?.send('move', event.key === 'ArrowUp' ? -1 : 1);
    return;
  }
  if (!snapshot?.game || ['INPUT', 'SELECT'].includes((event.target as HTMLElement).tagName)) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter'].includes(event.key)) event.preventDefault();
  if (event.key === 'ArrowLeft') moving.left = true;
  if (event.key === 'ArrowRight') moving.right = true;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') room?.send('move', Number(moving.right) - Number(moving.left));
  if (event.key === 'ArrowUp') room?.send('move', -1);
  if (event.key === 'ArrowDown') room?.send('move', 1);
  if (!event.repeat && event.key === ' ') room?.send('jump');
  if (event.key === ' ') room?.send('jet', 1);
  if (!event.repeat && event.key === 'Enter') fireShot();
});
window.addEventListener('keyup', event => {
  if (event.key === 'ArrowLeft') moving.left = false;
  if (event.key === 'ArrowRight') moving.right = false;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') room?.send('move', Number(moving.right) - Number(moving.left));
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') room?.send('move', 0);
  if (event.key === ' ') room?.send('jet', 0);
});
window.addEventListener('blur', () => { moving = { left: false, right: false }; room?.send('move', 0); room?.send('jet', 0); });
