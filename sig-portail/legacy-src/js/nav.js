/* ============================================================
   NAVIGATION — SIG Portail
   Thème bleu Portail + bascule de vue + chargement des données de chaque vue.
   (Tout est limité à la racine du widget : aucun effet sur un autre widget.)
============================================================ */
// Appelée par le widget une fois la session ExB reçue : ouvre la vue d'accueil du portail
function sigPortailOuvrirVueParDefaut() {
  const btn = sigPortailRoot().querySelector('.nav-item[data-view="drone"]');
  if (btn) btn.click();
}

sigReady(() => {
  const root = sigPortailRoot();

  // Thème "Portail SIG" (avant : appliqué quand on cliquait sur l'onglet Portail)
  root.classList.add("theme-portail");
  const sidebar = root.querySelector(".sidebar");
  if (sidebar) {
    sidebar.style.backgroundColor = "#007ac2";
    sidebar.style.borderColor = "#00619b";
  }

  const navItems = root.querySelectorAll(".nav-item[data-view]");
  const views = root.querySelectorAll(".view");

  navItems.forEach(btn => {
    btn.addEventListener("click", () => {
      navItems.forEach(b => b.classList.remove("active"));
      views.forEach(v => v.classList.remove("active"));

      btn.classList.add("active");
      const viewId = btn.dataset.view;
      const vueCible = root.querySelector("#view-" + viewId);
      if (vueCible) vueCible.classList.add("active");
      try {
        if (viewId === "groupes" && typeof initGroupsDashboard === "function") initGroupsDashboard();
        if (viewId === "connexions" && typeof initConnexionsDashboard === "function") initConnexionsDashboard();
        // "drone" (stats users), "items" et "export" ont leur propre écouteur dans dashboard_*.js
      } catch (err) {
        console.error("Erreur lors du chargement de l'onglet : " + viewId, err);
      }
    });
  });
});
