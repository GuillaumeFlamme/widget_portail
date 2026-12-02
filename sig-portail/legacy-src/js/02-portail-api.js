/* ============================================================
   PORTAIL — CONNEXION DIRECTE AU SERVEUR
   Utilisateurs, groupes et items sont lus en direct sur l'API REST du portail,
   avec la session d'Experience Builder.
   Les connexions sont lues dans la table (couche) indiquée dans les réglages.
   Aucune URL ni aucun identifiant n'est écrit ici : tout vient des réglages.
============================================================ */

/* ---------- Appels génériques ---------- */
function sigPortalGet(path, params) {
  return arcgisRest.request(`${sigPortalRest()}/${path}`, {
    authentication: sessionArcgis,
    httpMethod: "GET",
    params: Object.assign({}, params || {})
  });
}

// Parcourt toutes les pages d'un endpoint paginé (start / nextStart)
async function sigPortalPaged(path, params, listKey, pageSize) {
  let all = [];
  let start = 1;
  let garde = 0;
  while (start !== -1 && garde++ < 1000) {
    const r = await sigPortalGet(path, Object.assign({}, params || {}, { start, num: pageSize || SIG_PORTAIL_TECH.pageSize }));
    all = all.concat(r[listKey] || []);
    start = (r.nextStart && r.nextStart !== -1) ? r.nextStart : -1;
  }
  return all;
}

// Exécute asyncFn sur chaque élément avec au plus `limite` appels simultanés
async function sigMapLimit(items, limite, asyncFn) {
  const resultats = new Array(items.length);
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const i = index++;
      resultats[i] = await asyncFn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, items.length) }, () => worker()));
  return resultats;
}

// Informations du portail (identifiant de l'organisation…), lues une seule fois
function sigPortalSelf() {
  window.__sigSelfCache = window.__sigSelfCache || {};
  const cle = sigPortalRest();
  if (!window.__sigSelfCache[cle]) {
    window.__sigSelfCache[cle] = sigPortalGet("portals/self", {}).catch(e => {
      delete window.__sigSelfCache[cle];
      throw e;
    });
  }
  return window.__sigSelfCache[cle];
}

/**
 * Essaie plusieurs méthodes dans l'ordre et garde la première qui renvoie quelque chose.
 * Renvoie { data, source, journal } : `journal` garde la trace de chaque essai
 * (affiché sous le tableau de bord pour comprendre un résultat vide).
 */
async function sigEssayer(methodes) {
  const journal = [];
  for (const m of methodes) {
    try {
      const data = await m.run();
      journal.push({ label: m.label, n: data.length });
      if (data.length > 0) return { data, source: m.label, journal };
    } catch (e) {
      journal.push({ label: m.label, n: 0, erreur: (e && e.message) || String(e) });
    }
  }
  return { data: [], source: "", journal };
}

function sigJournalTexte(journal) {
  return (journal || []).map(j => j.erreur ? `${j.label} : erreur (${j.erreur})` : `${j.label} : ${j.n} résultat(s)`).join(" · ");
}

/* ---------- Utilisateurs ---------- */
function sigFetchUsers() {
  return sigPortalPaged("portals/self/users", {}, "users", SIG_PORTAIL_TECH.pageSize);
}

/* ---------- Groupes ---------- */
// Secours : la recherche du portail (index) ne renvoie rien => on lit les groupes de chaque membre
async function sigGroupsDepuisMembres() {
  const users = await sigFetchUsers();
  const parId = new Map();
  await sigMapLimit(users, SIG_PORTAIL_TECH.scanConcurrency, async (u) => {
    try {
      const info = await sigPortalGet(`community/users/${encodeURIComponent(u.username)}`, {});
      (info.groups || []).forEach(g => { if (!parId.has(g.id)) parId.set(g.id, g); });
    } catch (e) { /* membre illisible : on passe au suivant */ }
  });
  return Array.from(parId.values()).sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
}

// Renvoie { data: groupes, source, journal }
async function sigFetchGroupsDetail() {
  const self = await sigPortalSelf().catch(() => null);
  const orgId = self && self.id;
  const methodes = [];
  if (orgId) {
    methodes.push({
      label: "recherche des groupes de l'organisation",
      run: () => sigPortalPaged("community/groups", { q: `orgid:${orgId}`, sortField: "title", sortOrder: "asc" }, "results")
    });
  }
  methodes.push({
    label: "recherche générale des groupes",
    run: () => sigPortalPaged("community/groups", { q: "*", sortField: "title", sortOrder: "asc" }, "results")
  });
  methodes.push({ label: "groupes lus via les membres", run: sigGroupsDepuisMembres });
  return sigEssayer(methodes);
}
async function sigFetchGroups() {
  return (await sigFetchGroupsDetail()).data;
}
async function sigFetchGroupMembers(groupId) {
  const r = await sigPortalGet(`community/groups/${groupId}/users`, {});
  return { admins: r.admins || [], users: r.users || [] };
}

/* ---------- Items + dépendances (calculés en direct, sans table) ---------- */
const SIG_ID_RE = /\b[0-9a-f]{32}\b/gi;
const SIG_SERVICE_URL_RE = /https?:\/\/[^\s"'\\<>]+?\/(?:FeatureServer|MapServer|ImageServer|VectorTileServer|SceneServer|GPServer|GeocodeServer|NAServer)(?:\/\d+)?/gi;

function sigNormUrl(u) {
  return String(u || "").toLowerCase().replace(/\/+$/, "").replace(/\/\d+$/, "");
}

// Liste le contenu d'un dossier d'un membre (toutes les pages) ; renvoie { items, folders }
async function sigContenuMembre(path) {
  let items = [];
  let folders = [];
  let start = 1;
  let garde = 0;
  while (start !== -1 && garde++ < 500) {
    const r = await sigPortalGet(path, { start, num: SIG_PORTAIL_TECH.pageSize });
    items = items.concat(r.items || []);
    if (start === 1) folders = r.folders || [];
    start = (r.nextStart && r.nextStart !== -1) ? r.nextStart : -1;
  }
  return { items, folders };
}

// Secours : la recherche du portail (index) ne renvoie rien => on lit le contenu de chaque membre (dossiers compris)
async function sigItemsDepuisMembres() {
  const users = await sigFetchUsers();
  const parId = new Map();
  const ajouter = (liste) => liste.forEach(it => { if (!parId.has(it.id)) parId.set(it.id, it); });
  await sigMapLimit(users, SIG_PORTAIL_TECH.scanConcurrency, async (u) => {
    try {
      const nom = encodeURIComponent(u.username);
      const racine = await sigContenuMembre(`content/users/${nom}`);
      ajouter(racine.items);
      for (const f of racine.folders) {
        try { ajouter((await sigContenuMembre(`content/users/${nom}/${f.id}`)).items); } catch (e) { /* dossier illisible */ }
      }
    } catch (e) { /* membre illisible : on passe au suivant */ }
  });
  return Array.from(parId.values());
}

// Renvoie { data: items, source, journal }
async function sigFetchAllItemsDetail() {
  const self = await sigPortalSelf().catch(() => null);
  const orgId = self && self.id;
  const methodes = [];
  if (orgId) {
    methodes.push({
      label: "recherche des items de l'organisation",
      run: () => sigPortalPaged("search", { q: `orgid:${orgId}`, sortField: "title", sortOrder: "asc" }, "results")
    });
  }
  methodes.push({
    label: "recherche générale des items",
    run: () => sigPortalPaged("search", { q: "*", sortField: "title", sortOrder: "asc" }, "results")
  });
  methodes.push({ label: "contenu lu via les membres", run: sigItemsDepuisMembres });
  return sigEssayer(methodes);
}

// Lit le contenu JSON d'un item et en extrait les identifiants d'items et URLs de services référencés
async function sigScanItemReferences(item) {
  const data = await arcgisRest.request(`${sigItemUrl(item.id)}/data`, {
    authentication: sessionArcgis,
    httpMethod: "GET"
  });
  const txt = typeof data === "string" ? data : JSON.stringify(data || {});
  const ids = new Set((txt.match(SIG_ID_RE) || []).map(s => s.toLowerCase()));
  const urls = new Set((txt.match(SIG_SERVICE_URL_RE) || []).map(sigNormUrl));
  return { ids, urls };
}

/**
 * Construit le graphe de dépendances de tous les items du portail.
 *  - « Dépend de »    : items dont l'id (ou l'URL de service) apparaît dans le contenu de l'item ;
 *  - « Est utilisé par » : l'inverse, calculé à partir du graphe.
 * opts.onProgress({ phase, done, total }) permet d'afficher l'avancement.
 * Résultat mis en cache pour la page (le bouton Rafraîchir force le recalcul).
 */
async function sigCollecterDependances(opts) {
  opts = opts || {};
  const cle = sigPortalRest();
  window.__sigItemsCache = window.__sigItemsCache || {};
  if (!opts.force && window.__sigItemsCache[cle]) return window.__sigItemsCache[cle];
  const progress = opts.onProgress || (() => {});

  progress({ phase: "Liste des items du portail", done: 0, total: 0 });
  const liste = await sigFetchAllItemsDetail();
  const tous = liste.data;

  const parId = new Map();
  const parUrl = new Map();
  tous.forEach(it => {
    parId.set(String(it.id).toLowerCase(), it);
    if (it.url) {
      const k = sigNormUrl(it.url);
      if (!parUrl.has(k)) parUrl.set(k, it);
    }
  });

  const typesScannes = new Set(SIG_PORTAIL_TECH.scanTypes.split(",").map(s => s.trim().toLowerCase()).filter(Boolean));
  const aScanner = tous.filter(it => typesScannes.has(String(it.type || "").toLowerCase()));

  const dependsOn = new Map();   // id -> Map(idCible -> item)
  tous.forEach(it => dependsOn.set(it.id, new Map()));
  let faits = 0;
  let echecs = 0;

  await sigMapLimit(aScanner, SIG_PORTAIL_TECH.scanConcurrency, async (it) => {
    try {
      const refs = await sigScanItemReferences(it);
      const cibles = dependsOn.get(it.id);
      refs.ids.forEach(id => {
        const cible = parId.get(id);
        if (cible && cible.id !== it.id) cibles.set(cible.id, cible);
      });
      refs.urls.forEach(u => {
        const cible = parUrl.get(u);
        if (cible && cible.id !== it.id) cibles.set(cible.id, cible);
      });
    } catch (e) {
      echecs++;
    }
    faits++;
    progress({ phase: "Analyse du contenu des items", done: faits, total: aScanner.length });
  });

  const dependentOn = new Map();
  tous.forEach(it => dependentOn.set(it.id, new Map()));
  dependsOn.forEach((cibles, idSource) => {
    const source = parId.get(String(idSource).toLowerCase());
    cibles.forEach((cible, idCible) => {
      if (source) dependentOn.get(idCible).set(source.id, source);
    });
  });

  const brief = (it) => ({ id: it.id, title: it.title || "Item sans nom", type: it.type || "Autre" });
  const items = tous.map(it => ({
    id: it.id,
    title: it.title || "Item sans nom",
    type: it.type || "Autre",
    owner: it.owner || "",
    dependsOn: Array.from(dependsOn.get(it.id).values()).map(brief),
    dependentOn: Array.from(dependentOn.get(it.id).values()).map(brief)
  })).sort((a, b) => a.title.localeCompare(b.title));

  const resultat = {
    items,
    scannes: aScanner.length,
    echecs,
    total: tous.length,
    date: new Date(),
    source: liste.source,
    journal: liste.journal,
    diagnostic: sigJournalTexte(liste.journal)
  };
  window.__sigItemsCache[cle] = resultat;
  return resultat;
}

/* ---------- Connexions : lues dans la table indiquée dans les réglages ---------- */
const SIG_TYPES_NOMBRE = ["esriFieldTypeInteger", "esriFieldTypeSmallInteger", "esriFieldTypeBigInteger", "esriFieldTypeDouble", "esriFieldTypeSingle"];

function sigNomsChamps(fields) {
  return fields.map(f => f.name).join(", ");
}

// Choisit le champ « date » ou « nombre » : celui saisi dans les réglages, sinon détecté d'après les types de la table
function sigChoisirChamp(fields, saisi, genre) {
  if (saisi) {
    const s = saisi.toLowerCase();
    const f = fields.find(x => String(x.name).toLowerCase() === s || String(x.alias || "").toLowerCase() === s);
    if (!f) throw new Error(`Champ « ${saisi} » introuvable dans la table. Champs disponibles : ${sigNomsChamps(fields)}.`);
    return f;
  }
  if (genre === "date") {
    const vraiesDates = fields.filter(f => f.type === "esriFieldTypeDate");
    if (vraiesDates.length) return vraiesDates[0];
    const textes = fields.filter(f => f.type === "esriFieldTypeString");
    const f = textes.find(x => /date|jour|day/i.test(x.name + " " + (x.alias || ""))) || textes[0];
    if (f) return f;
    throw new Error(`Aucun champ date trouvé dans la table. Champs disponibles : ${sigNomsChamps(fields)}. Indiquez-le dans les réglages.`);
  }
  const nombres = fields.filter(f => SIG_TYPES_NOMBRE.includes(f.type));
  const f = nombres.find(x => /nb|nombre|count|connex/i.test(x.name + " " + (x.alias || ""))) || nombres[0];
  if (f) return f;
  throw new Error(`Aucun champ numérique trouvé dans la table. Champs disponibles : ${sigNomsChamps(fields)}. Indiquez-le dans les réglages.`);
}

// Date d'une ligne : « 2026-08-05 », « 05/08/2026 » ou horodatage (champ date) => clé « AAAA-MM-JJ »
function sigCleJour(valeur) {
  if (valeur === null || valeur === undefined || valeur === "") return null;
  const p = n => String(n).padStart(2, "0");
  if (typeof valeur === "number") {
    const d = new Date(valeur);
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  const s = String(valeur).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${p(m[2])}-${p(m[3])}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${p(m[2])}-${p(m[1])}`;
  const t = Date.parse(s);
  if (Number.isFinite(t)) {
    const d = new Date(t);
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  return null;
}

// Lit toutes les lignes de la table (par pages)
async function sigLireTable(layerUrl, champs) {
  let lignes = [];
  let offset = 0;
  for (let garde = 0; garde < 500; garde++) {
    const r = await arcgisRest.request(`${layerUrl}/query`, {
      authentication: sessionArcgis,
      httpMethod: "POST",
      params: { where: "1=1", outFields: champs.join(","), returnGeometry: false, resultOffset: offset, resultRecordCount: 1000 }
    });
    const feats = r.features || [];
    lignes = lignes.concat(feats.map(f => f.attributes || {}));
    if (!r.exceededTransferLimit || feats.length === 0) break;
    offset += feats.length;
  }
  return lignes;
}

/**
 * Renvoie { mode, note, serie } :
 *   serie = [{ dateLabel, count }] triée par date (somme des lignes d'une même date).
 */
async function sigCollecterConnexions() {
  const layerUrl = await sigResolveLayerUrl(sigReq("connexionsLayerUrl"));
  const meta = await arcgisRest.request(layerUrl, { authentication: sessionArcgis, httpMethod: "GET" });
  const fields = meta.fields || [];
  const champDate = sigChoisirChamp(fields, sigOpt("connexionsDateField"), "date");
  const champNb = sigChoisirChamp(fields, sigOpt("connexionsCountField"), "nombre");

  const lignes = await sigLireTable(layerUrl, [champDate.name, champNb.name]);
  const parJour = new Map();
  let ignorees = 0;
  lignes.forEach(l => {
    const cle = sigCleJour(l[champDate.name]);
    const n = Number(l[champNb.name]);
    if (!cle || !Number.isFinite(n)) { ignorees++; return; }
    parJour.set(cle, (parJour.get(cle) || 0) + n);
  });

  const cles = Array.from(parJour.keys()).sort();
  const serie = cles.map(k => {
    const [y, m, d] = k.split("-").map(Number);
    return {
      dateLabel: new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }),
      count: parJour.get(k)
    };
  });

  const fmt = k => { const [y, m, d] = k.split("-"); return `${d}/${m}/${y}`; };
  let note = `Source : table « ${meta.name || "connexions"} » — ${lignes.length} ligne(s)`;
  if (cles.length) note += `, du ${fmt(cles[0])} au ${fmt(cles[cles.length - 1])}`;
  note += ` (champ date : ${champDate.name}, champ nombre : ${champNb.name}).`;
  if (ignorees > 0) note += ` ${ignorees} ligne(s) ignorée(s) (date ou nombre illisible).`;
  if (lignes.length === 0) note += " La table est vide.";
  return { mode: "table", note, serie };
}
