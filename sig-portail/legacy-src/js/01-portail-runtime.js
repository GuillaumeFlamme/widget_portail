/* ============================================================
   RUNTIME — SIG Portail
============================================================ */
function sigPortailRoot() {
  return document.getElementById("sig-portail-root") || document.body;
}

// Chargement des modules de l'API JS ArcGIS via jimu-arcgis (fourni par le widget)
function sigLoadModules(modules) {
  return window.__sigLoadModules(modules);
}

/* ---------- Constantes techniques (aucune information sur ton SIG) ---------- */
const SIG_PORTAIL_TECH = {
  pageSize: 100,
  scanConcurrency: 6,
  scanTypes: "Web Map,Web Scene,Dashboard,Web Experience,Web Mapping Application,StoryMap,Form,Hub Site Application,Hub Page"
};

/* ---------- Réglage obligatoire, avec le libellé exact affiché dans l'éditeur ---------- */
function sigReq(key) {
  const v = sigOpt(key);
  if (!v) {
    const libelle = (window.__sigPortailLabels || {})[key] || key;
    throw new Error(`Réglage à renseigner dans l'éditeur Experience Builder : « ${libelle} ».`);
  }
  return v;
}

/* ---------- Adresse de la table / couche saisie dans les réglages ---------- */
// Accepte : l'URL de la couche (…/FeatureServer/0), l'URL du service (…/FeatureServer → couche 0),
// l'URL de la page de l'item (…/item.html?id=xxxx) ou simplement l'identifiant de l'item (32 caractères).
async function sigResolveLayerUrl(saisie) {
  let v = String(saisie || "").trim();
  const mId = v.match(/^[0-9a-f]{32}$/i) || v.match(/[?&]id=([0-9a-f]{32})/i);
  if (mId) return sigLayerUrlFromItem(mId[1] || mId[0], 0);
  v = v.split("#")[0].split("?")[0].replace(/\/+$/, "");
  if (/\/(FeatureServer|MapServer)$/i.test(v)) v += "/0";
  if (!/\/(FeatureServer|MapServer)\/\d+$/i.test(v)) {
    throw new Error("Adresse de la table non reconnue : elle doit se terminer par …/FeatureServer/0 (ou être l'identifiant de l'item).");
  }
  return v;
}

/* ---------- Message sous un tableau de bord : d'où viennent les données (et pourquoi c'est vide) ---------- */
function sigAfficherSource(elementId, source, journal, vide) {
  const el = document.getElementById(elementId);
  if (!el) return;
  if (vide) {
    el.style.color = "#b45309";
    el.textContent = `Aucune donnée renvoyée par le portail. Essais effectués — ${sigJournalTexte(journal)}. Vérifiez que le compte connecté est administrateur de l'organisation.`;
  } else {
    el.style.color = "";
    el.textContent = `Source : ${source}.`;
  }
}
