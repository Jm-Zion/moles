import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { createGame, explode, fire, jump, MAX_JUMPS, MOUNDS, MOVE_BUDGET, solid, surface, tick, trajectory, WATER, type Team } from '../shared/game';

const teams: Team[] = [
  { name: 'A', color: '#ef6b73', moles: ['A1', 'A2'] },
  { name: 'B', color: '#4f9fe8', moles: ['B1', 'B2'] },
];

describe('partie', () => {
  it('refuse les tirs des autres joueurs ou non numériques et limite les valeurs', () => {
    const game = createGame(teams);
    assert.equal(fire(game, 1, -45, 200), false);
    assert.equal(fire(game, 2, -45, 200), false);
    assert.equal(fire(game, 0, NaN, 200), false);
    assert.equal(fire(game, 0, 1000, 1000), true);
    assert.equal(game.projectile?.vx, 450);
    assert.equal(fire(game, 0, -45, 200), false);
  });

  it('détruit le terrain et blesse les taupes proches', () => {
    const game = createGame(teams);
    const mole = game.moles[0];
    const y = surface(mole.x) + 12;
    assert.equal(solid(mole.x, y, game.holes), true);
    explode(game, mole.x, y);
    assert.equal(solid(mole.x, y, game.holes), false);
    assert.ok(mole.hp < 100);
    assert.equal(mole.hp, 76, 'dégâts de base ÷2 (33 à force max, ~72% ici)');
    assert.equal(game.phase, 'settling');
  });

  it('simule un tir jusqu’à son impact et passe au joueur suivant', () => {
    const game = createGame(teams);
    assert.equal(fire(game, 0, -45, 210), true);
    for (let i = 0; i < 300 && game.phase !== 'playing'; i++) tick(game, 0);
    assert.equal(game.holes.length, 1);
    assert.equal(game.phase, 'playing');
    assert.equal(game.moles[game.active].team, 1);
  });

  it('prévoit le point d’impact sans modifier la partie', () => {
    const game = createGame(teams);
    const initial = structuredClone(game);
    const points = trajectory(game, -45, 210);
    assert.ok(points.length > 1);
    assert.deepEqual(game, initial);
    assert.equal(fire(game, 0, -45, 210), true);
    while (game.projectile) tick(game, 0);
    assert.deepEqual(points.at(-1), { x: game.holes[0].x, y: game.holes[0].y });
  });

  it('adapte la trajectoire à la visée et aux obstacles', () => {
    const game = createGame(teams);
    const standard = trajectory(game, -25, 220);
    assert.notDeepEqual(trajectory(game, -60, 220), standard);
    assert.notDeepEqual(trajectory(game, -25, 180), standard);
    const impact = standard.at(-1)!;
    game.holes.push({ ...impact, r: 72 });
    assert.notDeepEqual(trajectory(game, -25, 220).at(-1), impact);
  });

  it('change de tour après expiration et alterne les taupes', () => {
    const game = createGame(teams);
    game.seconds = 0.01;
    for (let i = 0; i < 190; i++) tick(game, 0);
    assert.equal(game.phase, 'playing');
    assert.equal(game.moles[game.active].team, 1);
    game.seconds = 0.01;
    for (let i = 0; i < 190; i++) tick(game, 0);
    assert.equal(game.active, 2);
    assert.equal(fire(game, 0, -45, 210), false);
    assert.equal(fire(game, 2, -45, 210), true);
  });

  it('élimine une taupe dans l’eau et annonce le vainqueur', () => {
    const game = createGame(teams);
    game.moles[0].hp = 0;
    game.moles[2].y = WATER;
    game.phase = 'settling';
    for (let i = 0; i < 190; i++) tick(game, 0);
    assert.equal(game.moles[2].hp, 0);
    assert.equal(game.phase, 'finished');
    assert.equal(game.winner, 1);
  });

  it('autorise seulement le personnage actif à sauter', () => {
    const game = createGame(teams);
    for (let i = 0; i < 30; i++) tick(game, 0);
    assert.equal(game.moles[0].grounded, true);
    jump(game, 1);
    assert.equal(game.moles[0].vy, 0);
    jump(game, 0);
    assert.ok(game.moles[0].vy < 0);
  });

  it('limite le nombre de sauts par tour', () => {
    const game = createGame(teams);
    for (let i = 0; i < 30; i++) tick(game, 0);
    assert.equal(game.moles[0].grounded, true);
    jump(game, 0);
    for (let i = 0; i < 40; i++) tick(game, 0);
    assert.equal(game.moles[0].grounded, true);
    jump(game, 0);
    for (let i = 0; i < 40; i++) tick(game, 0);
    assert.equal(game.moles[0].grounded, true);
    jump(game, 0);
    assert.equal(game.jumps, MAX_JUMPS);
    assert.equal(game.moles[0].vy, 0);
  });

  it('rend les mottes de terre solides et destructibles', () => {
    const game = createGame(teams);
    const cx = MOUNDS[0].x;
    const moundTop = surface(cx);
    const baseTop = 465;
    assert.ok(moundTop < baseTop, 'la motte surélève la surface');
    assert.equal(solid(cx, moundTop + 5, game.holes), true);
    assert.equal(solid(cx, moundTop - 2, game.holes), false);
    explode(game, cx, moundTop + 10);
    assert.equal(solid(cx, moundTop + 5, game.holes), false);
  });

  it('crée 2 à 8 taupes réparties sur deux équipes', () => {
    for (const count of [2, 3, 5, 8]) {
      const game = createGame(teams, count);
      assert.equal(game.moles.length, count);
      assert.equal(game.moles.filter(m => m.team === 0).length, Math.ceil(count / 2));
      assert.equal(game.moles.filter(m => m.team === 1).length, Math.floor(count / 2));
      for (const mole of game.moles) assert.ok(mole.hp === 100 && mole.name.length > 0 && Number.isInteger(mole.variant) && mole.variant >= 0);
    }
    const custom = createGame(teams, 2, [111, 222]);
    assert.deepEqual(custom.moles.map(m => m.variant), [111, 222], 'les variantes choisies au salon sont réutilisées en jeu');
  });

  it('spawn des bonus sur la map et les ramasse au contact', () => {
    const game = createGame(teams);
    assert.ok(game.pickups.length >= 2);
    const mole = game.moles[0];
    mole.hp = 50;
    game.pickups = [{ id: 99, x: mole.x, y: mole.y, type: 'heal' }];
    tick(game, 0);
    assert.equal(mole.hp, 80);
    assert.equal(game.pickups.length, 0);
  });

  it('le bouclier absorbe les dégâts d’une explosion', () => {
    const game = createGame(teams);
    const mole = game.moles[0];
    mole.shield = true;
    explode(game, mole.x, surface(mole.x) + 8);
    assert.equal(mole.hp, 100);
    assert.equal(mole.shield, false);
  });

  it('la méga-motte élargit le cratère', () => {
    const game = createGame(teams);
    game.moles[0].mega = true;
    assert.equal(fire(game, 0, -45, 210), true);
    assert.equal(game.moles[0].mega, false);
    assert.equal(game.projectile?.mega, true);
    for (let i = 0; i < 300 && game.holes.length === 0; i++) tick(game, 0);
    assert.equal(game.holes[0].r, 108);
  });

  it('le ressort booste le saut', () => {
    const game = createGame(teams);
    for (let i = 0; i < 30; i++) tick(game, 0);
    game.moles[0].boost = true;
    jump(game, 0);
    assert.equal(game.moles[0].vy, -460);
    assert.equal(game.moles[0].boost, false);
  });

  it('une taupe morte laisse tomber un bonus', () => {
    const game = createGame(teams);
    const mole = game.moles[1];
    mole.hp = 1;
    explode(game, mole.x, surface(mole.x) + 8);
    assert.equal(mole.hp, 0);
    for (let i = 0; i < 5; i++) tick(game, 0);
    assert.ok(game.pickups.some(p => p.id >= 3 && Math.abs(p.x - mole.x) < 2), 'drop avec nouvel id à la position de la taupe');
  });

  it('limite le déplacement par tour même touche maintenue', () => {
    const game = createGame(teams);
    for (let i = 0; i < 30; i++) tick(game, 0);
    assert.equal(game.moveLeft, MOVE_BUDGET);
    game.moveLeft = 1;
    for (let i = 0; i < 10; i++) tick(game, 1);
    assert.equal(game.moveLeft, 0);
    assert.equal(game.moles[game.active].vx, 0);
    game.seconds = 0.01;
    for (let i = 0; i < 190; i++) tick(game, 0);
    assert.equal(game.moveLeft, MOVE_BUDGET, 'budget réinitialisé au tour suivant');
  });

  it('plusieurs types de mottes avec des profils différents', () => {
    assert.deepEqual(MOUNDS.map(m => m.kind), ['dirt', 'grass', 'rock']);
    assert.ok(MOUNDS[2].rise > MOUNDS[1].rise, 'le rocher surélève plus que l’herbe');
    assert.ok(surface(975) < 465 && surface(600) < 465, 'les deux surélèvent la surface de base');
  });

  it('les bonus initiaux popent à des positions valides', () => {
    const game = createGame(teams);
    assert.equal(game.pickups.length, 3);
    for (const p of game.pickups) {
      assert.ok(p.x >= 60 && p.x <= 1140);
      assert.ok(Math.abs(p.y - (surface(p.x) - 24)) < 0.01);
      assert.ok(['shield', 'heal', 'mega', 'boost', 'pierce', 'bouncy', 'root', 'shackle', 'rusty', 'beehive', 'banana', 'confetti', 'magnet', 'rocket', 'holy', 'rabbit', 'grapple', 'jetpack'].includes(p.type));
    }
  });

  it('ramasse les nouveaux bonus et malus au contact', () => {
    const cases: [string, string][] = [
      ['pierce', 'pierce'], ['bouncy', 'bouncy'], ['rusty', 'rusty'], ['shackle', 'noJump'],
    ];
    for (const [type, flag] of cases) {
      const game = createGame(teams);
      const mole = game.moles[0];
      game.pickups = [{ id: 99, x: mole.x, y: mole.y, type: type as never }];
      tick(game, 0);
      assert.equal((mole as unknown as Record<string, boolean>)[flag], true, `${type} -> ${flag}`);
    }
  });

  it('le perce-terre traverse le sol avant d’exploser', () => {
    const game = createGame(teams);
    game.moles[0].pierce = true;
    assert.equal(fire(game, 0, -45, 210), true);
    assert.equal(game.projectile?.pierce, true);
    let entered = false;
    for (let i = 0; i < 400 && game.phase !== 'playing'; i++) {
      tick(game, 0);
      if (game.projectile && solid(game.projectile.x, game.projectile.y, game.holes)) entered = true;
    }
    assert.ok(entered, 'le projectile est passé dans le sol sans exploser');
  });

  it('la motte rebondissante rebondit sur le sol', () => {
    const game = createGame(teams);
    game.moles[0].bouncy = true;
    assert.equal(fire(game, 0, -70, 170), true);
    assert.equal(game.projectile?.bounces, 2);
    let bounced = false;
    for (let i = 0; i < 400 && game.phase !== 'playing'; i++) {
      tick(game, 0);
      if (game.projectile && (game.projectile.bounces ?? 2) < 2) bounced = true;
    }
    assert.ok(bounced);
  });

  it('les racines bloquent le déplacement au tour suivant', () => {
    const game = createGame(teams);
    for (let i = 0; i < 30; i++) tick(game, 0);
    game.moles[1].rooted = true;
    game.seconds = 0.01;
    for (let i = 0; i < 190; i++) tick(game, 0);
    assert.equal(game.moles[game.active].team, 1);
    assert.equal(game.moveLeft, 0);
    assert.equal(game.moles[game.active].rooted, false);
  });

  it('l’attache-pattes interdit le saut pendant le tour', () => {
    const game = createGame(teams);
    for (let i = 0; i < 30; i++) tick(game, 0);
    game.moles[0].noJump = true;
    jump(game, 0);
    assert.equal(game.moles[0].vy, 0);
  });

  it('le bazooka rouillé inverse la visée et perd en puissance', () => {
    const game = createGame(teams);
    game.moles[0].rusty = true;
    assert.equal(fire(game, 0, -45, 200), true);
    assert.ok((game.projectile?.vx ?? 0) < 0, 'tir inversé vers la gauche');
    assert.ok(Math.abs(game.projectile?.vx ?? 99) < 140, 'puissance réduite');
    assert.equal(game.moles[0].rusty, false);
  });

  it('le rucher guide le projectile vers l’ennemi', () => {
    const game = createGame(teams);
    game.moles[0].beehive = true;
    assert.equal(fire(game, 0, -90, 180), true);
    assert.equal(game.projectile?.beehive, true);
    assert.equal(game.moles[0].beehive, false);
    for (let i = 0; i < 12; i++) tick(game, 0);
    assert.ok((game.projectile?.vx ?? 0) > 20, 'le tir vertical penche vers la droite (ennemi)');
  });

  it('la banane fait moitié des dégâts mais propulse plus fort', () => {
    const game = createGame(teams);
    const mole = game.moles[0];
    explode(game, mole.x, surface(mole.x) + 12, { banana: true });
    assert.equal(mole.hp, 88);
    assert.ok(mole.vy < 0);
  });

  it('les confettis ne font aucun dégât', () => {
    const game = createGame(teams);
    const mole = game.moles[0];
    explode(game, mole.x, surface(mole.x) + 8, { confetti: true });
    assert.equal(mole.hp, 100);
    assert.ok(mole.vy < 0, 'mais ça propulse quand même');
  });

  it('l’aimant attire la taupe ennemie la plus proche', () => {
    const game = createGame(teams);
    const mole = game.moles[0];
    const foe = game.moles[1];
    foe.x = mole.x + 100; foe.y = surface(foe.x) - 10; foe.vx = 0; foe.vy = 0;
    game.pickups = [{ id: 99, x: mole.x, y: mole.y, type: 'magnet' }];
    tick(game, 0);
    assert.ok(foe.vx < 0, 'l’ennemi est aspiré vers le collectionneur');
  });

  it('la fusée catapulte la taupe de l’autre côté de la map', () => {
    const game = createGame(teams);
    for (let i = 0; i < 30; i++) tick(game, 0);
    const mole = game.moles[0];
    assert.ok(mole.x < 400);
    game.pickups = [{ id: 99, x: mole.x, y: mole.y, type: 'rocket' }];
    tick(game, 0);
    assert.equal(mole.vx, 645);
    assert.equal(mole.vy, -495);
    assert.equal(mole.rocket, true);
    tick(game, -1);
    assert.ok(mole.vx > 450, 'le contrôle du joueur n’écrase pas le vol');
  });

  it('la fusée part vers la gauche depuis le côté droit', () => {
    const game = createGame(teams);
    const mole = game.moles[1];
    game.pickups = [{ id: 99, x: mole.x, y: mole.y, type: 'rocket' }];
    tick(game, 0);
    assert.equal(mole.vx, -645);
    assert.equal(mole.vy, -495);
  });

  it('la Sainte Grenade rebondit 3 fois puis explose énorme', () => {
    const game = createGame(teams);
    game.moles[0].holy = true;
    assert.equal(fire(game, 0, -60, 200), true);
    assert.equal(game.projectile?.holy, true);
    assert.equal(game.projectile?.bounces, 3);
    const mole = game.moles[0];
    explode(game, mole.x, surface(mole.x) + 12, { holy: true });
    assert.equal(game.holes[0].r, 144);
    assert.equal(mole.hp, 0);
  });

  it('le Super Lapin vole presque droit et se pilote', () => {
    const game = createGame(teams);
    game.moles[0].rabbit = true;
    assert.equal(fire(game, 0, -90, 200), true);
    assert.equal(game.projectile?.rabbit, true);
    assert.equal(game.moles[0].rabbit, false);
    for (let i = 0; i < 15; i++) tick(game, -1);
    assert.ok(game.projectile);
    assert.ok(game.projectile.vy < -350, 'piloté vers le haut, tir vertical boosté');
  });

  it('le grapin tracte la taupe vers le point d’impact', () => {
    const game = createGame(teams);
    for (let i = 0; i < 30; i++) tick(game, 0);
    const mole = game.moles[0];
    mole.grapple = true;
    assert.equal(fire(game, 0, 0, 220), true);
    assert.equal(game.projectile?.grapple, true);
    assert.equal(game.projectile?.shooter, 0);
    let hooked = false;
    for (let i = 0; i < 200 && game.phase !== 'playing'; i++) {
      tick(game, 0);
      if (mole.swing && Math.hypot(mole.vx, mole.vy) > 400) { hooked = true; break; }
    }
    assert.ok(hooked, 'la taupe est tractée à 620px/s vers l’impact');
  });

  it('les plateformes flottantes sont solides et on peut y atterrir', () => {
    const game = createGame(teams);
    assert.equal(solid(390, 383, game.holes), true);
    assert.equal(solid(390, 367, game.holes), false);
    const mole = game.moles[0];
    mole.x = 390; mole.y = 300; mole.vx = 0; mole.vy = 0;
    for (let i = 0; i < 60 && !mole.grounded; i++) tick(game, 0);
    assert.equal(mole.grounded, true);
    assert.ok(Math.abs(mole.y - (375 - 14)) < 4, 'posé sur la plateforme à y=375');
  });

  it('le spring catapulte la taupe vers le ciel', () => {
    const game = createGame(teams);
    const mole = game.moles[0];
    mole.x = 255; mole.y = surface(255) - 14; mole.vx = 100; mole.vy = 0;
    for (let i = 0; i < 10 && mole.vy !== -580; i++) tick(game, 1);
    assert.equal(mole.vy, -580);
  });

  it('traverser un anneau en vol soigne et booste', () => {
    const game = createGame(teams);
    const mole = game.moles[0];
    mole.hp = 60;
    mole.x = 600; mole.y = 350; mole.vx = 400; mole.vy = 0; mole.rocket = true;
    tick(game, 0);
    assert.equal(game.rings.length, 1, 'un anneau consommé sur deux');
    assert.ok(mole.hp >= 85);
  });

  it('le jetpack pousse vers le haut tant qu’il a du carburant', () => {
    const game = createGame(teams);
    const mole = game.moles[0];
    game.pickups = [{ id: 99, x: mole.x, y: mole.y, type: 'jetpack' }];
    tick(game, 0);
    assert.equal(mole.jetpack, true);
    assert.equal(mole.jetFuel, 2.5);
    mole.vy = 0;
    for (let i = 0; i < 10; i++) tick(game, 0, true);
    assert.ok(mole.vy < -60, 'poussée nette vers le haut');
    assert.ok(mole.jetFuel < 2.5);
    for (let i = 0; i < 200 && mole.jetpack; i++) tick(game, 0, true);
    assert.equal(mole.jetpack, false);
  });
});
