/**
 * Chargement des bibliothèques externes et du code d'origine.
 * Pensé pour que plusieurs widgets SIG puissent cohabiter dans la même page ExB :
 *  - chaque bibliothèque (CDN) n'est chargée qu'une fois par page ;
 *  - les scripts « partagés » (runtime, common) ne sont exécutés qu'une fois par page ;
 *  - les autres scripts sont exécutés une fois par widget.
 */
const FONTS =
  'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Inter:wght@400;500;600&display=swap'

const w = window as any

function loadScript (url: string): Promise<void> {
  w.__sigScriptPromises = w.__sigScriptPromises || {}
  if (w.__sigScriptPromises[url]) return w.__sigScriptPromises[url]
  const p = new Promise<void>((resolve, reject) => {
    const el = document.createElement('script')
    el.src = url
    el.async = false
    el.onload = () => resolve()
    el.onerror = () => { delete w.__sigScriptPromises[url]; reject(new Error(`Impossible de charger ${url}`)) }
    document.head.appendChild(el)
  })
  w.__sigScriptPromises[url] = p
  return p
}

/**
 * Les bundles UMD (arcgis-rest, Chart.js, jsPDF…) détectent le chargeur AMD (Dojo) de
 * l'API JS ArcGIS présent dans Experience Builder et ne créent alors PAS leur variable
 * globale. On masque donc `define` le temps du chargement.
 * Compteur partagé (window) : deux widgets qui chargent en même temps ne perdent pas `define`.
 */
function maskDefine (): void {
  const m = (w.__sigDefineMask = w.__sigDefineMask || { depth: 0, saved: undefined })
  if (m.depth === 0) { m.saved = w.define; w.define = undefined }
  m.depth++
}
function unmaskDefine (): void {
  const m = w.__sigDefineMask
  m.depth--
  if (m.depth === 0) w.define = m.saved
}

export async function ensureLibs (urls: string[], requiredGlobal?: string): Promise<void> {
  maskDefine()
  try {
    for (const url of urls) {
      await loadScript(url)
    }
  } finally {
    unmaskDefine()
  }
  if (requiredGlobal && !w[requiredGlobal]) {
    throw new Error(`${requiredGlobal} non chargé (réseau / CDN bloqué ?)`)
  }
}

export function ensureFonts (): void {
  if (document.getElementById('sig-widget-fonts')) return
  const link = document.createElement('link')
  link.id = 'sig-widget-fonts'
  link.rel = 'stylesheet'
  link.href = FONTS
  document.head.appendChild(link)
}

export function ensureStyle (id: string, css: string): void {
  let el = document.getElementById(id) as HTMLStyleElement | null
  if (!el) {
    el = document.createElement('style')
    el.id = id
    document.head.appendChild(el)
  }
  if (el.textContent !== css) el.textContent = css
}

/**
 * Exécute le code d'origine comme <script> classique (portée globale, comme dans la page autonome).
 * - script « shared » : une seule fois par page (peu importe le widget) ;
 * - sinon : une seule fois par widget.
 */
export function runLegacyScripts (
  widgetKey: string,
  scripts: Array<{ name: string, shared: boolean, code: string }>
): void {
  w.__sigLoadedScripts = w.__sigLoadedScripts || {}
  for (const s of scripts) {
    const key = s.shared ? `shared:${s.name}` : `${widgetKey}:${s.name}`
    if (w.__sigLoadedScripts[key]) continue
    w.__sigLoadedScripts[key] = true
    w.__sigCurrentWidget = widgetKey // permet à sigReady() de ranger les fonctions d'init par widget
    const el = document.createElement('script')
    el.setAttribute('data-sig-legacy', `${widgetKey}/${s.name}`)
    el.text = `${s.code}\n//# sourceURL=sig-legacy/${widgetKey}/${s.name}`
    document.head.appendChild(el)
  }
  w.__sigCurrentWidget = undefined
}
