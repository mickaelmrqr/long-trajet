# Long Trajet : fiche de reprise

Ce fichier permet à un autre compte Claude (ou à une autre personne) de continuer le travail.
Il ne contient **aucun mot de passe, jeton ni clé**, et ne doit jamais en contenir : ce dépôt est public.

## Le besoin
Appli téléphone : liste d'étapes (adresse, heure d'arrivée prévue). Au toucher d'une étape, la précédente passe
en « Terminée », la choisie en « En cours », et elle s'ouvre dans **Waze ou ABRP**. En haut : avance ou retard
(barre graduée -60 à +60 min). Maquette retenue : la n° 25, **verte en avance, rose en retard**.
Maquettes : https://claude.ai/artifact/YJRxr9fkGDwAhmLXwHjbNt (privé au compte d'origine).

## Où est le code
- Dépôt : https://github.com/mickaelmrqr/long-trajet (branche `main`)
- Appli en ligne (GitHub Pages) : https://mickaelmrqr.github.io/long-trajet/
- Appli Watson, prise comme modèle : https://github.com/mickaelmrqr/watson

| Fichier | Rôle |
|---|---|
| `index.html` | écran et styles |
| `app.js` | logique (étapes, calcul, liens Waze / ABRP, synchronisation) |
| `config.js` | adresse du script (facultatif, peut se coller dans l'appli) |
| `sw.js`, `manifest.webmanifest`, icônes | installation sur l'écran d'accueil, secours hors réseau |
| `Code.gs`, `appsscript.json` | copie du script Google |

## Google Apps Script
Projet « Long Trajet », séparé de Watson, sur le compte Google de l'utilisateur.
- Lien du projet : **pas encore créé** (à compléter)
- Mise en service : exécuter `installer` (autorisation Google, affiche la clé d'accès), puis
  *Déployer > Nouveau déploiement > Application Web* (exécuter en tant que : moi ; accès : tout le monde).
- Dans l'appli : bouton **+** > **Réglages** : coller l'adresse `/exec` et la clé.
- La clé est rangée dans les *Propriétés du script*, l'adresse et la clé dans le téléphone. Jamais dans GitHub.
- Après modification de `Code.gs` : *Déployer > Gérer les déploiements > Modifier > Nouvelle version*
  (l'adresse reste la même).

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
- [x] Code écrit et testé avec un faux script (Chromium, pas encore sur iPhone)
- [x] Dépôt GitHub public créé et fichiers envoyés (par la page web de GitHub : le connecteur GitHub de Claude ne peut pas écrire)
- [ ] GitHub Pages activé
- [ ] Projet Apps Script créé, autorisé et déployé
- [ ] Essai réel sur le téléphone : position, calcul, ouverture de Waze et ABRP depuis l'appli installée

## Pistes pour la suite (non faites)
- % de batterie : API Telemetry d'Iternio (clé à demander à contact@iternio.com), à garder côté script, jamais dans GitHub.
- % à l'arrivée : visible dans ABRP ; lecture par l'appli non confirmée.
- Alertes police / zones de contrôle : pas d'accès aux signalements Waze à ce jour. Carte intégrée abandonnée.
