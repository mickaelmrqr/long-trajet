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
/** La prochaine étape à faire : après celle en cours, sinon la première pas terminée. */
const prochaine = () => data.etapes.slice(data.etapes.indexOf(enCours()) + 1).find(x => x.etat !== 'fait');
/** Le bouton du bas : démarrer, passer à la suivante, ou terminer après la dernière. */
function boutonSuite() {
  const c = enCours(), n = prochaine();
  $('suite').hidden = !n && !c;
  $('suite-titre').textContent = !n ? 'Terminer le trajet' : data.etapes.some(x => x.etat !== 'avenir') ? 'Étape suivante' : 'Démarrer';
  $('suite-nom').textContent = (n || c)?.nom || '';
}
function barre(minutes) {
  const borne = Math.max(-60, Math.min(60, minutes));
  const x = 50 + borne / 60 * 46;
  $('curseur').style.left = x + '%';
  $('remplissage').style.left = Math.min(50, x) + '%';
  $('remplissage').style.width = Math.abs(x - 50) + '%';
}
function entete() {
  const e = enCours();
  let gros = '–', phrase = 'Appuie sur le bouton en bas pour partir', etat = 'var(--cyan)', m = 0;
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
      phrase = !connecte() ? 'Connecte-toi avec Google (bouton en haut à droite)' : (probleme || 'Calcul du trajet…');
    }
  }
  document.documentElement.style.setProperty('--etat', etat);
  $('gros').textContent = gros;
  $('phrase').textContent = phrase;
  barre(m);
}
const pourcent = v => v === '' ? null : Math.max(0, Math.min(100, Math.round(Number(v))));
/** « Arrivée : 21 % » puis « Départ : 18:35 · 80 % », seulement ce qui est rempli. */
function texteCharge(e) {
  const depart = [e.hDep, e.socDep != null ? `${e.socDep} %` : ''].filter(Boolean).join(' · ');
  return [e.socArr != null ? `Arrivée : ${e.socArr} %` : '', depart && `Départ : ${depart}`].filter(Boolean).join('\n');
}
function afficher() {
  entete();
  const liste = $('liste');
  liste.textContent = '';
  liste.classList.toggle('actif', !!enCours());
  const suivante = enCours() ? prochaine() : null;
  for (const e of data.etapes) {
    const statut = e.etat === 'fait' ? 'Terminée' : e.etat === 'cours'
      ? (e.arrive ? 'En cours · arrivé à ' + hhmm(e.arrive) : e.eta ? 'En cours · arrivée vers ' + hhmm(Math.max(e.eta, Date.now())) : 'En cours')
      : 'À venir';
    const li = document.createElement('li');
    li.className = e === suivante ? e.etat + ' suivante' : e.etat;
    li.innerHTML = '<button class="etape"><span class="point"></span><span class="infos"><span class="nom"></span><span class="statut"></span><span class="charge"></span></span><span class="heure"></span></button>';
    li.querySelector('.nom').textContent = e.nom;
    li.querySelector('.statut').textContent = statut;
    li.querySelector('.heure').textContent = e.heure;
    const charge = texteCharge(e);
    li.querySelector('.charge').textContent = charge;
    li.querySelector('.charge').hidden = !charge;
    li.querySelector('button').onclick = () => ouvrir(e);
    liste.append(li);
  }
  $('vide').hidden = data.etapes.length > 0;
  boutonSuite();
}

/* ---------- Ouvrir dans Waze, ABRP ou Google Maps ---------- */
const lienWaze = e => e.lat != null
  ? `https://waze.com/ul?ll=${e.lat}%2C${e.lon}&navigate=yes`
  : `https://waze.com/ul?q=${encodeURIComponent(e.adresse)}&navigate=yes`;
function lienAbrp(e) {
  const arrivee = { address: e.adresse, ...(e.lat != null && { lat: e.lat, lon: e.lon }) };
  const points = position ? [{ address: 'Ma position', lat: position.lat, lon: position.lon }, arrivee] : [arrivee];
  return 'https://abetterrouteplanner.com/?destinations=' + encodeURIComponent(JSON.stringify(points));
}
const lienMaps = e => 'https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate&destination='
  + encodeURIComponent(e.lat != null ? `${e.lat},${e.lon}` : e.adresse);
function ouvrir(e) {
  choisie = e;
  $('o-titre').textContent = e.nom;
  $('d-ouvrir').showModal();
}
function choisirAppli(e) {
  choisie = e;
  $('n-titre').textContent = e.nom;
  $('waze').href = lienWaze(e);
  $('abrp').href = lienAbrp(e);
  $('maps').href = lienMaps(e);
  $('d-nav').showModal();
}
$('suite').onclick = () => {
  const n = prochaine(), c = enCours();
  if (n) return choisirAppli(n);
  if (!c || !confirm(`Terminer « ${c.nom} » et le trajet ?`)) return;
  c.etat = 'fait'; enregistrer(); afficher();
};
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
  document.querySelector('#liste li.cours')?.scrollIntoView({ block: 'nearest' });
  calculer();
}
for (const id of ['waze', 'abrp', 'maps']) $(id).addEventListener('click', () => {
  const e = choisie;
  setTimeout(() => { $('d-nav').close(); demarrer(e); }, 0); // le lien s'ouvre d'abord
});
$('o-supprimer').onclick = () => {
  if (!confirm(`Supprimer « ${choisie.nom} » ?`)) return;
  data.etapes = data.etapes.filter(x => x !== choisie);
  enregistrer(); $('d-ouvrir').close(); afficher();
};
/** Toutes les étapes redeviennent « À venir ». */
$('o-relancer').onclick = () => {
  if (!confirm('Tout remettre à zéro ? Plus aucune étape ne sera terminée.')) return;
  for (const x of data.etapes) Object.assign(x, { etat: 'avenir', clic: null, eta: null, arrive: null });
  probleme = '';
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
  $('e-soc-arr').value = e?.socArr ?? '';
  $('e-soc-dep').value = e?.socDep ?? '';
  $('e-h-dep').value = e?.hDep || '';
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
  Object.assign(e, { adresse, nom: $('e-nom').value.trim() || adresse.split(',')[0], heure: $('e-heure').value, socArr: pourcent($('e-soc-arr').value), socDep: pourcent($('e-soc-dep').value), hDep: $('e-h-dep').value });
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
$('compte').onclick = () => ouvrirCompte();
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

/* ---------- Effet au clic : une onde part du doigt ---------- */
document.addEventListener('touchstart', () => {}, { passive: true }); // active :active sur iPhone
document.addEventListener('pointerdown', ev => {
  const b = ev.target.closest('.etape, .petit, .gros-bouton, #suite, #plus, #compte');
  if (!b) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2;
  const onde = document.createElement('span');
  onde.className = 'onde';
  Object.assign(onde.style, { width: d + 'px', height: d + 'px', left: ev.clientX - r.left - d / 2 + 'px', top: ev.clientY - r.top - d / 2 + 'px' });
  b.append(onde);
  setTimeout(() => onde.remove(), 600);
});

/* ---------- Tirer vers le bas pour actualiser ---------- */
const SEUIL = 110;
let depart = null, tire = 0, actualisation = false;
function bulleTirer(d) {
  const b = $('tirer');
  b.style.opacity = d > 0 ? Math.min(1, d / SEUIL) : '';
  b.style.transform = d > 0 ? `translate(-50%, ${(Math.min(d, 160) - SEUIL) * .5}px)` : '';
  b.classList.toggle('pret', d >= SEUIL);
  $('tirer-texte').textContent = d >= SEUIL ? 'Relâche pour actualiser' : 'Tire pour actualiser';
}
document.addEventListener('touchstart', ev => {
  const libre = !actualisation && ev.touches.length === 1 && !document.querySelector('dialog[open]') && document.querySelector('main').scrollTop <= 0;
  depart = libre ? { x: ev.touches[0].clientX, y: ev.touches[0].clientY } : null;
  tire = 0;
}, { passive: true });
document.addEventListener('touchmove', ev => {
  if (!depart) return;
  const dx = ev.touches[0].clientX - depart.x, dy = ev.touches[0].clientY - depart.y;
  if (!tire && (dy <= 0 || Math.abs(dx) > dy)) { if (Math.abs(dx) > 10 || dy < -10) depart = null; return; }
  tire = Math.max(0, dy);
  if (ev.cancelable) ev.preventDefault();
  bulleTirer(tire);
}, { passive: false });
document.addEventListener('touchend', () => {
  if (!depart) return;
  const assez = tire >= SEUIL;
  depart = null; tire = 0;
  if (assez) actualiser(); else bulleTirer(0);
});
document.addEventListener('touchcancel', () => { depart = null; tire = 0; bulleTirer(0); });
/** Va chercher la dernière version, puis recharge (ce qui resynchronise et recalcule). */
async function actualiser() {
  actualisation = true;
  bulleTirer(SEUIL);
  $('tirer').classList.replace('pret', 'charge');
  $('tirer-texte').textContent = 'Actualisation…';
  try {
    const fichiers = Promise.all(['./', 'index.html', 'app.js', 'config.js'].map(f => fetch(f, { cache: 'reload' })));
    await Promise.race([fichiers, new Promise(ok => setTimeout(ok, 6000))]);
  } catch {}
  location.reload();
}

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
