let itemsDataMap = new Map();
let itemsArrayData = []; 

sigReady(() => {
    const btnRefresh = document.getElementById("btn-refresh-items");
    if (btnRefresh) {
        btnRefresh.addEventListener("click", chargerDonneesItems);
    }

    const searchInput = document.getElementById("filter-items-search");
    const typeSelect = document.getElementById("filter-items-type");

    if (searchInput) searchInput.addEventListener("input", filterAndRenderItems);
    if (typeSelect) typeSelect.addEventListener("change", filterAndRenderItems);
    const menuPortailItems = document.querySelector('.nav-item[data-view="items"]');
    if (menuPortailItems) {
        menuPortailItems.addEventListener("click", () => {
            if (itemsArrayData.length === 0) {
                chargerDonneesItems();
            }
        });
    }
});

async function chargerDonneesItems(evt) {
    const container = document.getElementById("items-mosaic-container");
    const forcer = !!(evt && evt.type === "click");
    const msg = (html) => { if (container) container.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:40px; color:var(--text-faint);">${html}</div>`; };
    msg("Connexion au portail…");
    try {
        const res = await sigCollecterDependances({
            force: forcer,
            onProgress: ({ phase, done, total }) => msg(total ? `${phase} : ${done} / ${total}` : `${phase}…`)
        });
        itemsArrayData = res.items;
        itemsDataMap = new Map(res.items.map(i => [i.id, i]));
        peuplerFiltreTypes();
        rendreKPIs(itemsArrayData);
        filterAndRenderItems();
        sigAfficherSource("items-source-note", res.source, res.journal, res.items.length === 0);
        if (res.echecs > 0) {
            const countLabel = document.getElementById("items-list-count");
            if (countLabel) countLabel.textContent += ` — ${res.echecs} item(s) illisible(s) lors de l'analyse`;
        }
    } catch (error) {
        console.error("Erreur de chargement Items:", error);
        if (container) container.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:40px; color:#ef4444;">Erreur : ${error.message || error}</div>`;
    }
}

function peuplerFiltreTypes() {
    const typeSelect = document.getElementById("filter-items-type");
    if (!typeSelect) return;
    
    const typesSet = new Set(itemsArrayData.map(item => item.type));
    let options = `<option value="tous">Tous les types</option>`;
    Array.from(typesSet).sort().forEach(type => {
        options += `<option value="${type}">${type}</option>`;
    });
    typeSelect.innerHTML = options;
}

function rendreKPIs(data) {
    const kpiContainer = document.getElementById("kpi-items-container");
    if (!kpiContainer) return;

    const total = data.length;
    const webmaps = data.filter(i => (i.type || "").toLowerCase().includes("web map")).length;
    const services = data.filter(i => (i.type || "").toLowerCase().includes("service")).length;
    const avecDeps = data.filter(i => i.dependsOn.length > 0 || i.dependentOn.length > 0).length;
    const isoles = total - avecDeps;
	const webexperience = data.filter(i => (i.type || "").toLowerCase().includes("web experience")).length;
	const dashboard = data.filter(i => (i.type || "").toLowerCase().includes("dashboard")).length;

    const cardStyle = "flex: 1; min-width: 180px; background-color: rgba(240, 242, 245, 0.85); border: 1px solid rgba(0,0,0,0.08); border-radius: 8px; padding: 16px 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.02); display: flex; flex-direction: column; justify-content: center;";
    const titleStyle = "font-size: 11px; font-weight: 700; text-transform: uppercase; color: #4b5563; margin-bottom: 8px; letter-spacing: 0.5px;";
    const valueStyle = "font-size: 28px; font-weight: 600; color: #111827; line-height: 1;";

    kpiContainer.innerHTML = `
        <div style="${cardStyle} border-left: 4px solid #062151;">
            <div style="${titleStyle}">TOTAL ITEMS</div>
            <div style="${valueStyle}">${total}</div>
        </div>
        <div style="${cardStyle} border-left: 4px solid #193c7d;">
            <div style="${titleStyle}">WEB MAPS</div>
            <div style="${valueStyle}">${webmaps}</div>
        </div>
		<div style="${cardStyle} border-left: 4px solid #528eff;">
            <div style="${titleStyle}">Experience Builder</div>
            <div style="${valueStyle}">${webexperience}</div>
        </div>
		<div style="${cardStyle} border-left: 4px solid #528eff;">
            <div style="${titleStyle}">Dashboard</div>
            <div style="${valueStyle}">${dashboard}</div>
        </div>
        <div style="${cardStyle} border-left: 4px solid #2c58a8;">
            <div style="${titleStyle}">SERVICES</div>
            <div style="${valueStyle}">${services}</div>
        </div>
        <div style="${cardStyle} border-left: 4px solid #3f73d4;">
            <div style="${titleStyle}">AVEC DÉPENDANCES</div>
            <div style="${valueStyle}">${avecDeps}</div>
        </div>
        <div style="${cardStyle} border-left: 4px solid #528eff;">
            <div style="${titleStyle}">SANS DÉPENDANCE</div>
            <div style="${valueStyle}">${isoles}</div>
        </div>

    `;
}

function filterAndRenderItems() {
    const searchVal = (document.getElementById("filter-items-search")?.value || "").toLowerCase();
    const typeVal = document.getElementById("filter-items-type")?.value || "tous";

    const filtered = itemsArrayData.filter(item => {
        if (searchVal && !item.title.toLowerCase().includes(searchVal)) return false;
        if (typeVal !== "tous" && item.type !== typeVal) return false;
        return true;
    });

    const countLabel = document.getElementById("items-list-count");
    if (countLabel) countLabel.textContent = `${filtered.length} item(s) affiché(s)`;

    rendreMosaique(filtered);
}

function rendreMosaique(items) {
    const container = document.getElementById("items-mosaic-container");
    if (!container) return;
    
    container.innerHTML = "";

    if (items.length === 0) {
        container.innerHTML = `<div style="grid-column: 1/-1; text-align:center; padding:40px; color:var(--text-faint);">Aucun item correspondant aux filtres.</div>`;
        return;
    }

    items.forEach(item => {
        const card = document.createElement("div");
        card.className = "item-card panel";
        
        let iconSvg = getIconForType(item.type);
        let dependsOnHtml = "";
        if (item.dependsOn.length > 0) {
            dependsOnHtml = `
                <div>
                    <div class="dep-section-title">
                        Dépend de (${item.dependsOn.length})
                    </div>
                    <ul class="dep-list">
                        ${item.dependsOn.map(d => `<li class="dep-item sig-clickable" data-sig-item="${d.id}" title="Voir la fiche complète"><span class="dep-badge">${d.type}</span> <span style="word-break: break-word;">${d.title}</span></li>`).join('')}
                    </ul>
                </div>
            `;
        }
        let dependersHtml = "";
        if (item.dependentOn.length > 0) {
            dependersHtml = `
                <div>
                    <div class="dep-section-title" style="color: #0ea5e9;">
                        Est utilisé par (${item.dependentOn.length})
                    </div>
                    <ul class="dep-list">
                        ${item.dependentOn.map(d => `<li class="dep-item sig-clickable" data-sig-item="${d.id}" title="Voir la fiche complète"><span class="dep-badge">${d.type}</span> <span style="word-break: break-word;">${d.title}</span></li>`).join('')}
                    </ul>
                </div>
            `;
        }

        let noDepsHtml = "";
        if (item.dependsOn.length === 0 && item.dependentOn.length === 0) {
            noDepsHtml = `<div style="font-size: 12px; color: var(--text-faint); font-style: italic; text-align:center; padding: 10px 0;">Aucune dépendance identifiée.</div>`;
        }

        card.innerHTML = `
            <div class="item-card-header">
                <div class="item-icon">${iconSvg}</div>
                <div class="item-info-wrap">
                    <div class="item-title">${item.title}</div>
                    <div class="item-type-badge">${item.type}</div>
                </div>
                <button type="button" class="sig-detail-btn" data-sig-item="${item.id}">Fiche</button>
                <div class="item-toggle-indicator">▼</div>
            </div>
            <div class="item-deps-panel">
                ${dependsOnHtml}
                ${dependersHtml}
                ${noDepsHtml}
            </div>
        `;

        card.addEventListener("click", () => {
            card.classList.toggle("expanded");
        });

        container.appendChild(card);
    });
}

function getIconForType(type) {
    const t = (type || "").toLowerCase();
    if (t.includes("web map")) {
        return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"></polygon><line x1="9" y1="3" x2="9" y2="21"></line><line x1="15" y1="3" x2="15" y2="21"></line></svg>`;
    } else if (t.includes("service")) {
        return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect><rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect><line x1="6" y1="6" x2="6.01" y2="6"></line><line x1="6" y1="18" x2="6.01" y2="18"></line></svg>`;
    } else if (t.includes("dashboard") || t.includes("application")) {
        return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>`;
    }
    return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>`;
}
