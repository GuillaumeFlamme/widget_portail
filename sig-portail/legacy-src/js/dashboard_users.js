sigReady(() => {
    const btnNavUsers = document.querySelector('[data-view="drone"]');
    if (btnNavUsers) {
        btnNavUsers.addEventListener('click', chargerStatistiquesUsers);
    }

    const btnRefresh = document.getElementById("btn-refresh-users");
    if (btnRefresh) {
        btnRefresh.addEventListener("click", chargerStatistiquesUsers);
    }
});

async function chargerStatistiquesUsers() {
    if (!sessionArcgis) {
        console.warn("Session ArcGIS requise.");
        return;
    }

    try {
        const allUsers = await sigFetchUsers();
        if (allUsers.length > 0) {
            traiterDonneesUsers(allUsers);
        } else {
            console.warn("Aucun utilisateur trouvé sur le portail.");
        }
    } catch (error) {
        console.error("Erreur chargement users via API:", error);
    }
}

function traiterDonneesUsers(usersData) {
    const usersByYear = {};
    const communesObj = {};
    const licenseCounts = {};
    const alertUsers = [];
    let minYear = Infinity;
    let maxYear = -Infinity;
    let neverConnectedCount = 0;
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - sigNum('inactiveMonths'));
    usersData.forEach(userItem => {
        const licenseRaw = userItem.userLicenseTypeId || "inconnu";
        const license = licenseRaw.toLowerCase().replace('ut', '');
        licenseCounts[license] = (licenseCounts[license] || 0) + 1;
        const username = userItem.username || "Inconnu";
        const fullname = userItem.fullName || username;
        const lastlogin = userItem.lastLogin;
        let year = null;
        let lastloginDate = null;
        if (typeof lastlogin === 'number' && lastlogin > 0) {
            lastloginDate = new Date(lastlogin);
            year = lastloginDate.getFullYear();
        } else if (typeof lastlogin === 'string' && lastlogin.includes("/")) {
            const parts = lastlogin.split(" ")[0].split("/");
            if (parts.length === 3) {
                year = parseInt(parts[2], 10);
                lastloginDate = new Date(year, parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
            }
        }

        const isJamaisConnecte = !year || isNaN(year) || year <= 2000;

        const userInfo = { 
            nom: fullname, 
            username: username, 
            license: license,
            isJamaisConnecte: isJamaisConnecte,
            lastloginDate: lastloginDate
        };

        let commune = "AUTRE";
        if (username.includes("@")) {
            commune = username.split("@")[1].toUpperCase();
        }
        if (!communesObj[commune]) communesObj[commune] = [];
        communesObj[commune].push(userInfo);

        if (isJamaisConnecte) {
            neverConnectedCount++;
            if (!usersByYear["Jamais"]) usersByYear["Jamais"] = [];
            usersByYear["Jamais"].push(userInfo);
        } else {
            if (year < minYear) minYear = year;
            if (year > maxYear) maxYear = year;

            if (!usersByYear[year]) usersByYear[year] = [];
            usersByYear[year].push(userInfo);

            if (lastloginDate && lastloginDate < sixMonthsAgo) {
                alertUsers.push(userInfo);
            }
        }
    });

    genererAffichage(usersByYear, communesObj, licenseCounts, minYear, maxYear, neverConnectedCount, alertUsers);
}

function genererCarteUtilisateur(u, afficherDate = false) {
    let badgeClass = 'badge-license badge-' + u.license;
    let backgroundStyle = u.isJamaisConnecte 
        ? 'background-color: #fee2e2; border: 1px solid #fca5a5;' 
        : '';
        
    let dateHtml = '';
    if (afficherDate && u.lastloginDate) {
        const dateStr = u.lastloginDate.toLocaleDateString('fr-FR');
        dateHtml = `<span style="font-size: 10px; color: #ef4444; font-weight: 500; margin-top: 3px;">Dernière co : ${dateStr}</span>`;
    }

    return `
        <div class="user-card-item" data-sig-user="${String(u.username).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}" title="Voir la fiche complète" style="cursor:pointer; ${backgroundStyle}">
            <div style="display: flex; flex-direction: column; gap: 2px; overflow: hidden;">
                <span style="font-weight: 500; color: var(--text);">${u.nom}</span>
                <span style="font-size: 11px; color: var(--text-faint, #64748b); font-family: var(--font-mono, monospace); text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">${u.username}</span>
                ${dateHtml}
            </div>
            <span class="${badgeClass}">${u.license}</span>
        </div>
    `;
}

function genererAffichage(usersByYear, communesObj, licenseCounts, minYear, maxYear, neverConnectedCount, alertUsers) {
    const alertsTitle = document.getElementById('alerts-title');
    if (alertsTitle) alertsTitle.textContent = `Inactifs depuis plus de ${sigNum('inactiveMonths')} mois`;
    const kpiContainer = document.getElementById('kpi-container');
    const totalUsers = Object.values(licenseCounts).reduce((acc, count) => acc + count, 0);
    kpiContainer.style.display = 'grid';
    kpiContainer.style.gridTemplateColumns = 'repeat(auto-fit, minmax(150px, 1fr))';
    kpiContainer.style.gap = '16px';
    
    const cardStyle = "flex: 1; min-width: 180px; background-color: rgba(240, 242, 245, 0.85); border: 1px solid rgba(0,0,0,0.08); border-radius: 8px; padding: 16px 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.02); display: flex; flex-direction: column; justify-content: center;";
    const titleStyle = "font-size: 11px; font-weight: 700; text-transform: uppercase; color: #4b5563; margin-bottom: 8px; letter-spacing: 0.5px;";
    const valueStyle = "font-size: 28px; font-weight: 600; color: #111827; line-height: 1;";
    let kpiHtml = `
        <div style="${cardStyle} border-left: 4px solid #062151;">
            <div style="${titleStyle}">Total Users</div>
            <div style="${valueStyle}">${totalUsers}</div>
        </div>
        <div style="${cardStyle} border-left: 4px solid #193c7d;">
            <div style="${titleStyle}">Jamais connectés</div>
            <div style="${valueStyle}">${neverConnectedCount}</div>
        </div>
    `;

    const licenseColors = ['#528eff', '#528eff', '#2c58a8', '#3f73d4', '#10b981'];
    let colorIndex = 0;

    Object.keys(licenseCounts).forEach(licenceType => {
        let borderColor = licenseColors[colorIndex % licenseColors.length];
        kpiHtml += `
            <div style="${cardStyle} border-left: 4px solid ${borderColor};">
                <div style="${titleStyle}">Licence ${licenceType}</div>
                <div style="${valueStyle}">${licenseCounts[licenceType]}</div>
            </div>
        `;
        colorIndex++;
    });

    kpiContainer.innerHTML = kpiHtml;

    const bubblesContainer = document.getElementById("bubbles-container");
    const detailsContainer = document.getElementById("bubble-details-container");
    const detailsList = document.getElementById("bubble-details-list");
    const detailsName = document.getElementById("bubble-details-name");
    
    bubblesContainer.innerHTML = "";
    detailsContainer.style.display = "none";

    const sortedCommunes = Object.keys(communesObj).sort((a, b) => communesObj[b].length - communesObj[a].length);

    sortedCommunes.forEach(nomCommune => {
        const users = communesObj[nomCommune];
        const btn = document.createElement("button");
        btn.className = "commune-bubble";
        btn.innerHTML = `
            <span style="font-weight: 500;">@${nomCommune}</span>
            <span class="bubble-count">${users.length}</span>
        `;

        btn.addEventListener("click", () => {
            document.querySelectorAll(".commune-bubble").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");

            detailsName.textContent = "@" + nomCommune;
            detailsContainer.style.display = "block";
            detailsList.innerHTML = "";

            users.sort((a, b) => a.nom.localeCompare(b.nom)).forEach(u => {
                detailsList.insertAdjacentHTML('beforeend', genererCarteUtilisateur(u));
            });
        });

        bubblesContainer.appendChild(btn);
    });

    const accordionContainer = document.getElementById('years-accordion-container');
    accordionContainer.innerHTML = "";

    const sortedYears = Object.keys(usersByYear).sort((a, b) => {
        if (a === "Jamais") return 1;
        if (b === "Jamais") return -1;
        return b - a; 
    });

    sortedYears.forEach(yearKey => {
        const users = usersByYear[yearKey];
        const count = users.length;
        const titre = (yearKey === "Jamais") ? "Jamais connectés" : `Connectés en ${yearKey}`;

        users.sort((a, b) => a.nom.localeCompare(b.nom));

        const listHTML = users.map(u => genererCarteUtilisateur(u)).join('');

        accordionContainer.innerHTML += `
            <div class="year-section">
                <details>
                    <summary>
                        <span>${titre}</span>
                        <span style="font-size: 12px; font-weight: 600; background: var(--line, #e2e8f0); color: var(--text-dim); padding: 3px 10px; border-radius: 12px;">
                            ${count} agent${count > 1 ? 's' : ''} ▼
                        </span>
                    </summary>
                    <div class="user-list">
                        ${listHTML}
                    </div>
                </details>
            </div>
        `;
    });

    const alertsContainer = document.getElementById('alerts-container');
    if (alertsContainer) {
        alertsContainer.innerHTML = "";
        if (alertUsers.length === 0) {
            alertsContainer.innerHTML = `<div style="font-size: 13px; color: var(--text-faint); padding: 10px;">Aucun utilisateur inactif depuis plus de ${sigNum('inactiveMonths')} mois.</div>`;
        } else {
            alertUsers.sort((a, b) => a.lastloginDate - b.lastloginDate);
            
            const listAlertHTML = alertUsers.map(u => genererCarteUtilisateur(u, true)).join('');
            alertsContainer.innerHTML = listAlertHTML;
        }
    }
}