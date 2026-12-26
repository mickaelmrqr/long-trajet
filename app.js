'use strict';
const $ = id => document.getElementById(id);
const lireLocal = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const ecrireLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let data = lireLocal('lt_donnees', { maj: 0, etapes: [] });
const CONFIG = window.LT_CONFIG || {};
let session = lireLocal('lt_session', '');
let position = null, choisie = null, modifiee = null, probleme = '', dernierCalcul = 0;

const connecte = () => !!(CONFIG.API_URL && session);
const enCours = () => data.etapes.find(e => e.etat === 'cours');

async function api(corps) {
  const r = await fetch(CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...corps, session })
  });
  const reponse = await r.json();
  if (reponse.erreur === 'session' && session) { oublierSession(); afficher(); ouvrirCompte(); }
  return reponse;
}

/* ---------- Sauvegarde ---------- */
function garder() { ecrireLocal('lt_donnees', data); }
function enregistrer() {
  data.maj = Date.now();
  garder();
  if (connecte()) api({ action: 'ecrire', etapes: data.etapes, maj: data.maj }).catch(() => {});
}
async function synchroniser() {
  if (!connecte()) return;
  try {
    const r = await api({ action: 'lire' });
    if (r.ok && r.donnees && r.donnees.maj > data.maj) { data = r.donnees; garder(); afficher(); }
    else if (r.ok && data.maj > (r.donnees?.maj || 0)) api({ action: 'ecrire', etapes: data.etapes, maj: data.maj }).catch(() => {});
  } catch {}
}

/* ---------- Position ---------- */
function suivrePosition() {
  if (!navigator.geolocation) return;
  navigator.geolocation.watchPosition(
    p => {
      const premiere = !position;
      position = { lat: p.coords.latitude, lon: p.coords.longitude, t: Date.now() };
      verifierArrivee();
      if (premiere) calculer();
    },
    () => { if (!position) { probleme = 'Active la localisation pour le calcul'; afficher(); } },
    { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 }
  );
}
function metres(a, b) {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) * r / 2), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371000;
}
function verifierArrivee() {
  const e = enCours();
  if (e && !e.arrive && e.lat != null && position && metres(position, e) < 250) {
    e.arrive = Date.now(); enregistrer(); afficher();
  }
}

/* ---------- Calcul ---------- */
async function calculer() {
  const e = enCours();
  if (!e || e.arrive || !connecte() || !position) return;
  dernierCalcul = Date.now();
  try {
    const r = await api({ action: 'trajet', lat: position.lat, lon: position.lon, adresse: e.adresse, destLat: e.lat, destLon: e.lon });
    if (enCours() !== e) return;
    if (!r.ok) throw new Error(r.erreur);
    e.eta = Date.now() + r.duree * 1000;
    if (e.lat == null) { e.lat = r.lat; e.lon = r.lon; }
    probleme = '';
    enregistrer();
  } catch (err) {
    probleme = String(err.message) === 'session' ? 'Reconnecte-toi avec Google' : 'Calcul impossible pour le moment';
  }
  afficher();
}
/** L'heure prévue "HH:MM" la plus proche de l'arrivée estimée (gère minuit). */
function prevue(heure, autour) {
  const [h, m] = heure.split(':').map(Number);
  return [-1, 0, 1].map(j => { const d = new Date(autour); d.setDate(d.getDate() + j); d.setHours(h, m, 0, 0); return d.getTime(); })
    .sort((a, b) => Math.abs(a - autour) - Math.abs(b - autour))[0];
}
function ecartMinutes(e, maintenant = Date.now()) {
  const arrivee = e.arrive || Math.max(e.eta, maintenant);
  return Math.round((prevue(e.heure, arrivee) - arrivee) / 60000);
}
const duree = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
const hhmm = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/* ---------- Affichage ---------- */
function barre(minutes) {
  const borne = Math.max(-60, Math.min(60, minutes));
  const x = 50 + borne / 60 * 46;
  $('curseur').style.left = x + '%';
  $('remplissage').style.left = Math.min(50, x) + '%';
  $('remplissage').style.width = Math.abs(x - 50) + '%';
}
function entete() {
  const e = enCours();
  let gros = '–', phrase = 'Touche une étape pour partir', etat = 'var(--cyan)', m = 0;
  if (!data.etapes.length) phrase = 'Ajoute ta première étape';
  else if (!e && data.etapes.every(x => x.etat === 'fait')) phrase = 'Toutes les étapes sont terminées';
  if (e) {
    if (e.eta || e.arrive) {
      m = ecartMinutes(e);
      etat = m < 0 ? 'var(--rose)' : 'var(--vert)';
      gros = m === 0 ? '0 min' : (m > 0 ? '+' : '-') + duree(Math.abs(m));
      const quoi = m === 0 ? 'Pile à l\'heure' : duree(Math.abs(m)).replace(/ min$/, Math.abs(m) > 1 ? ' minutes' : ' minute') + (m > 0 ? ' d\'avance' : ' de retard');
      phrase = e.arrive ? 'Arrivé : ' + quoi.charAt(0).toLowerCase() + quoi.slice(1) : quoi;
      if (probleme && !e.arrive) phrase += ' (ancien calcul)';
    } else {
      gros = '…';
      phrase = !connecte() ? 'Connecte-toi avec Google (+ puis Compte)' : (probleme || 'Calcul du trajet…');
    }
  }
  document.documentElement.style.setProperty('--etat', etat);
  $('gros').textContent = gros;
  $('phrase').textContent = phrase;
  barre(m);
}
function afficher() {
  entete();
  const liste = $('liste');
  liste.textContent = '';
  for (const e of data.etapes) {
    const statut = e.etat === 'fait' ? 'Terminée' : e.etat === 'cours'
      ? (e.arrive ? 'En cours · arrivé à ' + hhmm(e.arrive) : e.eta ? 'En cours · arrivée vers ' + hhmm(Math.max(e.eta, Date.now())) : 'En cours')
      : 'À venir';
    const li = document.createElement('li');
    li.className = e.etat;
    li.innerHTML = '<button class="etape"><span class="point"></span><span class="infos"><span class="nom"></span><span class="statut"></span></span><span class="heure"></span></button>';
    li.querySelector('.nom').textContent = e.nom;
    li.querySelector('.statut').textContent = statut;
    li.querySelector('.heure').textContent = e.heure;
    li.querySelector('button').onclick = () => ouvrir(e);
    liste.append(li);
  }
  $('vide').hidden = data.etapes.length > 0;
}

/* ---------- Ouvrir dans Waze ou ABRP ---------- */
const lienWaze = e => e.lat != null
  ? `https://waze.com/ul?ll=${e.lat}%2C${e.lon}&navigate=yes`
  : `https://waze.com/ul?q=${encodeURIComponent(e.adresse)}&navigate=yes`;
function lienAbrp(e) {
  const arrivee = { address: e.adresse, ...(e.lat != null && { lat: e.lat, lon: e.lon }) };
  const points = position ? [{ address: 'Ma position', lat: position.lat, lon: position.lon }, arrivee] : [arrivee];
  return 'https://abetterrouteplanner.com/?destinations=' + encodeURIComponent(JSON.stringify(points));
}
function ouvrir(e) {
  choisie = e;
  $('o-titre').textContent = e.nom;
  $('waze').href = lienWaze(e);
  $('abrp').href = lienAbrp(e);
  $('d-ouvrir').showModal();
}
/** La précédente passe en terminée, la choisie en cours. */
function demarrer(e) {
  if (e.etat !== 'cours') {
    const ancienne = enCours();
    if (ancienne) ancienne.etat = 'fait';
    Object.assign(e, { etat: 'cours', clic: Date.now(), eta: null, arrive: null });
    probleme = '';
    enregistrer();
  }
  afficher();
  calculer();
}
for (const id of ['waze', 'abrp']) $(id).addEventListener('click', () => {
  const e = choisie;
  setTimeout(() => { $('d-ouvrir').close(); demarrer(e); }, 0); // le lien s'ouvre d'abord
});
$('o-fait').onclick = () => { choisie.etat = 'fait'; enregistrer(); $('d-ouvrir').close(); afficher(); };
$('o-supprimer').onclick = () => {
  if (!confirm(`Supprimer « ${choisie.nom} » ?`)) return;
  data.etapes = data.etapes.filter(x => x !== choisie);
  enregistrer(); $('d-ouvrir').close(); afficher();
};
$('o-modifier').onclick = () => { $('d-ouvrir').close(); formulaire(choisie); };

/* ---------- Ajouter / modifier ---------- */
function formulaire(e) {
  modifiee = e || null;
  $('e-titre').textContent = e ? 'Modifier l\'étape' : 'Nouvelle étape';
  $('e-adresse').value = e?.adresse || '';
  $('e-nom').value = e?.nom || '';
  $('e-heure').value = e?.heure || '';
  $('d-etape').showModal();
}
$('plus').onclick = () => formulaire();
$('f-etape').onsubmit = async ev => {
  ev.preventDefault();
  const adresse = $('e-adresse').value.trim();
  if (!adresse) return;
  let e = modifiee;
  const nouvelleAdresse = !e || e.adresse !== adresse;
  if (!e) { e = { id: Date.now().toString(36), etat: 'avenir' }; data.etapes.push(e); }
  Object.assign(e, { adresse, nom: $('e-nom').value.trim() || adresse.split(',')[0], heure: $('e-heure').value });
  if (nouvelleAdresse) Object.assign(e, { lat: null, lon: null, eta: null, arrive: null });
  enregistrer(); $('d-etape').close(); afficher();
  if (nouvelleAdresse && connecte()) {
    try {
      const r = await api({ action: 'geocode', adresse });
      if (r.ok && e.adresse === adresse) { e.lat = r.lat; e.lon = r.lon; enregistrer(); }
    } catch {}
  }
  if (e.etat === 'cours') calculer();
};

/* ---------- Compte Google ---------- */
function oublierSession() { session = ''; ecrireLocal('lt_session', ''); }
function message(texte) { $('c-erreur').textContent = texte; }
let boutonPret = false;
function preparerBouton() {
  if (boutonPret || !CONFIG.CLIENT_ID) return;
  if (!window.google?.accounts?.id) return;
  google.accounts.id.initialize({ client_id: CONFIG.CLIENT_ID, callback: connexion });
  google.accounts.id.renderButton($('c-google'), { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', locale: 'fr', width: 280 });
  boutonPret = true;
}
function ouvrirCompte() {
  if ($('d-compte').open) return;
  $('c-google').hidden = !!session;
  $('c-sortir').hidden = !session;
  $('c-aide').textContent = session
    ? 'Connecté. Seul ton compte Google est accepté.'
    : 'Connecte-toi une fois : seul ton compte Google est accepté. Sans connexion, Waze et ABRP fonctionnent, mais pas le calcul d\'avance ou de retard.';
  message(CONFIG.API_URL ? '' : 'Le script Google n\'est pas encore publié.');
  $('d-compte').showModal();
  preparerBouton();
  if (!session && !boutonPret) message('Bouton Google indisponible : vérifie le réseau.');
}
async function connexion(reponse) {
  message('Connexion…');
  try {
    const r = await api({ action: 'connexion', jeton: reponse.credential });
    if (!r.ok) throw new Error(r.erreur);
    session = r.session; ecrireLocal('lt_session', session); probleme = '';
    $('d-compte').close();
    await synchroniser(); afficher(); calculer();
  } catch (err) {
    message(String(err.message) === 'compte' ? 'Ce compte Google n\'est pas autorisé.' : 'Connexion impossible, réessaie.');
  }
}
$('e-compte').onclick = () => { $('d-etape').close(); ouvrirCompte(); };
$('c-sortir').onclick = async () => {
  try { await api({ action: 'deconnexion' }); } catch {}
  oublierSession(); $('d-compte').close(); afficher();
};
$('c-vider').onclick = () => {
  if (!confirm('Vider toute la liste ?')) return;
  data.etapes = []; enregistrer(); $('d-compte').close(); afficher();
};
window.onGoogleLibraryLoad = () => { if ($('d-compte').open) { preparerBouton(); if (boutonPret) message(''); } };
for (const b of document.querySelectorAll('[data-fermer]')) b.onclick = () => b.closest('dialog').close();

/* ---------- Démarrage ---------- */
setInterval(() => {
  if (document.hidden) return;
  if (Date.now() - dernierCalcul > 5 * 60000) calculer();
  afficher();
}, 20000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  afficher(); synchroniser();
  if (Date.now() - dernierCalcul > 60000) calculer();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
afficher();
suivrePosition();
synchroniser();
if (CONFIG.API_URL && !session) ouvrirCompte();
