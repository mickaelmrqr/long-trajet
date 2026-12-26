/** Long Trajet : moteur (Google Apps Script).
 *  Seul le compte Google qui a déployé le script est accepté.
 *  1. Exécuter une fois la fonction "installer" et autoriser.
 *  2. Déployer > Nouveau déploiement > Application Web
 *     (Exécuter en tant que : Moi ; Accès : Tout le monde).
 *     "Tout le monde" est nécessaire pour que l'appli puisse appeler le script :
 *     c'est le script qui refuse les autres comptes.
 *  Aucun mot de passe ni clé n'est écrit dans ce fichier.
 */
const CLIENT_ID = '708412087248-qsgrh91rb42b4igqtkueiv8sps08c377.apps.googleusercontent.com'; // identifiant public, le même que Watson
const DUREE_SESSION = 180 * 24 * 3600 * 1000;
const PROPS = PropertiesService.getScriptProperties();

function installer() {
  UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=test', { muteHttpExceptions: true });
  Logger.log('Prêt. Seul ce compte sera accepté : ' + proprietaire());
}

/** Pour fermer toutes les connexions (téléphone perdu, par exemple). */
function deconnecterTout() {
  PROPS.deleteProperty('SESSIONS');
}

function doGet() {
  return json({ ok: true, app: 'Long Trajet' });
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.action === 'connexion') return json(connexion(d.jeton));
    if (!sessionValide(d.session)) return json({ ok: false, erreur: 'session' });
    if (d.action === 'deconnexion') return json(deconnexion(d.session));
    if (d.action === 'trajet') return json(trajet(d));
    if (d.action === 'geocode') return json(geocode(d.adresse));
    if (d.action === 'lire') return json(lire());
    if (d.action === 'ecrire') return json(ecrire(d));
    return json({ ok: false, erreur: 'action' });
  } catch (err) {
    return json({ ok: false, erreur: String(err) });
  }
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------- Connexion : uniquement le propriétaire ---------- */
function proprietaire() {
  return String(Session.getEffectiveUser().getEmail()).toLowerCase();
}

/** Vérifie le jeton "Se connecter avec Google" et ouvre une session. */
function connexion(jeton) {
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(String(jeton)), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return { ok: false, erreur: 'jeton' };
  const t = JSON.parse(r.getContentText());
  const emis = t.iss === 'accounts.google.com' || t.iss === 'https://accounts.google.com';
  if (t.aud !== CLIENT_ID || !emis || String(t.email_verified) !== 'true' || Number(t.exp) * 1000 < Date.now()) return { ok: false, erreur: 'jeton' };
  const moi = proprietaire();
  if (!moi || String(t.email).toLowerCase() !== moi) return { ok: false, erreur: 'compte' };
  const session = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  const sessions = lireSessions();
  sessions.push({ h: empreinte(session), fin: Date.now() + DUREE_SESSION });
  PROPS.setProperty('SESSIONS', JSON.stringify(sessions.slice(-5)));
  return { ok: true, session: session };
}

function empreinte(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s)));
}

function lireSessions() {
  const s = PROPS.getProperty('SESSIONS');
  return (s ? JSON.parse(s) : []).filter(x => x.fin > Date.now());
}

function sessionValide(session) {
  if (!session) return false;
  const h = empreinte(session);
  return lireSessions().some(x => x.h === h);
}

function deconnexion(session) {
  const h = empreinte(session);
  PROPS.setProperty('SESSIONS', JSON.stringify(lireSessions().filter(x => x.h !== h)));
  return { ok: true };
}

/* ---------- Trajet ---------- */
/** Durée de route entre la position du téléphone et l'étape. */
function trajet(d) {
  const f = Maps.newDirectionFinder()
    .setOrigin(Number(d.lat), Number(d.lon))
    .setMode(Maps.DirectionFinder.Mode.DRIVING)
    .setDepart(new Date(Date.now() + 60000)); // pour demander le trafic
  if (d.destLat != null && d.destLon != null) f.setDestination(Number(d.destLat), Number(d.destLon));
  else f.setDestination(String(d.adresse));
  const r = f.getDirections();
  const leg = r.routes && r.routes[0] && r.routes[0].legs[0];
  if (!leg) return { ok: false, erreur: 'itineraire' };
  const t = leg.duration_in_traffic;
  return {
    ok: true,
    duree: (t || leg.duration).value,
    trafic: !!t,
    distance: leg.distance.value,
    lat: leg.end_location.lat,
    lon: leg.end_location.lng
  };
}

function geocode(adresse) {
  const r = Maps.newGeocoder().setRegion('fr').setLanguage('fr').geocode(String(adresse));
  const x = r.results && r.results[0];
  if (!x) return { ok: false, erreur: 'adresse' };
  return { ok: true, lat: x.geometry.location.lat, lon: x.geometry.location.lng, adresse: x.formatted_address };
}

/* ---------- Sauvegarde de la liste (la plus récente gagne) ---------- */
function lire() {
  const s = PROPS.getProperty('ETAPES');
  return { ok: true, donnees: s ? JSON.parse(s) : null };
}

function ecrire(d) {
  const ancien = lire().donnees;
  if (ancien && ancien.maj > d.maj) return { ok: true, donnees: ancien };
  const s = JSON.stringify({ maj: d.maj, etapes: (d.etapes || []).slice(0, 30) });
  if (s.length > 8500) return { ok: false, erreur: 'liste trop longue' };
  PROPS.setProperty('ETAPES', s);
  return { ok: true };
}
