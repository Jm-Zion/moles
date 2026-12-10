# Moles

Prototype de jeu de combat 2D en ligne : quatre joueurs, deux équipes, une carte destructible et un bazooka. Chaque joueur contrôle sa propre taupe. Le serveur Colyseus fait autorité sur la partie ; Phaser affiche l'état reçu. Le décor et les poses des taupes utilisent les SVG des planches dans `assets/`.

## Démarrer

Prérequis : Node.js 20 et npm.

```sh
npm install
npm run dev
```

Ouvrir l'adresse affichée par Vite, généralement <http://localhost:5173>, dans quatre navigateurs. Créer un salon dans le premier, puis le rejoindre avec son code dans les trois autres. Les joueurs rejoignent alternativement les deux équipes. Chacun nomme sa taupe ; le premier joueur de chaque équipe choisit aussi son nom et sa couleur. Les quatre joueurs cliquent sur « Je suis prêt », puis l'hôte lance la partie.

Pour jouer depuis d'autres appareils du même réseau, ouvrir l'adresse réseau affichée par Vite. Tous les appareils doivent pouvoir joindre le serveur sur le port **2567**. Le serveur écoute sur ce port par défaut ; `PORT` permet de le modifier. Si son adresse diffère de celle du client, définir `VITE_SERVER_URL` avant de démarrer Vite, par exemple :

```sh
VITE_SERVER_URL=ws://192.168.1.10:2567 npm run dev
```

## Commandes

- Flèches gauche/droite : déplacement ; espace : saut.
- Curseurs : angle (−180° vers la gauche, 0° vers la droite) et puissance.
- Une trajectoire pointillée s'affiche pendant ton tour et suit les réglages de visée. Elle est indicative : l'état du jeu peut changer entre l'aperçu et le tir.
- Entrée ou bouton « Tirer » : lancer le projectile.
- Le tour dure 30 secondes ; le tir ou l'expiration du temps lance le tour suivant après stabilisation.

Les commandes de déplacement nécessitent un clavier. Une déconnexion ferme le salon ; il n'y a pas encore de reconnexion ni de sauvegarde des équipes.

## Vérification

```sh
npm test
npm run build
```

Pour une mise en ligne, servir `dist/` en HTTPS et exposer séparément le serveur Node avec WebSocket sécurisé (`wss://`). Configurer `VITE_SERVER_URL` à la compilation du client. Ce prototype n'a pas d'authentification ni de protection contre l'abus : ne pas le considérer prêt pour un déploiement public.

`npm audit` signale aussi des vulnérabilités dans la version de `nanoid` utilisée par Colyseus 0.16. Leur correction nécessite une mise à niveau majeure de Colyseus et de Node avant une mise en production.
