/* ============================================================
   00 — RUNTIME EXPERIENCE BUILDER (partagé par les widgets SIG)
   Fichier identique dans sig-projets et sig-portail : il n'est exécuté
   qu'une fois par page, quel que soit le nombre de widgets SIG chargés.
============================================================ */
// Fonctions à exécuter à chaque (re)montage d'UN widget : remplace DOMContentLoaded.
// Rangées par widget (window.__sigCurrentWidget est posé par le loader pendant l'exécution des scripts).
window.__sigReady = window.__sigReady || {};
function sigReady(fn) {
  const k = window.__sigCurrentWidget || "default";
  (window.__sigReady[k] = window.__sigReady[k] || []).push(fn);
}
