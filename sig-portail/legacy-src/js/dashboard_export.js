

let exportEnCours = false;

sigReady(() => {
    const btnExportNav = document.querySelector('.nav-item[data-view="export"]');
    if (btnExportNav) {
        btnExportNav.addEventListener("click", () => lancerExportPortail());
    }

    const btnRefresh = document.getElementById("btn-export-refresh");
    if (btnRefresh) {
        btnRefresh.addEventListener("click", () => lancerExportPortail());
    }

    const btnDownload = document.getElementById("btn-export-download");
    if (btnDownload) {
        btnDownload.addEventListener("click", () => genererPDF());
    }
});

async function lancerExportPortail() {
    if (exportEnCours) return;
    exportEnCours = true;

    const status = document.getElementById("export-status-banner");
    const container = document.getElementById("export-report-container");
    const btnDownload = document.getElementById("btn-export-download");

    if (btnDownload) btnDownload.disabled = true;
    if (status) {
        status.style.display = "flex";
        status.innerHTML = `<span>Collecte des données des 4 dashboards en cours…</span>`;
    }
    if (container) container.style.opacity = "0.4";

    try {
        const [usersStats, groupesStats, itemsStats, connexionsStats] = await Promise.all([
            collecterDonneesUsers(),
            collecterDonneesGroupes(),
            collecterDonneesItems(),
            collecterDonneesConnexions()
        ]);

        genererSyntheseHTML({ usersStats, groupesStats, itemsStats, connexionsStats });
        dessinerGraphiqueSynthese(connexionsStats.chartData);

        if (status) {
            status.innerHTML = `<span>Synthèse générée le ${new Date().toLocaleString('fr-FR')}. Export PDF en préparation…</span>`;
        }
        if (container) container.style.opacity = "1";
        if (btnDownload) btnDownload.disabled = false;

        await new Promise(resolve => setTimeout(resolve, 500));


        if (status) {
            status.innerHTML = `<span>✓ Rapport PDF téléchargé (généré le ${new Date().toLocaleString('fr-FR')}).</span>`;
        }

    } catch (error) {
        console.error("Erreur lors de la génération de la synthèse Export :", error);
        if (status) {
            status.innerHTML = `<span style="color:#ef4444;">Erreur lors de la collecte des données : ${error.message || error}</span>`;
        }
        if (container) container.style.opacity = "1";
        if (btnDownload) btnDownload.disabled = false;
    } finally {
        exportEnCours = false;
    }
}

async function collecterDonneesUsers() {
    if (!sessionArcgis) throw new Error("Session ArcGIS requise pour les utilisateurs.");

    const allUsers = await sigFetchUsers();

    const usersByYear = {};
    const licenseCounts = {};
    let neverConnectedCount = 0;

    allUsers.forEach(userItem => {
        const licenseRaw = userItem.userLicenseTypeId || "inconnu";
        const license = licenseRaw.toLowerCase().replace('ut', '');
        licenseCounts[license] = (licenseCounts[license] || 0) + 1;

        const lastlogin = userItem.lastLogin;
        let year = null;

        if (typeof lastlogin === 'number' && lastlogin > 0) {
            year = new Date(lastlogin).getFullYear();
        } else if (typeof lastlogin === 'string' && lastlogin.includes("/")) {
            const parts = lastlogin.split(" ")[0].split("/");
            if (parts.length === 3) year = parseInt(parts[2], 10);
        }

        const isJamaisConnecte = !year || isNaN(year) || year <= 2000;
        const cle = isJamaisConnecte ? "Jamais" : year;

        if (isJamaisConnecte) neverConnectedCount++;
        usersByYear[cle] = (usersByYear[cle] || 0) + 1;
    });

    const totalUsers = allUsers.length;
    const repartitionAnnees = Object.keys(usersByYear)
        .sort((a, b) => {
            if (a === "Jamais") return 1;
            if (b === "Jamais") return -1;
            return b - a;
        })
        .map(cle => ({
            annee: cle === "Jamais" ? "Jamais connectés" : cle,
            nombre: usersByYear[cle],
            pourcentage: totalUsers > 0 ? Math.round((usersByYear[cle] / totalUsers) * 1000) / 10 : 0
        }));

    return { totalUsers, neverConnectedCount, licenseCounts, repartitionAnnees };
}

async function collecterDonneesGroupes() {
    const groups = await sigFetchGroups();

    const totalGroups = groups.length;
    const publicGroups = groups.filter(g => g.access === 'public').length;
    const orgGroups = groups.filter(g => g.access === 'org').length;
    const privateGroups = groups.filter(g => g.access === 'private').length;
    const protectedGroups = groups.filter(g => g.protected === true).length;

    const groupesAvecMembres = await sigMapLimit(groups, 5, async (group) => {
        try {
            const uData = await sigFetchGroupMembers(group.id);
            const admins = uData.admins || [];
            const standardUsers = uData.users || [];
            return {
                titre: group.title || 'Groupe sans titre',
                proprietaire: group.owner || '—',
                acces: group.access || '—',
                membres: admins.length + standardUsers.length
            };
        } catch (e) {
            return {
                titre: group.title || 'Groupe sans titre',
                proprietaire: group.owner || '—',
                acces: group.access || '—',
                membres: 0
            };
        }
    });

    groupesAvecMembres.sort((a, b) => b.membres - a.membres);

    return { totalGroups, publicGroups, orgGroups, privateGroups, protectedGroups, groupesAvecMembres };
}

async function collecterDonneesItems() {
    if (typeof itemsArrayData !== 'undefined' && itemsArrayData.length > 0) {
        return calculerKpiItems(itemsArrayData);
    }
    const res = await sigCollecterDependances();
    return calculerKpiItems(res.items);
}

function calculerKpiItems(items) {
    const total = items.length;
    const webmaps = items.filter(i => (i.type || "").toLowerCase().includes("web map")).length;
    const services = items.filter(i => (i.type || "").toLowerCase().includes("service")).length;
    const webexperience = items.filter(i => (i.type || "").toLowerCase().includes("web experience")).length;
    const dashboard = items.filter(i => (i.type || "").toLowerCase().includes("dashboard")).length;
    const avecDeps = items.filter(i => (i.dependsOn && i.dependsOn.length > 0) || (i.dependentOn && i.dependentOn.length > 0)).length;
    const isoles = total - avecDeps;

    return { total, webmaps, services, webexperience, dashboard, avecDeps, isoles };
}

async function collecterDonneesConnexions() {
    const res = await sigCollecterConnexions();
    const validData = res.serie;

    const totalDays = validData.length;
    let totalConnexions = 0;
    let maxConnexions = 0;
    validData.forEach(item => {
        totalConnexions += item.count;
        if (item.count > maxConnexions) maxConnexions = item.count;
    });
    const avgConnexions = totalDays > 0 ? Math.round(totalConnexions / totalDays) : 0;

    return { totalConnexions, avgConnexions, maxConnexions, totalDays, chartData: validData, note: res.note };
}

function genererSyntheseHTML({ usersStats, groupesStats, itemsStats, connexionsStats }) {
    const container = document.getElementById("export-report-container");
    if (!container) return;

    const cardStyle = "flex: 1; min-width: 160px; background-color: rgba(240, 242, 245, 0.85); border: 1px solid rgba(0,0,0,0.08); border-radius: 8px; padding: 16px 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.02); display: flex; flex-direction: column; justify-content: center;";
    const titleStyle = "font-size: 11px; font-weight: 700; text-transform: uppercase; color: #4b5563; margin-bottom: 8px; letter-spacing: 0.5px;";
    const valueStyle = "font-size: 26px; font-weight: 600; color: #111827; line-height: 1;";
    const rowStyle = "display: flex; gap: 16px; width: 100%; flex-wrap: wrap; margin-bottom: 8px;";
    const sectionTitleStyle = "font-family: 'Space Grotesk', sans-serif; font-size: 16px; color: #0f172a; margin: 28px 0 14px 0; padding-bottom: 8px; border-bottom: 1px solid #cbd5e1; display: flex; align-items: center; gap: 8px;";

    const kpiCard = (label, value, color) => `
        <div style="${cardStyle} border-left: 4px solid ${color};">
            <div style="${titleStyle}">${label}</div>
            <div style="${valueStyle}">${value}</div>
        </div>`;

    let licencesHtml = "";
    const licenseColors = ['#528eff', '#2c58a8', '#3f73d4', '#10b981'];
    let ci = 0;
    Object.keys(usersStats.licenseCounts).forEach(lic => {
        licencesHtml += kpiCard(`Licence ${lic}`, usersStats.licenseCounts[lic], licenseColors[ci % licenseColors.length]);
        ci++;
    });

    const lignesAnnees = usersStats.repartitionAnnees.map(l => `
        <tr class="pdf-row">
            <td style="padding:8px 12px; border-bottom:1px solid #e2e8f0;">${l.annee}</td>
            <td style="padding:8px 12px; border-bottom:1px solid #e2e8f0; text-align:center;">${l.nombre}</td>
            <td style="padding:8px 12px; border-bottom:1px solid #e2e8f0; text-align:center;">${l.pourcentage}%</td>
        </tr>`).join("");

    const lignesGroupes = groupesStats.groupesAvecMembres.map(g => `
        <tr class="pdf-row">
            <td style="padding:8px 12px; border-bottom:1px solid #e2e8f0;">${g.titre}</td>
            <td style="padding:8px 12px; border-bottom:1px solid #e2e8f0;">${g.proprietaire}</td>
            <td style="padding:8px 12px; border-bottom:1px solid #e2e8f0; text-align:center; text-transform:uppercase; font-size:11px; font-weight:700; color:#475569;">${g.acces}</td>
            <td style="padding:8px 12px; border-bottom:1px solid #e2e8f0; text-align:center; font-weight:600;">${g.membres}</td>
        </tr>`).join("");

    const dateGeneration = new Date().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
    container.innerHTML = `
        <div id="export-report-inner" style="font-family: 'Inter', sans-serif; color:#0f172a; background:#ffffff; padding: 30px; width: 1000px; margin: 0 auto;">

            <!-- En-tête du rapport -->
            <div class="pdf-block" style="display:flex; justify-content:space-between; align-items:flex-end; border-bottom: 3px solid #0284c7; padding-bottom: 16px; margin-bottom: 20px;">
                <div>
                    <div style="font-family:'JetBrains Mono', monospace; font-size:11px; color:#94a3b8; text-transform:uppercase; letter-spacing:0.5px;">SIG Agglomération Montargoise — Service de la donnée</div>
                    <h1 style="font-family:'Space Grotesk', sans-serif; font-size: 26px; margin: 6px 0 0 0; color:#0f172a;">Rapport de synthèse — Portail SIG ArcGIS</h1>
                </div>
                <div style="text-align:right; font-size:12px; color:#64748b; font-family:'JetBrains Mono', monospace;">
                    Généré le<br><strong style="color:#0284c7;">${dateGeneration}</strong>
                </div>
            </div>

            <!-- Section Users -->
            <div class="pdf-block">
                <h2 style="${sectionTitleStyle}">Dashboard Utilisateurs</h2>
                <div class="pdf-block" style="${rowStyle}">
                    ${kpiCard("Total users", usersStats.totalUsers, "#062151")}
                    ${kpiCard("Jamais connectés", usersStats.neverConnectedCount, "#193c7d")}
                    ${licencesHtml}
                </div>
                <h3 style="font-family:'Space Grotesk', sans-serif; font-size:14px; color:#475569; margin: 18px 0 10px 0;">Répartition des connexions par année</h3>
                <table style="width:100%; border-collapse:collapse; font-size:13px; background:#fff; border:1px solid #e2e8f0; border-radius:8px;">
                    <thead>
                        <tr style="background:#f1f5f9; text-align:left;">
                            <th style="padding:8px 12px;">Année</th>
                            <th style="padding:8px 12px; text-align:center;">Utilisateurs</th>
                            <th style="padding:8px 12px; text-align:center;">% du total</th>
                        </tr>
                    </thead>
                    <tbody>${lignesAnnees}</tbody>
                </table>
            </div>

            <!-- Section Groupes -->
            <div class="pdf-block">
                <h2 style="${sectionTitleStyle}">Dashboard Groupes</h2>
                <div class="pdf-block" style="${rowStyle}">
                    ${kpiCard("Total groupes", groupesStats.totalGroups, "#062151")}
                    ${kpiCard("Groupes publics", groupesStats.publicGroups, "#193c7d")}
                    ${kpiCard("Groupes organisation", groupesStats.orgGroups, "#528eff")}
                    ${kpiCard("Groupes privés", groupesStats.privateGroups, "#528eff")}
                    ${kpiCard("Groupes protégés", groupesStats.protectedGroups, "#2c58a8")}
                </div>
                <h3 style="font-family:'Space Grotesk', sans-serif; font-size:14px; color:#475569; margin: 18px 0 10px 0;">Groupes et nombre de membres</h3>
                <table style="width:100%; border-collapse:collapse; font-size:13px; background:#fff; border:1px solid #e2e8f0; border-radius:8px;">
                    <thead>
                        <tr style="background:#f1f5f9; text-align:left;">
                            <th style="padding:8px 12px;">Groupe</th>
                            <th style="padding:8px 12px;">Propriétaire</th>
                            <th style="padding:8px 12px; text-align:center;">Accès</th>
                            <th style="padding:8px 12px; text-align:center;">Membres</th>
                        </tr>
                    </thead>
                    <tbody>${lignesGroupes}</tbody>
                </table>
            </div>

            <!-- Section Items -->
            <div class="pdf-block">
                <h2 style="${sectionTitleStyle}">Dashboard Items</h2>
                <div class="pdf-block" style="${rowStyle}">
                    ${kpiCard("Total items", itemsStats.total, "#062151")}
                    ${kpiCard("Web Maps", itemsStats.webmaps, "#193c7d")}
                    ${kpiCard("Experience Builder", itemsStats.webexperience, "#528eff")}
                    ${kpiCard("Dashboards", itemsStats.dashboard, "#528eff")}
                    ${kpiCard("Services", itemsStats.services, "#2c58a8")}
                    ${kpiCard("Avec dépendances", itemsStats.avecDeps, "#3f73d4")}
                    ${kpiCard("Sans dépendance", itemsStats.isoles, "#528eff")}
                </div>
            </div>

            <!-- Section Connexions -->
            <div class="pdf-block">
                <h2 style="${sectionTitleStyle}">Dashboard Connexions</h2>
                <div style="font-size:11px; color:#64748b; margin:-6px 0 10px 0;">${connexionsStats.note || ""}</div>
                <div class="pdf-block" style="${rowStyle}">
                    ${kpiCard("Total connexions", connexionsStats.totalConnexions, "#062151")}
                    ${kpiCard("Moyenne journalière", connexionsStats.avgConnexions, "#193c7d")}
                    ${kpiCard("Pic de connexion", connexionsStats.maxConnexions, "#528eff")}
                    ${kpiCard("Jours analysés", connexionsStats.totalDays, "#528eff")}
                </div>
                <div class="pdf-block" style="margin-top:16px; border:1px solid #e2e8f0; border-radius:8px; padding:16px; background:#fff;">
                    <div style="position:relative; height:320px; width:100%;">
                        <canvas id="export-connexions-chart"></canvas>
                    </div>
                </div>
            </div>

            <div class="pdf-block" style="margin-top:30px; padding-top:12px; border-top:1px solid #e2e8f0; font-size:10.5px; color:#94a3b8; font-family:'JetBrains Mono', monospace; text-align:center;">
                Rapport généré automatiquement depuis le module Export — Portail SIG ArcGIS
            </div>
        </div>
    `;
}

let exportChartInstance = null;

function dessinerGraphiqueSynthese(chartData) {
    const canvas = document.getElementById('export-connexions-chart');
    if (!canvas) return;

    if (exportChartInstance) {
        exportChartInstance.destroy();
    }

    const ctx = canvas.getContext('2d');
    exportChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: chartData.map(d => d.dateLabel),
            datasets: [{
                label: 'Nombre de connexions',
                data: chartData.map(d => d.count),
                borderColor: '#0f766e',
                backgroundColor: 'rgba(15, 118, 110, 0.1)',
                borderWidth: 2,
                pointRadius: 2,
                fill: true,
                tension: 0.3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, ticks: { precision: 0, color: '#64748b' }, grid: { color: 'rgba(0,0,0,0.05)' } },
                x: { ticks: { color: '#64748b', maxRotation: 45, autoSkip: true, maxTicksLimit: 15 }, grid: { display: false } }
            }
        }
    });
}

async function genererPDF() {
    const outerContainer = document.getElementById("export-report-container");
    const innerReport = document.getElementById("export-report-inner");
    const cible = innerReport || outerContainer;
    if (!cible) return;

    if (typeof html2canvas === 'undefined' || typeof jspdf === 'undefined') {
        console.error("html2canvas ou jsPDF ne sont pas chargés. Vérifiez les balises <script> dans le <head>.");
        const status = document.getElementById("export-status-banner");
        if (status) status.innerHTML = `<span style="color:#ef4444;">Librairies PDF manquantes (html2canvas / jsPDF).</span>`;
        return;
    }

    const SCALE = 2;
    const canvas = await html2canvas(cible, {
        scale: SCALE,
        useCORS: true,
        backgroundColor: '#ffffff'
    });

    const cibleRect = cible.getBoundingClientRect();
    const ratio = canvas.width / cible.offsetWidth;
    const elementsCoupables = cible.querySelectorAll('.pdf-block, .pdf-row');
    const pointsDeCoupe = new Set([0, canvas.height]);

    elementsCoupables.forEach(el => {
        const rect = el.getBoundingClientRect();
        const basRelatif = (rect.bottom - cibleRect.top) * ratio;
        if (basRelatif > 0 && basRelatif < canvas.height) {
            pointsDeCoupe.add(Math.round(basRelatif));
        }
    });

    const coupures = Array.from(pointsDeCoupe).sort((a, b) => a - b);
    const { jsPDF } = jspdf;
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    const pageHeightPx = (pdfHeight * canvas.width) / pdfWidth;

    let position = 0;
    let premierePage = true;

    while (position < canvas.height - 1) {
        const limiteIdeale = position + pageHeightPx;
        let coupure = coupures.filter(c => c > position && c <= limiteIdeale).pop();
        if (!coupure) {
            coupure = Math.min(limiteIdeale, canvas.height);
        }

        const hauteurTranche = coupure - position;
        if (hauteurTranche <= 0) break;

        const tranche = document.createElement('canvas');
        tranche.width = canvas.width;
        tranche.height = hauteurTranche;
        const ctx = tranche.getContext('2d');
        ctx.drawImage(canvas, 0, position, canvas.width, hauteurTranche, 0, 0, canvas.width, hauteurTranche);

        const imgData = tranche.toDataURL('image/png');
        const imgHeightMm = (hauteurTranche * pdfWidth) / canvas.width;

        if (!premierePage) pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, imgHeightMm);

        premierePage = false;
        position = coupure;
    }

    const dateFichier = new Date().toISOString().slice(0, 10);
    pdf.save(`synthese_portail_sig_${dateFichier}.pdf`);
}
