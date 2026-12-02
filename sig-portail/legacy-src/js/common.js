/* ============================================================
   COMMON — configuration & session partagées (widgets SIG Projets + SIG Portail)
   Fichier identique dans les 2 widgets : exécuté UNE seule fois par page.
   => si tu le modifies, modifie-le dans les deux widgets.

   RÈGLE : aucune URL, aucun identifiant d'item, aucun nom de compte n'est écrit
   dans le code. Tout vient des réglages du widget (éditeur Experience Builder)
   via sigConfigure(). Une valeur absente => erreur explicite (sigRequire).
============================================================ */
const ARCGIS_CONFIG = {};

// Réglages de « confort » (pas des URLs) : valeur de repli si le champ est vide dans l'éditeur.
const SIG_TUNING_FALLBACK = {
  inactiveMonths: 6,
  groupsPageSize: 100,
  itemsPageSize: 100,
  itemsScanConcurrency: 6,
  connexionsDays: 90,
  connexionsLogLevel: "INFO",
  connexionsLogMaxPages: 20,
  itemsSearchQuery: "*",
  itemsScanTypes: "Web Map,Web Scene,Dashboard,Web Experience,Web Mapping Application,StoryMap,Form,Hub Site Application,Hub Page"
};

let sessionArcgis = null;
const ITEMS_PER_PAGE = 15;

/* ---------- Lecture de la configuration ---------- */
// Valeur obligatoire : lève une erreur lisible si le champ n'a pas été renseigné dans l'éditeur.
function sigRequire(key) {
  const v = ARCGIS_CONFIG[key];
  if (v === undefined || v === null || String(v).trim() === "") {
    throw new Error(`Réglage « ${key} » non renseigné : ouvrez les réglages du widget dans l'éditeur Experience Builder.`);
  }
  return String(v).trim();
}
// Valeur facultative (chaîne vide si absente)
function sigOpt(key) {
  const v = ARCGIS_CONFIG[key];
  return (v === undefined || v === null) ? "" : String(v).trim();
}
// Valeur numérique facultative avec repli
function sigNum(key) {
  const n = parseInt(sigOpt(key), 10);
  if (Number.isFinite(n) && n > 0) return n;
  return SIG_TUNING_FALLBACK[key];
}
// Valeur texte facultative avec repli (réglages de confort uniquement)
function sigStr(key) {
  return sigOpt(key) || String(SIG_TUNING_FALLBACK[key] ?? "");
}

/* ---------- URLs dérivées du portail (jamais saisies à la main) ---------- */
// ARCGIS_CONFIG.portalUrl = https://hote/portal/sharing/rest (calculé par le widget à partir du réglage « URL du portail »)
function sigPortalRest() { return sigRequire("portalUrl").replace(/\/+$/, ""); }
function sigPortalBase() { return sigPortalRest().replace(/\/sharing\/rest$/, ""); }
function sigItemUrl(itemId) { return `${sigPortalRest()}/content/items/${itemId}`; }
function sigItemDataUrl(itemId) {
  const tok = (sessionArcgis && sessionArcgis.token) ? `?token=${sessionArcgis.token}` : "";
  return `${sigItemUrl(itemId)}/data${tok}`;
}
// URL de la couche (index 0) d'un item service hébergé, lue directement sur le portail
async function sigLayerUrlFromItem(itemId, layerIndex = 0) {
  const info = await arcgisRest.request(sigItemUrl(itemId), { authentication: sessionArcgis });
  if (!info || !info.url) throw new Error(`L'item ${itemId} n'a pas d'URL de service.`);
  return `${info.url.replace(/\/+$/, "")}/${layerIndex}`;
}

/* ---------- Avatars (item portail par prénom, saisis dans l'éditeur) ---------- */
// Réglage « avatarItems » : une paire prenom=itemId par ligne ou séparée par des virgules (ex. : prenom1=abc123…, prenom2=def456…)
function sigAvatarIds() {
  const out = {};
  sigOpt("avatarItems").split(/[\n,;]+/).forEach(pair => {
    const [k, v] = pair.split("=").map(s => (s || "").trim());
    if (k && v) out[k.toLowerCase()] = v;
  });
  return out;
}
// Renvoie l'URL de l'image de l'agent, ou null s'il n'a pas d'avatar configuré
function sigAvatarUrl(nom) {
  const id = sigAvatarIds()[(nom || "").trim().toLowerCase()];
  return id ? sigItemDataUrl(id) : null;
}

/* ============================================================
   FONCTION UTILITAIRE : RENDRE LA PAGINATION
============================================================ */
function renderPagination(containerId, currentPage, totalItems, onPageChange) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = "";
  const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE) || 1;

  if (totalItems === 0) {
    container.style.display = "none";
    return;
  }
  
  container.style.display = "flex";

  const btnPrev = document.createElement("button");
  btnPrev.className = "pagination-btn";
  btnPrev.textContent = "Précédent";
  btnPrev.disabled = currentPage === 1;
  btnPrev.onclick = () => onPageChange(currentPage - 1);

  const info = document.createElement("span");
  info.className = "pagination-info";
  info.textContent = `Page ${currentPage} sur ${totalPages}`;

  const btnNext = document.createElement("button");
  btnNext.className = "pagination-btn";
  btnNext.textContent = "Suivant";
  btnNext.disabled = currentPage === totalPages;
  btnNext.onclick = () => onPageChange(currentPage + 1);

  container.appendChild(btnPrev);
  container.appendChild(info);
  container.appendChild(btnNext);
}

/* ============================================================
   AUTHENTIFICATION & GESTION UI
   La session est fournie par le widget (SessionManager d'ExB) :
   plus d'OAuth, plus de localStorage.
============================================================ */
// root = élément racine du widget qui appelle (évite de toucher à l'autre widget)
function setAuthUI(root, connected, label) {
  const authLabel = root.querySelector("#authLabel");
  const statusDot = root.querySelector("#statusDot");
  if (authLabel) authLabel.textContent = label;
  if (statusDot) {
    statusDot.style.background = connected ? "var(--dot-connect)" : "var(--text-faint)";
    statusDot.style.boxShadow = connected ? "0 0 0 3px var(--accent-glow)" : "none";
  }
}

// Applique la configuration saisie dans le panneau de réglages du widget
function sigConfigure(cfg) {
  // Chaque widget ne transmet que SES réglages : une valeur vidée dans l'éditeur est donc bien retirée.
  Object.keys(cfg || {}).forEach(k => {
    const v = cfg[k];
    if (v === undefined || v === null || String(v).trim() === "") delete ARCGIS_CONFIG[k];
    else ARCGIS_CONFIG[k] = String(v).trim();
  });
}

// opts.root    : racine DOM du widget
// opts.loaders : noms des fonctions (globales) à lancer une fois connecté, propres à chaque widget
function sigSetSession(sessionLike, opts) {
  opts = opts || {};
  sessionArcgis = sessionLike;
  const root = opts.root || document;
  const app = root.querySelector(".app");
  if (app) app.style.display = "grid";
  setAuthUI(root, true, `Connecté — ${sessionArcgis.username}`);
  (opts.loaders || []).forEach(nomFonction => {
    if (typeof window[nomFonction] === "function") {
      try {
        window[nomFonction]();
      } catch (e) {
        console.error(`Erreur d'exécution dans ${nomFonction} :`, e);
      }
    }
  });
}
