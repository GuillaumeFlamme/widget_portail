async function initGroupsDashboard() {
    const container = document.getElementById('groups-mosaic-container');
    try {
        const res = await sigFetchGroupsDetail();
        const groups = res.data;
        renderGroupesKPI(groups);
        renderGroupesMosaic(groups);
        sigAfficherSource("groups-source-note", res.source, res.journal, groups.length === 0);
    } catch (error) {
        console.error("Erreur lors de la requête des groupes :", error);
        renderGroupesKPI([]);
        if (container) container.innerHTML = `<div style="color:var(--danger); text-align:center; padding: 20px;">Erreur API : ${error.message || error}</div>`;
    }
}

function renderGroupesKPI(groups) {
    const kpiContainer = document.getElementById('kpi-groupes-container');
    if (!kpiContainer) return;
    const totalGroups = groups.length;
    const publicGroups = groups.filter(g => g.access === 'public').length;
    const orgGroups = groups.filter(g => g.access === 'org').length;
    const privateGroups = groups.filter(g => g.access === 'private').length;
    const protectedGroups = groups.filter(g => g.protected === true).length;
    kpiContainer.style.display = 'grid';
    kpiContainer.style.gridTemplateColumns = 'repeat(auto-fit, minmax(150px, 1fr))';
    kpiContainer.style.gap = '16px';
	
	
	const cardStyle = "flex: 1; min-width: 180px; background-color: rgba(240, 242, 245, 0.85); border: 1px solid rgba(0,0,0,0.08); border-radius: 8px; padding: 16px 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.02); display: flex; flex-direction: column; justify-content: center;";
    const titleStyle = "font-size: 11px; font-weight: 700; text-transform: uppercase; color: #4b5563; margin-bottom: 8px; letter-spacing: 0.5px;";
    const valueStyle = "font-size: 28px; font-weight: 600; color: #111827; line-height: 1;";
	
    kpiContainer.innerHTML = `
		<div style="${cardStyle} border-left: 4px solid #062151;">
            <div style="${titleStyle}">Total groupes</div>
            <div style="${valueStyle}">${totalGroups}</div>
        </div>
        <div style="${cardStyle} border-left: 4px solid #193c7d;">
            <div style="${titleStyle}">Groupe Public</div>
            <div style="${valueStyle}">${publicGroups}</div>
        </div>
		<div style="${cardStyle} border-left: 4px solid #528eff;">
            <div style="${titleStyle}">Groupe Organisation</div>
            <div style="${valueStyle}">${orgGroups}</div>
        </div>
		<div style="${cardStyle} border-left: 4px solid #528eff;">
            <div style="${titleStyle}">Groupe Privé</div>
            <div style="${valueStyle}">${privateGroups}</div>
        </div>
        <div style="${cardStyle} border-left: 4px solid #2c58a8;">
            <div style="${titleStyle}">Groupe Protégé</div>
            <div style="${valueStyle}">${protectedGroups}</div>
        </div>
    `;
}

function renderGroupesMosaic(groups) {
    const container = document.getElementById('groups-mosaic-container');
    if (!container) return;

    if (groups.length === 0) {
        container.innerHTML = '<div style="padding: 20px; color: var(--text-faint); text-align: center; grid-column: 1 / -1;">Aucun groupe trouvé sur ce portail.</div>';
        return;
    }

    container.innerHTML = ''; 
    container.style.display = 'grid';
    container.style.gridTemplateColumns = 'repeat(auto-fill, minmax(300px, 1fr))';
    container.style.gap = '20px';

    groups.forEach(group => {
        const card = document.createElement('div');
        card.className = 'panel group-card'; 
        card.style.cssText = 'padding: 20px; display: flex; flex-direction: column; cursor: pointer; transition: transform 0.2s ease, box-shadow 0.2s ease; background: rgba(255, 255, 255, 0.6);';
        card.onmouseover = () => { 
            card.style.transform = 'translateY(-2px)'; 
            card.style.boxShadow = '0 6px 16px rgba(15, 118, 110, 0.08)'; 
            card.style.background = '#ffffff'; 
        };
        card.onmouseout = () => { 
            card.style.transform = 'none'; 
            card.style.boxShadow = 'none'; 
            card.style.background = 'rgba(255, 255, 255, 0.6)'; 
        };
        const header = document.createElement('div');
        header.style.cssText = 'display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; gap: 10px;';

        const titleWrap = document.createElement('div');
        const title = document.createElement('h3');
        title.style.cssText = 'margin: 0; font-size: 15px; font-family: var(--font-display); color: var(--text); word-break: break-word;';
        title.textContent = group.title || 'Groupe sans titre';

        const owner = document.createElement('div');
        owner.style.cssText = 'font-size: 11.5px; color: var(--text-dim); margin-top: 4px; font-family: var(--font-mono);';
        owner.textContent = `Propriétaire: ${group.owner}`;

        const btnDetail = document.createElement('button');
        btnDetail.type = 'button';
        btnDetail.className = 'sig-detail-btn';
        btnDetail.setAttribute('data-sig-group', group.id);
        btnDetail.textContent = 'Fiche du groupe';

        titleWrap.appendChild(title);
        titleWrap.appendChild(owner);
        titleWrap.appendChild(btnDetail);
        const badgeColor = group.access === 'public' ? '#10b981' : (group.access === 'org' ? '#f59e0b' : '#ef4444');
        const badgeBg = group.access === 'public' ? 'rgba(16, 185, 129, 0.1)' : (group.access === 'org' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(239, 68, 68, 0.1)');
        
        const badge = document.createElement('span');
        badge.style.cssText = `font-size: 9px; padding: 4px 8px; border-radius: 12px; background: ${badgeBg}; color: ${badgeColor}; font-weight: bold; text-transform: uppercase; white-space: nowrap; margin-top: 2px; border: 1px solid ${badgeColor}40;`;
        badge.textContent = group.access;

        header.appendChild(titleWrap);
        header.appendChild(badge);
        const desc = document.createElement('div');
        desc.style.cssText = 'font-size: 13px; color: var(--text-dim); flex-grow: 1; margin-bottom: 16px; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.4;';
        desc.innerHTML = group.snippet || '<em>Aucune description fournie.</em>';
        const toggleBtn = document.createElement('div');
        toggleBtn.className = 'group-toggle-btn';
        toggleBtn.style.cssText = 'display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 600; color: var(--accent); user-select: none; margin-top: auto; border-top: 1px dashed var(--line); padding-top: 14px; pointer-events: none;';
        toggleBtn.innerHTML = `<span>Afficher les utilisateurs</span> <span class="toggle-icon" style="transition: transform 0.2s ease;">▼</span>`;
        const usersSection = document.createElement('div');
        usersSection.style.cssText = 'display: none; margin-top: 12px; border-top: 1px solid var(--line-soft); padding-top: 12px;';

        const usersList = document.createElement('div');
        usersList.style.cssText = 'display: flex; flex-direction: column; gap: 6px; max-height: 180px; overflow-y: auto; padding-right: 4px;';

        usersSection.appendChild(usersList);
        card.appendChild(header);
        card.appendChild(desc);
        card.appendChild(toggleBtn);
        card.appendChild(usersSection);
        container.appendChild(card);
        card.addEventListener('click', async (e) => {
            if(e.target.tagName.toLowerCase() === 'a') return;

            const isExpanded = usersSection.style.display === 'block';
            const icon = toggleBtn.querySelector('.toggle-icon');
            const textSpan = toggleBtn.querySelector('span:first-child');

            if (!isExpanded) {
                document.querySelectorAll('.group-toggle-btn .toggle-icon').forEach(i => i.style.transform = 'rotate(0deg)');
                document.querySelectorAll('.group-toggle-btn span:first-child').forEach(s => s.textContent = 'Afficher les utilisateurs');
                document.querySelectorAll('.group-card > div:last-child').forEach(sec => sec.style.display = 'none');
                usersSection.style.display = 'block';
                icon.style.transform = 'rotate(180deg)';
                textSpan.textContent = 'Masquer les utilisateurs';
                if (usersList.innerHTML === '') {
                    usersList.innerHTML = '<div style="font-size: 12px; color: var(--text-faint); text-align: center; padding: 10px;">Recherche des membres en cours...</div>';
                    
                    try {
                        const m = await sigFetchGroupMembers(group.id);
                        const uData = { admins: m.admins, users: m.users };

                        usersList.innerHTML = '';

                        if (uData.admins || uData.users) {
                            const admins = uData.admins || [];
                            const standardUsers = uData.users || [];
                            const allMembers = [...admins, ...standardUsers];
                            
                            if (allMembers.length > 0) {
                                allMembers.forEach(user => {
                                    const userItem = document.createElement('div');
                                    userItem.setAttribute('data-sig-user', user);
                                    userItem.title = 'Voir la fiche complète';
                                    userItem.style.cssText = 'cursor: pointer; display: flex; align-items: center; justify-content: space-between; background: rgba(255,255,255,0.7); padding: 8px 10px; border-radius: 6px; font-size: 12.5px; color: var(--text-dim); border: 1px solid var(--line-soft);';
                                    
                                    const isAdmin = admins.includes(user);
                                    const badgeRole = isAdmin 
                                        ? '<span style="background: var(--accent); color: white; border-radius: 4px; padding: 2px 6px; font-size: 10px; font-weight: bold; letter-spacing: 0.05em;">Admin</span>' 
                                        : '<span style="background: var(--bg); border: 1px solid var(--line); color: var(--text-dim); border-radius: 4px; padding: 2px 6px; font-size: 10px; font-weight: bold; letter-spacing: 0.05em;">Membre</span>';

                                    userItem.innerHTML = `
                                        <div style="font-family: var(--font-mono); font-weight: 500;">${user}</div>
                                        <div>${badgeRole}</div>
                                    `;
                                    usersList.appendChild(userItem);
                                });
                            } else {
                                usersList.innerHTML = '<div style="font-size: 12px; color: var(--text-faint); text-align: center; padding: 10px;">Aucun utilisateur affecté à ce groupe.</div>';
                            }
                        } else {
                            usersList.innerHTML = '<div style="font-size: 12px; color: var(--text-faint); text-align: center; padding: 10px;">Aucun utilisateur trouvé.</div>';
                        }
                    } catch (err) {
                        console.error(`Erreur réseau lors de la récupération des membres (groupe ${group.id}):`, err);
                        usersList.innerHTML = '<div style="font-size: 12px; color: var(--danger); text-align: center; padding: 10px;">Erreur de communication avec le portail.</div>';
                    }
                }
            } else {
                usersSection.style.display = 'none';
                icon.style.transform = 'rotate(0deg)';
                textSpan.textContent = 'Afficher les utilisateurs';
            }
        });
    });
}
