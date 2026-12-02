#!/usr/bin/env node
/**
 * build-legacy.mjs
 * Transforme legacy-src/ (HTML + CSS + JS) en un module TypeScript importable
 * par le widget : src/runtime/legacy/legacy-bundle.ts
 *
 * Usage (depuis le dossier du widget) :   node tools/build-legacy.mjs
 * A relancer après chaque modification des fichiers de legacy-src/.
 * L'ordre d'exécution des scripts est défini dans legacy-src/scripts.json.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'legacy-src')
const out = path.join(root, 'src/runtime/legacy/legacy-bundle.ts')
const SCOPE = '.sig-root'

/* ---------- Scoping CSS : tout est préfixé par .sig-root ---------- */
function splitTopLevel (str, sep) {
  const parts = []; let depth = 0; let cur = ''
  for (const ch of str) {
    if (ch === '(' || ch === '[') depth++
    if (ch === ')' || ch === ']') depth--
    if (ch === sep && depth === 0) { parts.push(cur); cur = '' } else cur += ch
  }
  parts.push(cur)
  return parts
}
function scopeSelector (sel) {
  sel = sel.trim()
  if (!sel) return sel
  if (sel === ':root') return SCOPE
  if (sel === '*') return `${SCOPE} *`
  const m = sel.match(/^(html|body)(?![\w-])(.*)$/s)
  if (m) return SCOPE + m[2]
  return `${SCOPE} ${sel}`
}
function scopeCss (css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '')
  let i = 0; let result = ''
  while (i < css.length) {
    const open = css.indexOf('{', i)
    if (open === -1) { result += css.slice(i); break }
    const prelude = css.slice(i, open).trim()
    let depth = 1; let j = open + 1; let quote = null
    while (j < css.length && depth > 0) {
      const c = css[j]
      if (quote) { if (c === quote && css[j - 1] !== '\\') quote = null } else if (c === '"' || c === "'") quote = c
      else if (c === '{') depth++
      else if (c === '}') depth--
      j++
    }
    const body = css.slice(open + 1, j - 1)
    if (/^@(media|supports|container|layer)/.test(prelude)) {
      result += `${prelude}{${scopeCss(body)}}\n`
    } else if (prelude.startsWith('@')) {
      result += `${prelude}{${body}}\n` // @keyframes, @font-face…
    } else {
      const sels = splitTopLevel(prelude, ',').map(scopeSelector).join(',\n')
      result += `${sels}{${body}}\n`
    }
    i = j
  }
  return result
}

/* ---------- Assemblage ---------- */
const read = (p) => fs.readFileSync(p, 'utf8')
const html = read(path.join(src, 'index.fragment.html'))
const cssBase = scopeCss(read(path.join(src, 'style.css')))
const cssOverride = `
/* --- adaptation widget Experience Builder --- */
.sig-root{height:100%;max-height:100%;width:100%;overflow:hidden;position:relative;isolation:isolate;margin:0;background:var(--bg);color:var(--text);font-family:var(--font-body);-webkit-font-smoothing:antialiased;box-sizing:border-box}
.sig-root .app{height:100%;max-height:100%}
.sig-root::before{position:absolute;z-index:-1}
.sig-root button,.sig-root input,.sig-root select,.sig-root textarea{font-family:inherit}

/* --- responsive : la mise en page suit la largeur du WIDGET (attribut data-w posé par le widget : sm < 700 px, md < 1000 px, lg au-delà) --- */
.sig-root{--sig-brick-min:300px;--sig-sidebar-w:var(--sig-sidebar-user,240px);--sig-pad-y:40px;--sig-pad-x:48px}
.sig-root .app{grid-template-columns:var(--sig-sidebar-w) minmax(0,1fr)}
.sig-root .sidebar{min-width:0}
.sig-root .main{padding:var(--sig-pad-y) var(--sig-pad-x);min-width:0;min-height:0}
.sig-root .view-header{flex-wrap:wrap}
.sig-root .sig-bricks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(var(--sig-brick-min),100%),1fr));gap:24px}
.sig-root .sig-bricks>*{min-width:0}
.sig-root .sig-bricks.sig-bricks-sm{grid-template-columns:repeat(auto-fit,minmax(min(calc(var(--sig-brick-min) * 0.75),100%),1fr))}
.sig-root .dashboard-users-layout,.sig-root .clients-grid{grid-template-columns:repeat(auto-fit,minmax(min(var(--sig-brick-min),100%),1fr))}
.sig-root[data-w="md"]{--sig-sidebar-w:min(var(--sig-sidebar-user,240px),210px);--sig-pad-y:28px;--sig-pad-x:28px}
.sig-root[data-w="md"] .demandeur-grid{grid-template-columns:repeat(2,1fr)}
.sig-root[data-w="sm"]{--sig-pad-y:16px;--sig-pad-x:14px}
.sig-root[data-w="sm"] .app{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
.sig-root[data-w="sm"] .sidebar{height:auto;flex-direction:row;align-items:center;gap:12px;padding:10px 12px;border-right:0;overflow-x:auto;overflow-y:hidden}
.sig-root[data-w="sm"] .sidebar .brand,.sig-root[data-w="sm"] .sidebar .sidebar-footer,.sig-root[data-w="sm"] .sidebar .nav-label{display:none}
.sig-root[data-w="sm"] .sidebar>div[id^="menu-"]{flex-direction:row!important;gap:8px!important;overflow:visible!important;flex:0 0 auto!important}
.sig-root[data-w="sm"] .sidebar .nav{flex-direction:row;gap:4px;flex:0 0 auto}
.sig-root[data-w="sm"] .sidebar .nav-item{white-space:nowrap;flex:0 0 auto}
.sig-root[data-w="sm"] .stats-row,.sig-root[data-w="sm"] .form-grid,.sig-root[data-w="sm"] .demandeur-grid{grid-template-columns:1fr}

/* --- ascenseurs : la vue active défile elle-même (avant : overflow:hidden => formulaires coupés sur un écran de portable) --- */
.sig-root .app{grid-template-rows:minmax(0,1fr)}
.sig-root .main{min-height:0;min-width:0}
.sig-root .view.active{min-height:0;overflow-x:hidden;overflow-y:auto;padding-right:6px;scrollbar-width:thin;scrollbar-color:var(--accent) transparent}
.sig-root .view.active>*{flex-shrink:0}
.sig-root .view.active .panel,.sig-root .view.active [id^="sub-page"]{flex-shrink:0!important;min-height:min-content}
.sig-root .view.active .panel>*,.sig-root .view.active [id^="sub-page"]>*{flex-shrink:0!important}
/* tableaux / listes à défilement interne : jamais écrasés sous ~280 px (sinon on défile la vue entière) */
.sig-root .view.active .table-wrap{flex:1 0 280px!important}
.sig-root .view.active #alerte-list-container,.sig-root .view.active [style*="flex: 1"][style*="overflow-y: auto"],.sig-root .view.active [style*="flex:1"][style*="overflow-y:auto"]{flex:1 0 260px!important}
.sig-root .view.active::-webkit-scrollbar{width:8px}
.sig-root .view.active::-webkit-scrollbar-thumb{background:var(--text-faint);border-radius:4px}
.sig-root .sidebar>div[id^="menu-"]{min-height:0;overflow-y:auto;scrollbar-width:thin}
.sig-root .table-wrap{max-width:100%;overflow-x:auto}

/* --- écrans peu hauts (portable 14" : widget < 760 px de haut) : tout est resserré (attribut data-h posé par le widget) --- */
.sig-root[data-h="sm"]{--sig-pad-y:18px}
.sig-root[data-h="sm"] .sidebar{padding:16px 14px;gap:16px}
.sig-root[data-h="sm"] .sidebar .brand .brand-sub{display:none}
.sig-root[data-h="sm"] .sidebar>div[id^="menu-"]{gap:16px!important}
.sig-root[data-h="sm"] .sidebar .nav-label{margin-bottom:4px}
.sig-root[data-h="sm"] .nav-item{padding:7px 10px;font-size:13px}
.sig-root[data-h="sm"] .sidebar-footer{padding-top:10px}
.sig-root[data-h="sm"] .view-header{margin-bottom:16px}
.sig-root[data-h="sm"] .view-title{font-size:22px}
.sig-root[data-h="sm"] .view-desc{margin-top:2px}
.sig-root[data-h="sm"] .panel{padding:18px}
.sig-root[data-h="sm"] .form-grid{gap:14px}

/* --- fiches détail en mode étroit --- */
.sig-root[data-w="sm"] .sig-modal-overlay{padding:0}
.sig-root[data-w="sm"] .sig-modal{border-radius:0;height:100%}
.sig-root[data-w="sm"] .sig-kv{grid-template-columns:1fr;gap:2px 0}
.sig-root[data-w="sm"] .sig-k{margin-top:8px}
`

/* ---------- Minification (évite l'avertissement webpack « asset size limit ») ----------
   Utilise terser s'il est installé (npm i -D terser dans le dossier du widget) ; sinon code non minifié.
   Les noms globaux (fonctions appelées entre fichiers ou par onclick="…") ne sont jamais renommés. */
let terser = null
try { terser = await import('terser') } catch (e) { console.warn('terser absent : scripts non minifiés (npm i -D terser pour réduire le bundle)') }
const minify = async (code, name) => {
  if (!terser) return code
  const r = await terser.minify(code, { compress: true, mangle: { toplevel: false }, format: { comments: false } })
  if (!r.code) throw new Error(`Minification impossible : ${name}`)
  return r.code
}

const minCss = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*([{}:;,>])\s*/g, '$1').replace(/;}/g, '}').replace(/\s+/g, ' ').trim()

const manifest = JSON.parse(read(path.join(src, 'scripts.json')))
const scripts = await Promise.all(manifest.map(async ({ name, shared }) => {
  const f = path.join(src, 'js', `${name}.js`)
  if (!fs.existsSync(f)) throw new Error(`Fichier manquant : ${f}`)
  return { name: `${name}.js`, shared: !!shared, code: await minify(read(f), name) }
}))

const ts = `/* eslint-disable */
// FICHIER GÉNÉRÉ par tools/build-legacy.mjs — ne pas modifier à la main.
// Sources : legacy-src/ (index.fragment.html, style.css, js/*.js, scripts.json)

export const LEGACY_HTML: string = ${JSON.stringify(html)}

export const LEGACY_CSS: string = ${JSON.stringify(minCss(cssBase + cssOverride))}

export const LEGACY_SCRIPTS: Array<{ name: string, shared: boolean, code: string }> = ${JSON.stringify(scripts, null, 1)}
`
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, ts)
console.log(`OK → ${path.relative(root, out)}  (${(ts.length / 1024).toFixed(0)} Ko, ${scripts.length} scripts)`)
