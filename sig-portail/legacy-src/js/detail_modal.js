/* ============================================================
   FICHES DÉTAIL (modales) — Utilisateur · Groupe · Item
   Un clic sur un élément portant data-sig-user / data-sig-group / data-sig-item ouvre une fiche
   qui regroupe tout ce que l'API REST du portail sait de cet élément.
   Dans une fiche, tout élément cliquable (membre, groupe, item, dépendance…) ouvre la fiche suivante ;
   « Retour » revient à la précédente.
   Aucune donnée propre à ton SIG n'est écrite ici : tout est lu sur le portail.
============================================================ */

const SIG_DETAIL = { stack: [], token: 0 };

/* ---------- Utilitaires d'affichage ---------- */
function sigEsc(s) {
  return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
// Texte brut d'un champ HTML du portail (description…), sans exécuter quoi que ce soit
function sigTexteBrut(s) {
  if (!s) return "";
  try { return (new DOMParser().parseFromString(String(s), "text/html").body.textContent || "").trim(); }
  catch (e) { return String(s).replace(/<[^>]*>/g, " ").trim(); }
}
function sigFmtDate(ms) {
  if (typeof ms !== "number" || !(ms > 0)) return "";
  return new Date(ms).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
}
function sigFmtTaille(o) {
  if (typeof o !== "number" || o < 0) return "";
  const u = ["o", "Ko", "Mo", "Go", "To"];
  let i = 0;
  while (o >= 1024 && i < u.length - 1) { o /= 1024; i++; }
  return `${o.toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}
function sigOuiNon(v) { return v === true ? "Oui" : (v === false ? "Non" : ""); }

const sigH = {
  vide: v => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0),
  // lignes [libellé, valeur] ; valeur = texte (échappé) ou { html } ; lignes vides ignorées
  kv(rows) {
    const out = rows.filter(r => !sigH.vide(r[1]) && !(r[1] && r[1].html === "")).map(r => {
      const v = (r[1] && r[1].html !== undefined) ? r[1].html : sigEsc(r[1]);
      return `<div class="sig-k">${sigEsc(r[0])}</div><div class="sig-v">${v}</div>`;
    });
    return out.length ? `<div class="sig-kv">${out.join("")}</div>` : `<div class="sig-empty">Aucune information.</div>`;
  },
  sec(titre, html, n) {
    const c = (n === undefined) ? "" : ` <span class="sig-count">${n}</span>`;
    return `<section class="sig-sec"><h4>${sigEsc(titre)}${c}</h4>${html}</section>`;
  },
  chips(arr) {
    return (arr && arr.length) ? `<div class="sig-chips">${arr.map(t => `<span class="sig-chip">${sigEsc(t)}</span>`).join("")}</div>` : "";
  },
  lien(kind, id, label) {
    return `<button type="button" class="sig-link" data-sig-${kind}="${sigEsc(id)}">${sigEsc(label || id)}</button>`;
  },
  ligneItem(it, extra) {
    const sous = [it.owner, sigFmtDate(it.modified)].filter(Boolean).join(" · ");
    return `<button type="button" class="sig-row" data-sig-item="${sigEsc(it.id)}"><span class="dep-badge">${sigEsc(it.type || "Autre")}</span><span class="sig-row-t">${sigEsc(it.title || "Item sans nom")}</span><span class="sig-row-s">${sigEsc(extra || sous)}</span></button>`;
  },
  liste(lignes, max) {
    if (!lignes.length) return `<div class="sig-empty">Aucun.</div>`;
    const m = max || lignes.length;
    return `<div class="sig-list">${lignes.slice(0, m).join("")}</div>` + (lignes.length > m ? `<div class="sig-empty">… et ${lignes.length - m} autre(s) non listé(s).</div>` : "");
  },
  // Toutes les propriétés brutes renvoyées par l'API (rien n'est caché)
  brut(obj, titre) {
    const cles = Object.keys(obj || {}).sort();
    const rows = cles.map(k => {
      let v = obj[k];
      let aff = (v !== null && typeof v === "object") ? JSON.stringify(v) : String(v);
      if (aff.length > 600) aff = aff.slice(0, 600) + "…";
      const d = (typeof v === "number" && v > 946684800000 && v < 4102444800000 && /(created|modified|login|date|time)/i.test(k)) ? ` <span class="sig-faint">(${sigEsc(sigFmtDate(v))})</span>` : "";
      return `<div class="sig-k mono">${sigEsc(k)}</div><div class="sig-v mono">${sigEsc(aff)}${d}</div>`;
    }).join("");
    return `<details class="sig-raw"><summary>${sigEsc(titre || "Toutes les propriétés brutes")} (${cles.length})</summary><div class="sig-kv">${rows}</div></details>`;
  }
};

/* ---------- Liens vers le portail et vignettes ---------- */
function sigLienPortail(kind, id) {
  const base = sigPortalBase();
  const url = kind === "item" ? `${base}/home/item.html?id=${encodeURIComponent(id)}`
    : kind === "group" ? `${base}/home/group.html?id=${encodeURIComponent(id)}`
      : `${base}/home/user.html?user=${encodeURIComponent(id)}`;
  return `<a class="sig-open" href="${sigEsc(url)}" target="_blank" rel="noopener">Ouvrir dans le portail ↗</a>`;
}
function sigVignette(kind, id, fichier) {
  if (!fichier) return "";
  const chemin = kind === "item" ? `content/items/${id}/info/${fichier}`
    : kind === "group" ? `community/groups/${id}/info/${fichier}`
      : `community/users/${encodeURIComponent(id)}/info/${fichier}`;
  const tok = (sessionArcgis && sessionArcgis.token) ? `?token=${encodeURIComponent(sessionArcgis.token)}` : "";
  return `<img class="sig-thumb" alt="" src="${sigEsc(`${sigPortalRest()}/${chemin}${tok}`)}" onerror="this.style.display='none'">`;
}

/* ---------- Rôles du portail (identifiant -> nom), lus une fois ---------- */
function sigRoles() {
  window.__sigRolesCache = window.__sigRolesCache || {};
  const cle = sigPortalRest();
  if (!window.__sigRolesCache[cle]) {
    window.__sigRolesCache[cle] = sigPortalGet("portals/self/roles", { num: 100 })
      .then(r => { const m = {}; (r.roles || []).forEach(x => { m[x.id] = x.name; }); return m; })
      .catch(() => ({}));
  }
  return window.__sigRolesCache[cle];
}

/* ============================================================
   FICHE UTILISATEUR
============================================================ */
const SIG_ROLES_STD = { org_admin: "Administrateur", org_publisher: "Éditeur", org_user: "Utilisateur" };

// Contenu d'un membre : recherche (avec décompte par type) ; secours = lecture directe de ses dossiers
async function sigContenuUtilisateur(username) {
  try {
    const r = await sigPortalGet("search", {
      q: `owner:"${username}"`, num: 100, sortField: "modified", sortOrder: "desc", countFields: "type,access", countSize: 50
    });
    if ((r.total || 0) > 0) {
      const agg = (r.aggregations && r.aggregations.counts) || [];
      const f = n => { const a = agg.find(x => x.fieldName === n); return a ? a.fieldValues.map(v => [v.value, v.count]) : null; };
      let types = f("type");
      let partiel = false;
      if (!types) {
        const m = {};
        (r.results || []).forEach(i => { m[i.type] = (m[i.type] || 0) + 1; });
        types = Object.entries(m).sort((a, b) => b[1] - a[1]);
        partiel = (r.total > (r.results || []).length);
      }
      return { total: r.total, items: r.results || [], types, partiel, acces: f("access"), dossiers: null, via: "recherche" };
    }
  } catch (e) { /* on tente la lecture directe */ }
  const nom = encodeURIComponent(username);
  const racine = await sigPortalGet(`content/users/${nom}`, { num: 100 });
  let items = (racine.items || []).slice();
  let total = racine.total || items.length;
  const dossiers = [];
  await sigMapLimit((racine.folders || []).slice(0, 40), 5, async (f) => {
    try {
      const d = await sigPortalGet(`content/users/${nom}/${f.id}`, { num: 100 });
      dossiers.push({ titre: f.title, n: d.total || (d.items || []).length });
      total += d.total || (d.items || []).length;
      items = items.concat(d.items || []);
    } catch (e) { /* dossier illisible */ }
  });
  const m = {};
  items.forEach(i => { m[i.type] = (m[i.type] || 0) + 1; });
  return { total, items, types: Object.entries(m).sort((a, b) => b[1] - a[1]), partiel: total > items.length, acces: null, dossiers, via: "contenu du membre" };
}

async function sigFicheUtilisateur(username) {
  const [info, contenu, roles] = await Promise.all([
    sigPortalGet(`community/users/${encodeURIComponent(username)}`, {}),
    sigContenuUtilisateur(username).catch(e => ({ erreur: e.message || String(e) })),
    sigRoles()
  ]);
  const nomRole = roles[info.roleId] || SIG_ROLES_STD[info.role] || SIG_ROLES_STD[info.roleId] || info.role || "";
  const jamais = !(typeof info.lastLogin === "number" && info.lastLogin > 0);
  const groupes = (info.groups || []).slice().sort((a, b) => String(a.title).localeCompare(String(b.title)));
  const priv = info.privileges || [];

  const identite = sigH.kv([
    ["Identifiant", username],
    ["Nom complet", info.fullName],
    ["Courriel", info.email],
    ["Description", sigTexteBrut(info.description)],
    ["Rôle", nomRole],
    ["Type de licence", info.userLicenseTypeId],
    ["Niveau", info.level],
    ["Type d'utilisateur", info.userType],
    ["Compte désactivé", sigOuiNon(info.disabled)],
    ["Authentification multifacteur", sigOuiNon(info.mfaEnabled)],
    ["Fournisseur d'identité", info.provider],
    ["Identifiant externe (IdP)", info.idpUsername],
    ["Créé le", sigFmtDate(info.created)],
    ["Modifié le", sigFmtDate(info.modified)],
    ["Dernière connexion", jamais ? "Jamais connecté" : sigFmtDate(info.lastLogin)],
    ["Visibilité du profil", info.access],
    ["Région", info.region],
    ["Langue", info.language],
    ["Culture", info.culture],
    ["Unités", info.units],
    ["Vue préférée", info.preferredView],
    ["Stockage utilisé", (typeof info.storageUsage === "number") ? `${sigFmtTaille(info.storageUsage)}${info.storageQuota ? " / " + sigFmtTaille(info.storageQuota) : ""}` : ""],
    ["Crédits attribués", info.assignedCredits],
    ["Crédits disponibles", info.availableCredits],
    ["Étiquettes", { html: sigH.chips(info.tags) }]
  ]);

  const grp = sigH.liste(groupes.map(g => {
    const mt = (g.userMembership && g.userMembership.memberType) || (g.owner === username ? "owner" : "");
    const lib = mt === "owner" ? "Propriétaire" : mt === "admin" ? "Administrateur" : mt === "member" ? "Membre" : "";
    return `<button type="button" class="sig-row" data-sig-group="${sigEsc(g.id)}"><span class="dep-badge">${sigEsc(g.access || "")}</span><span class="sig-row-t">${sigEsc(g.title || "Groupe sans titre")}</span><span class="sig-row-s">${sigEsc(lib)}</span></button>`;
  }));

  let cont;
  if (contenu.erreur) {
    cont = `<div class="sig-empty">Contenu illisible : ${sigEsc(contenu.erreur)}</div>`;
  } else {
    const types = contenu.types.map(t => `<span class="sig-chip">${sigEsc(t[0])} · ${t[1]}</span>`).join("");
    const acces = (contenu.acces || []).map(t => `<span class="sig-chip">${sigEsc(t[0])} · ${t[1]}</span>`).join("");
    const dos = (contenu.dossiers || []).map(d => `<span class="sig-chip">📁 ${sigEsc(d.titre)} · ${d.n}</span>`).join("");
    cont = `<div class="sig-sub">${contenu.total} item(s) possédé(s)${contenu.partiel ? " — répartition calculée sur les " + contenu.items.length + " plus récents" : ""}</div>`
      + (types ? `<div class="sig-chips">${types}</div>` : "")
      + (acces ? `<div class="sig-sub">Partage</div><div class="sig-chips">${acces}</div>` : "")
      + (dos ? `<div class="sig-sub">Dossiers</div><div class="sig-chips">${dos}</div>` : "")
      + `<div class="sig-sub">Items (les plus récemment modifiés)</div>`
      + sigH.liste(contenu.items.map(i => sigH.ligneItem(i)), 100);
  }

  const privHtml = priv.length
    ? `<details class="sig-raw"><summary>Privilèges du rôle (${priv.length})</summary>${sigH.chips(priv)}</details>`
    : "";

  return {
    titre: info.fullName || username,
    sous: username,
    vignette: sigVignette("user", username, info.thumbnail),
    badges: [nomRole, info.userLicenseTypeId, info.disabled ? "Désactivé" : "", jamais ? "Jamais connecté" : ""].filter(Boolean),
    lien: sigLienPortail("user", username),
    html: sigH.sec("Identité et compte", identite)
      + sigH.sec("Groupes", grp, groupes.length)
      + sigH.sec("Contenu", cont, contenu.erreur ? undefined : contenu.total)
      + privHtml
      + sigH.brut(info)
  };
}

/* ============================================================
   FICHE GROUPE
============================================================ */
async function sigFicheGroupe(id) {
  const [info, membres, contenu] = await Promise.all([
    sigPortalGet(`community/groups/${id}`, {}),
    sigPortalGet(`community/groups/${id}/users`, {}).catch(() => null),
    sigPortalGet(`content/groups/${id}`, { num: 100, sortField: "modified", sortOrder: "desc" }).catch(() => null)
  ]);

  const proprio = (membres && membres.owner) || info.owner;
  const admins = ((membres && membres.admins) || []).filter(u => u !== proprio);
  const simples = (membres && membres.users) || [];
  const nTotal = (proprio ? 1 : 0) + admins.length + simples.length;
  const ligneUser = (u, role) => `<button type="button" class="sig-row" data-sig-user="${sigEsc(u)}"><span class="dep-badge">${sigEsc(role)}</span><span class="sig-row-t">${sigEsc(u)}</span></button>`;

  const identite = sigH.kv([
    ["Identifiant du groupe", id],
    ["Propriétaire", { html: proprio ? sigH.lien("user", proprio) : "" }],
    ["Résumé", sigTexteBrut(info.snippet)],
    ["Description", sigTexteBrut(info.description)],
    ["Accès", info.access],
    ["Sur invitation uniquement", sigOuiNon(info.isInvitationOnly)],
    ["Lecture seule", sigOuiNon(info.isViewOnly)],
    ["Protégé contre la suppression", sigOuiNon(info.protected)],
    ["Données ouvertes", sigOuiNon(info.isOpenData)],
    ["Créé le", sigFmtDate(info.created)],
    ["Modifié le", sigFmtDate(info.modified)],
    ["Tri par défaut", info.sortField ? `${info.sortField}${info.sortOrder ? " (" + info.sortOrder + ")" : ""}` : ""],
    ["Téléphone", info.phone],
    ["Fonctionnalités", { html: sigH.chips(info.capabilities) }],
    ["Étiquettes", { html: sigH.chips(info.tags) }],
    ["Mon rôle dans ce groupe", info.userMembership ? info.userMembership.memberType : ""]
  ]);

  const lignesMembres = [];
  if (proprio) lignesMembres.push(ligneUser(proprio, "Propriétaire"));
  admins.forEach(u => lignesMembres.push(ligneUser(u, "Admin")));
  simples.forEach(u => lignesMembres.push(ligneUser(u, "Membre")));

  const items = contenu ? (contenu.results || []) : [];
  const nItems = contenu ? (contenu.total || items.length) : undefined;

  return {
    titre: info.title || "Groupe sans titre",
    sous: `Groupe · ${id}`,
    vignette: sigVignette("group", id, info.thumbnail),
    badges: [info.access, info.protected ? "Protégé" : "", info.isInvitationOnly ? "Sur invitation" : ""].filter(Boolean),
    lien: sigLienPortail("group", id),
    html: sigH.sec("Informations", identite)
      + sigH.sec("Membres", membres ? sigH.liste(lignesMembres) : `<div class="sig-empty">Liste des membres illisible.</div>`, membres ? nTotal : undefined)
      + sigH.sec("Contenu partagé avec le groupe", contenu ? sigH.liste(items.map(i => sigH.ligneItem(i)), 100) : `<div class="sig-empty">Contenu illisible.</div>`, nItems)
      + sigH.brut(info)
  };
}

/* ============================================================
   FICHE ITEM
============================================================ */
// Types de relations déclarées entre items (API « relatedItems »)
const SIG_RELATIONS = ["Map2Service", "Service2Data", "Service2Service", "Survey2Service", "Survey2Data", "WMA2Code", "Map2FeatureCollection", "Style2Style"];

async function sigRelationsItem(id) {
  const trouves = [];
  const taches = [];
  SIG_RELATIONS.forEach(t => ["forward", "reverse"].forEach(d => taches.push({ t, d })));
  await sigMapLimit(taches, 6, async ({ t, d }) => {
    try {
      const r = await sigPortalGet(`content/items/${id}/relatedItems`, { relationshipType: t, direction: d });
      (r.relatedItems || []).forEach(it => trouves.push({ rel: t, dir: d, it }));
    } catch (e) { /* type de relation non géré par ce portail */ }
  });
  return trouves;
}

async function sigDetailsService(url) {
  const r = await arcgisRest.request(url, { authentication: sessionArcgis, httpMethod: "GET" });
  return r;
}

async function sigFicheItem(id) {
  const [info, groupes, ressources] = await Promise.all([
    sigPortalGet(`content/items/${id}`, {}),
    sigPortalGet(`content/items/${id}/groups`, {}).catch(() => null),
    sigPortalGet(`content/items/${id}/resources`, { num: 50 }).catch(() => null)
  ]);

  // Dépendances : graphe calculé par l'onglet Items (lecture du contenu de chaque item)
  const cache = (window.__sigItemsCache || {})[sigPortalRest()];
  const noeud = cache ? cache.items.find(i => i.id === id) : null;
  const ligneDep = d => `<button type="button" class="sig-row" data-sig-item="${sigEsc(d.id)}"><span class="dep-badge">${sigEsc(d.type)}</span><span class="sig-row-t">${sigEsc(d.title)}</span></button>`;
  const deps = noeud
    ? sigH.sec("Dépend de", sigH.liste(noeud.dependsOn.map(ligneDep)), noeud.dependsOn.length)
      + sigH.sec("Est utilisé par", sigH.liste(noeud.dependentOn.map(ligneDep)), noeud.dependentOn.length)
    : sigH.sec("Dépendances", `<div class="sig-empty">Non calculées : ouvrez l'onglet « Dashboard Items » pour analyser le contenu des items.</div>`);

  const gAll = groupes ? [].concat(groupes.admin || [], groupes.member || [], groupes.other || []) : null;
  const sectionGroupes = gAll
    ? sigH.sec("Partagé avec les groupes", sigH.liste(gAll.map(g => `<button type="button" class="sig-row" data-sig-group="${sigEsc(g.id)}"><span class="dep-badge">${sigEsc(g.access || "")}</span><span class="sig-row-t">${sigEsc(g.title || g.id)}</span></button>`)), gAll.length)
    : "";

  const res = ressources ? (ressources.resources || []) : [];
  const sectionRes = ressources
    ? sigH.sec("Ressources attachées", res.length ? sigH.liste(res.map(r => `<div class="sig-row sig-static"><span class="sig-row-t mono">${sigEsc(r.resource)}</span><span class="sig-row-s">${sigEsc([sigFmtTaille(r.size), sigFmtDate(r.created)].filter(Boolean).join(" · "))}</span></div>`), 30) : `<div class="sig-empty">Aucune.</div>`, ressources.total !== undefined ? ressources.total : res.length)
    : "";

  const identite = sigH.kv([
    ["Identifiant", id],
    ["Type", info.type],
    ["Mots-clés de type", { html: sigH.chips(info.typeKeywords) }],
    ["Propriétaire", { html: info.owner ? sigH.lien("user", info.owner) : "" }],
    ["Dossier", info.ownerFolder],
    ["Résumé", sigTexteBrut(info.snippet)],
    ["Description", sigTexteBrut(info.description)],
    ["Partage", info.access],
    ["Créé le", sigFmtDate(info.created)],
    ["Modifié le", sigFmtDate(info.modified)],
    ["Taille", sigFmtTaille(info.size)],
    ["Vues", info.numViews],
    ["Commentaires", info.numComments],
    ["Note moyenne", info.numRatings ? `${info.avgRating} (${info.numRatings} note(s))` : ""],
    ["Complétude des métadonnées", info.scoreCompleteness !== undefined ? `${info.scoreCompleteness} %` : ""],
    ["Protégé contre la suppression", sigOuiNon(info.protected)],
    ["Statut du contenu", info.contentStatus],
    ["Catégories", { html: sigH.chips(info.categories) }],
    ["Étiquettes", { html: sigH.chips(info.tags) }],
    ["URL du service / de l'application", info.url ? { html: `<a class="sig-open" href="${sigEsc(info.url)}" target="_blank" rel="noopener">${sigEsc(info.url)}</a>` } : ""],
    ["Conditions d'utilisation", sigTexteBrut(info.licenseInfo)],
    ["Crédits / attribution", sigTexteBrut(info.accessInformation)],
    ["Langue", info.culture],
    ["Système de coordonnées", info.spatialReference],
    ["Emprise", (info.extent && info.extent.length) ? JSON.stringify(info.extent) : ""]
  ]);

  const fiche = {
    titre: info.title || "Item sans nom",
    sous: `${info.type || "Item"} · ${id}`,
    vignette: sigVignette("item", id, info.thumbnail),
    badges: [info.type, info.access, info.protected ? "Protégé" : ""].filter(Boolean),
    lien: sigLienPortail("item", id),
    html: sigH.sec("Informations", identite)
      + deps
      + `<div id="sig-box-relations"></div><div id="sig-box-service"></div>`
      + sectionGroupes + sectionRes
      + sigH.brut(info)
  };

  // Compléments chargés après l'affichage (plus lents) : relations déclarées + détail du service
  fiche.apres = async (corps, valide) => {
    const relBox = corps.querySelector("#sig-box-relations");
    if (relBox) {
      relBox.innerHTML = sigH.sec("Relations déclarées dans le portail", `<div class="sig-empty">Chargement…</div>`);
      const rel = await sigRelationsItem(id);
      if (!valide()) return;
      const dirLib = { forward: "→ utilise", reverse: "← utilisé par" };
      const lignes = rel.map(r => sigH.ligneItem(r.it, `${dirLib[r.dir]} · ${r.rel}`));
      relBox.innerHTML = sigH.sec("Relations déclarées dans le portail", lignes.length ? sigH.liste(lignes) : `<div class="sig-empty">Aucune relation déclarée.</div>`, lignes.length);
    }
    const svcBox = corps.querySelector("#sig-box-service");
    if (svcBox && info.url && /service|server/i.test(String(info.type) + " " + info.url) && /\/(FeatureServer|MapServer|ImageServer|VectorTileServer|SceneServer)\b/i.test(info.url)) {
      try {
        const s = await sigDetailsService(info.url);
        if (!valide()) return;
        const couches = [].concat((s.layers || []).map(l => `Couche ${l.id} · ${l.name}`), (s.tables || []).map(l => `Table ${l.id} · ${l.name}`));
        svcBox.innerHTML = sigH.sec("Service", sigH.kv([
          ["Version du serveur", s.currentVersion],
          ["Description", sigTexteBrut(s.serviceDescription || s.description)],
          ["Fonctionnalités", s.capabilities],
          ["Enregistrements max. par requête", s.maxRecordCount],
          ["Couches et tables", { html: couches.length ? `<div class="sig-chips">${couches.map(c => `<span class="sig-chip">${sigEsc(c)}</span>`).join("")}</div>` : "" }]
        ]));
      } catch (e) { /* service non lisible : on n'affiche rien */ }
    }
  };
  return fiche;
}

/* ============================================================
   MODALE : ouverture, navigation, fermeture
============================================================ */
function sigModalElement() {
  const root = sigPortailRoot();
  let ov = root.querySelector(".sig-modal-overlay");
  if (!ov) {
    ov = document.createElement("div");
    ov.className = "sig-modal-overlay";
    ov.innerHTML = `<div class="sig-modal" role="dialog" aria-modal="true">
      <div class="sig-modal-head">
        <button type="button" class="sig-btn" data-sig-act="back" title="Fiche précédente">← Retour</button>
        <div class="sig-head-thumb"></div>
        <div class="sig-head-txt"><div class="sig-head-title"></div><div class="sig-head-sub"></div><div class="sig-head-badges"></div></div>
        <div class="sig-head-actions"></div>
        <button type="button" class="sig-btn sig-close" data-sig-act="close" title="Fermer (Échap)">✕</button>
      </div>
      <div class="sig-modal-body"></div>
    </div>`;
    root.appendChild(ov);
  }
  return ov;
}

function sigDetailFermer() {
  SIG_DETAIL.stack = [];
  SIG_DETAIL.token++;
  document.querySelectorAll(".sig-modal-overlay.open").forEach(o => o.classList.remove("open"));
}

async function sigDetailAfficher() {
  const top = SIG_DETAIL.stack[SIG_DETAIL.stack.length - 1];
  if (!top) return sigDetailFermer();
  const jeton = ++SIG_DETAIL.token;
  const valide = () => jeton === SIG_DETAIL.token;
  const ov = sigModalElement();
  ov.classList.add("open");
  const corps = ov.querySelector(".sig-modal-body");
  const set = (sel, html) => { ov.querySelector(sel).innerHTML = html; };
  ov.querySelector('[data-sig-act="back"]').style.visibility = SIG_DETAIL.stack.length > 1 ? "visible" : "hidden";
  const libType = { user: "Utilisateur", group: "Groupe", item: "Item" }[top.kind];
  set(".sig-head-title", sigEsc(top.id));
  set(".sig-head-sub", libType);
  set(".sig-head-badges", "");
  set(".sig-head-thumb", "");
  set(".sig-head-actions", "");
  corps.scrollTop = 0;
  corps.innerHTML = `<div class="sig-empty sig-loading">Chargement de la fiche…</div>`;
  try {
    const f = await (top.kind === "user" ? sigFicheUtilisateur(top.id) : top.kind === "group" ? sigFicheGroupe(top.id) : sigFicheItem(top.id));
    if (!valide()) return;
    set(".sig-head-title", sigEsc(f.titre));
    set(".sig-head-sub", sigEsc(f.sous));
    set(".sig-head-thumb", f.vignette || "");
    set(".sig-head-badges", (f.badges || []).map(b => `<span class="sig-chip">${sigEsc(b)}</span>`).join(""));
    set(".sig-head-actions", f.lien || "");
    corps.innerHTML = f.html;
    if (f.apres) await f.apres(corps, valide);
  } catch (e) {
    if (!valide()) return;
    console.error("Fiche détail :", e);
    corps.innerHTML = `<div class="sig-empty" style="color:var(--danger)">Impossible de lire cette fiche : ${sigEsc(e.message || e)}</div>`;
  }
}

function sigDetailOuvrir(kind, id) {
  const top = SIG_DETAIL.stack[SIG_DETAIL.stack.length - 1];
  if (top && top.kind === kind && top.id === id) return;
  SIG_DETAIL.stack.push({ kind, id });
  sigDetailAfficher();
}

sigReady(() => {
  const root = sigPortailRoot();
  SIG_DETAIL.stack = [];
  // Capture : le clic est traité ici avant les écouteurs des cartes (qui sinon se déplient)
  root.addEventListener("click", (e) => {
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.classList && t.classList.contains("sig-modal-overlay")) { sigDetailFermer(); return; }
    const act = t.closest("[data-sig-act]");
    if (act) {
      e.preventDefault(); e.stopPropagation();
      if (act.dataset.sigAct === "close") sigDetailFermer();
      else if (act.dataset.sigAct === "back") { SIG_DETAIL.stack.pop(); sigDetailAfficher(); }
      return;
    }
    const cible = t.closest("[data-sig-user],[data-sig-group],[data-sig-item]");
    if (!cible || !root.contains(cible)) return;
    e.preventDefault(); e.stopPropagation();
    if (cible.dataset.sigUser !== undefined) sigDetailOuvrir("user", cible.dataset.sigUser);
    else if (cible.dataset.sigGroup !== undefined) sigDetailOuvrir("group", cible.dataset.sigGroup);
    else if (cible.dataset.sigItem !== undefined) sigDetailOuvrir("item", cible.dataset.sigItem);
  }, true);
  if (!window.__sigEscBound) {
    window.__sigEscBound = true;
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") sigDetailFermer(); });
  }
});
