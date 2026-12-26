/** Long Trajet : moteur (Google Apps Script).
 *  1. Exécuter une fois la fonction "installer" : elle affiche la clé d'accès.
 *  2. Déployer > Nouveau déploiement > Application Web
 *     (Exécuter en tant que : Moi ; Accès : Tout le monde).
 *  Aucune clé n'est écrite dans ce fichier.
 */
const PROPS = PropertiesService.getScriptProperties();

function installer() {
  let cle = PROPS.getProperty('CLE');
  if (!cle) {
    cle = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
    PROPS.setProperty('CLE', cle);
  }
  Maps.newGeocoder().geocode('Paris'); // déclenche l'autorisation Google
  Logger.log('Ta clé d\'accès Long Trajet : ' + cle);
}

function doGet() {
  return json({ ok: true, app: 'Long Trajet' });
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    const cle = PROPS.getProperty('CLE');
    if (!cle || d.cle !== cle) return json({ ok: false, erreur: 'cle' });
    if (d.action === 'ping') return json({ ok: true });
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

/** Sauvegarde de la liste (la plus récente gagne). */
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
