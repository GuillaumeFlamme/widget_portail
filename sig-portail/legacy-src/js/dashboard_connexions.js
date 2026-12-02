/* ============================================================
   FICHIER : dashboard_connexions.js
============================================================ */

let connexionsChartInstance = null;

async function initConnexionsDashboard() {
    const note = document.getElementById("connexions-source-note");
    if (note) note.textContent = "Chargement des connexions…";
    const kpi = document.getElementById("kpi-connexions-container");
    try {
        const res = await sigCollecterConnexions();
        if (note) note.textContent = res.note;
        renderConnexionsKPI(res.serie);
        renderConnexionsChart(res.serie);
    } catch (error) {
        console.error("Erreur lors de la requête des connexions :", error);
        if (note) note.innerHTML = `<span style="color:#ef4444;">Erreur : ${error.message || error}</span>`;
        if (kpi) kpi.innerHTML = "";
        if (connexionsChartInstance) { connexionsChartInstance.destroy(); connexionsChartInstance = null; }
    }
}

function renderConnexionsKPI(data) {
    const kpiContainer = document.getElementById('kpi-connexions-container');
    if (!kpiContainer) return;

    const totalDays = data.length;
    let totalConnexions = 0;
    let maxConnexions = 0;

    data.forEach(item => {
        totalConnexions += item.count;
        if (item.count > maxConnexions) {
            maxConnexions = item.count;
        }
    });

    const avgConnexions = totalDays > 0 ? Math.round(totalConnexions / totalDays) : 0;
    const cardStyle = "flex: 1; min-width: 180px; background-color: rgba(240, 242, 245, 0.85); border: 1px solid rgba(0,0,0,0.08); border-radius: 8px; padding: 16px 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.02); display: flex; flex-direction: column; justify-content: center;";
    const titleStyle = "font-size: 11px; font-weight: 700; text-transform: uppercase; color: #4b5563; margin-bottom: 8px; letter-spacing: 0.5px;";
    const valueStyle = "font-size: 28px; font-weight: 600; color: #111827; line-height: 1;";
kpiContainer.innerHTML = `
        <div style="display: flex; gap: 20px; width: 100%;">
            <div style="${cardStyle} border-left: 4px solid #062151;">
                <div style="${titleStyle}">Total Connexions</div>
                <div style="${valueStyle}">${totalConnexions}</div>
            </div>
            <div style="${cardStyle} border-left: 4px solid #193c7d;">
                <div style="${titleStyle}">Moyenne Journalière</div>
                <div style="${valueStyle}">${avgConnexions}</div>
            </div>
            <div style="${cardStyle} border-left: 4px solid #528eff;">
                <div style="${titleStyle}">Pic de Connexion</div>
                <div style="${valueStyle}">${maxConnexions}</div>
            </div>
            <div style="${cardStyle} border-left: 4px solid #528eff;">
                <div style="${titleStyle}">Jours analysés</div>
                <div style="${valueStyle}">${totalDays}</div>
            </div>
        </div>
    `;
}

function renderConnexionsChart(data) {
    const canvas = document.getElementById('connexionsChart');
    if (!canvas) return;
    const labels = data.map(item => item.dateLabel);
    const counts = data.map(item => item.count);
    if (connexionsChartInstance) {
        connexionsChartInstance.destroy();
    }

    const ctx = canvas.getContext('2d');

    connexionsChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Nombre de connexions',
                data: counts,
                borderColor: '#0f766e',
                backgroundColor: 'rgba(15, 118, 110, 0.1)',
                borderWidth: 2,
                pointBackgroundColor: '#ffffff',
                pointBorderColor: '#0f766e',
                pointBorderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 6,
                fill: true,
                tension: 0.3 
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    backgroundColor: 'rgba(0,0,0,0.8)',
                    titleFont: { family: 'sans-serif', size: 13 },
                    bodyFont: { family: 'sans-serif', size: 14, weight: 'bold' },
                    padding: 10,
                    displayColors: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)',
                        drawBorder: false
                    },
                    ticks: {
                        precision: 0, 
                        color: '#64748b'
                    }
                },
                x: {
                    grid: {
                        display: false,
                        drawBorder: false
                    },
                    ticks: {
                        color: '#64748b',
                        maxRotation: 45,
                        minRotation: 0
                    }
                }
            }
        }
    });
}
