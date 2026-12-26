# Long Trajet : fiche de reprise

Ce fichier permet à un autre compte Claude (ou à une autre personne) de continuer le travail.
Il ne contient **aucun mot de passe, jeton ni clé**, et ne doit jamais en contenir : ce dépôt est public.

## Le besoin
Appli téléphone : liste d'étapes (adresse, heure d'arrivée prévue, et en option, saisis à la main : la charge prévue en %
à l'arrivée et au départ après recharge, et l'heure de départ après recharge (champs `socArr`, `socDep`, `hDep`).
Les boutons et les étapes ont un effet au survol et au toucher (onde).
L'étape en cours s'affiche en grand, la suivante en taille intermédiaire, les autres en petit. Un bouton, dans un bandeau opaque en bas de l'écran, démarre la première étape puis passe à la suivante : on choisit
**Waze, ABRP ou Google Maps**, la précédente passe en « Terminée » et la nouvelle en « En cours ». Après la dernière, il devient
« Terminer le trajet ». Toucher une étape permet seulement de la modifier, de la supprimer ou de tout remettre à zéro
(icônes). Le compte Google s'ouvre par le bouton en haut à droite.
Glisser vers le bas actualise : dernière version, synchronisation et nouveau calcul. En haut : avance ou retard
(barre graduée -60 à +60 min). Maquette retenue : la n° 25, **verte en avance, rose en retard**, sur fond anthracite (`#17191c`).
Maquettes : https://claude.ai/artifact/YJRxr9fkGDwAhmLXwHjbNt (privé au compte d'origine).

## Où est le code
- Dépôt : https://github.com/mickaelmrqr/long-trajet (branche `main`)
- Appli en ligne (GitHub Pages) : https://mickaelmrqr.github.io/long-trajet/
- Appli Watson, prise comme modèle : https://github.com/mickaelmrqr/watson

| Fichier | Rôle |
|---|---|
| `index.html` | écran et styles |
| `app.js` | logique (étapes, calcul, liens Waze / ABRP / Maps, synchronisation) |
| `config.js` | adresse publiée du script et identifiant « Se connecter avec Google » (publics) |
| `sw.js`, `manifest.webmanifest`, icônes | installation sur l'écran d'accueil, secours hors réseau |
| `Code.gs`, `appsscript.json` | copie du script Google |

## Google Apps Script
Projet « Long Trajet », séparé de Watson, sur le compte Google de l'utilisateur.
- Lien du projet (privé) : https://script.google.com/home/projects/1rpJAn9UFWr38cc1tlK4PIKwcO9bTFQO3NHlqB1fc2UrohhLAa3tBOi1B/edit
- Publié (version 1, 26/12/2026) en application Web : exécuter en tant que « Moi », accès « Tout le monde ».
  L'adresse `/exec` est dans `config.js`.
- **Seul le compte Google propriétaire est accepté** : l'appli envoie le jeton « Se connecter avec Google »,
  le script le vérifie et ouvre une session de 180 jours. Toute autre demande est refusée.
  « Tout le monde » reste nécessaire pour que la page GitHub puisse appeler le script.
- Identifiant de connexion Google : le même que Watson (autorisé pour `https://mickaelmrqr.github.io`).
- Autorisation Google déjà donnée (fonction `installer`). `deconnecterTout` ferme toutes les sessions.
- Après modification de `Code.gs` : *Déployer > Gérer les déploiements > Modifier > Nouvelle version*
  (l'adresse reste la même).
- Aucun mot de passe ni clé dans GitHub.

## Donner les accès à un autre compte
Pas de mot de passe à transmettre :
1. **GitHub** : sur le nouveau compte Claude, connecter le connecteur GitHub au compte `mickaelmrqr`
   (ou ajouter l'autre personne : dépôt > Settings > Collaborators).
2. **Google** : connecter Google Drive au même compte Google, ou partager le projet Apps Script avec l'autre adresse.
3. Lui donner l'adresse de ce fichier :
   https://github.com/mickaelmrqr/long-trajet/blob/main/PASSATION.md

## Règles de calcul
- Arrivée estimée = heure du calcul + durée de route Google (avec trafic si le service le renvoie).
  Premier calcul au toucher de l'étape, puis toutes les 5 min et au retour dans l'appli.
- Avance / retard = heure prévue - max(arrivée estimée, maintenant). Heure prévue la plus proche (gère minuit).
- À moins de 250 m de la destination, l'arrivée est figée.

## État au 26/12/2026
- [x] Code écrit et testé avec un faux script et une fausse connexion Google (Chromium, pas encore sur iPhone)
- [x] Dépôt GitHub public créé et fichiers envoyés (par la page web de GitHub : le connecteur GitHub de Claude ne peut pas écrire)
- [x] GitHub Pages activé
- [x] Projet Apps Script créé, autorisé et déployé
- [ ] Essai réel sur le téléphone : connexion Google (surtout depuis l'icône de l'écran d'accueil),
      position, calcul, ouverture de Waze, ABRP et Maps

## Pistes pour la suite (non faites)
- % de batterie : API Telemetry d'Iternio (clé à demander à contact@iternio.com), à garder côté script, jamais dans GitHub.
- % à l'arrivée : visible dans ABRP ; lecture par l'appli non confirmée.
- Alertes police / zones de contrôle : pas d'accès aux signalements Waze à ce jour. Carte intégrée abandonnée.
