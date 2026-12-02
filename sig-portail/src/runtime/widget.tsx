/** @jsx jsx */
import { React, jsx, type AllWidgetProps, getAppStore } from 'jimu-core'
import { loadArcGISJSAPIModules } from 'jimu-arcgis'
import { type IMConfig } from '../config'
import { LEGACY_HTML, LEGACY_CSS, LEGACY_SCRIPTS } from './legacy/legacy-bundle'
import { ensureLibs, ensureFonts, ensureStyle, runLegacyScripts } from './loader'
import { getExbSession, makeLegacySession } from './session'
import { RUNTIME_KEYS, REQUIRED_KEYS, FIELDS } from '../setting/fields'

type Status = 'loading' | 'nosession' | 'noconfig' | 'error' | 'ready'
const w = window as any

const WIDGET_KEY = 'portail'
const ROOT_ID = 'sig-portail-root'
const STYLE_ID = 'sig-portail-style'

const LIBS = [
  'https://cdn.jsdelivr.net/npm/@esri/arcgis-rest-request@4/dist/bundled/request.umd.js',
  'https://cdn.jsdelivr.net/npm/@esri/arcgis-rest-auth@4/dist/bundled/auth.umd.js',
  'https://cdn.jsdelivr.net/npm/@esri/arcgis-rest-feature-service@4/dist/bundled/feature-service.umd.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js'
]

/** Fonctions (du code d'origine) lancées une fois connecté : ouvre la vue d'accueil du portail. */
const LOADERS = ['sigPortailOuvrirVueParDefaut']

const toPx = (v: any, def: number): number => {
  const n = parseInt(String(v), 10)
  return Number.isFinite(n) && n > 0 ? n : def
}

const Widget = (props: AllWidgetProps<IMConfig>) => {
  const rootRef = React.useRef<HTMLDivElement>(null)
  const [status, setStatus] = React.useState<Status>('loading')
  const [errorMsg, setErrorMsg] = React.useState('')
  const [missing, setMissing] = React.useState<string[]>([])

  // Dimensionnement des briques / du menu (réglages) -> variables CSS
  React.useEffect(() => {
    const el = rootRef.current
    if (!el) return
    el.style.setProperty('--sig-brick-min', `${toPx(props.config?.brickMinWidth, 300)}px`)
    el.style.setProperty('--sig-sidebar-user', `${toPx(props.config?.sidebarWidth, 240)}px`)
  }, [props.config?.brickMinWidth, props.config?.sidebarWidth])

  // Responsive : la mise en page suit la largeur réelle du widget (et non celle de la fenêtre)
  React.useEffect(() => {
    const el = rootRef.current
    let ro: ResizeObserver | undefined
    if (el) {
      const apply = (width: number, height: number) => {
        el.setAttribute('data-w', width < 700 ? 'sm' : width < 1000 ? 'md' : 'lg')
        // Écran peu haut (portable 14") : mise en page resserrée (voir build-legacy.mjs)
        el.setAttribute('data-h', height < 760 ? 'sm' : 'lg')
      }
      const r0 = el.getBoundingClientRect()
      apply(r0.width, r0.height)
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(entries => { apply(entries[0].contentRect.width, entries[0].contentRect.height) })
        ro.observe(el)
      }
    }
    return () => { ro?.disconnect() }
  }, [])

  React.useEffect(() => {
    let cancelled = false

    const start = async () => {
      try {
        const root = rootRef.current
        if (!root) return

        const portalUrl: string =
          (props.config?.portalUrl as string) || (getAppStore().getState() as any).portalUrl || ''
        const portalRest = `${portalUrl.replace(/\/$/, '')}/sharing/rest`

        ensureStyle(STYLE_ID, LEGACY_CSS)
        ensureFonts()
        await ensureLibs(LIBS, 'arcgisRest')
        if (cancelled) return

        // 1) DOM d'abord (le code d'origine suppose que la page est déjà là)
        root.innerHTML = LEGACY_HTML

        // 2) Pont vers l'API JS ArcGIS d'ExB (carte WebMap) + code d'origine (une fois par page)
        w.__sigLoadModules = loadArcGISJSAPIModules
        runLegacyScripts(WIDGET_KEY, LEGACY_SCRIPTS)

        // 3) Configuration : uniquement ce qui est saisi dans les réglages du widget (éditeur ExB)
        const cfg: Record<string, string> = { portalUrl: portalRest }
        RUNTIME_KEYS.forEach(k => { cfg[k] = String((props.config as any)?.[k] ?? '') })
        w.__sigPortailLabels = Object.fromEntries(FIELDS.map(f => [f.key, f.label]))
        w.sigConfigure(cfg)

        // Champs obligatoires manquants : on l'indique clairement au lieu de lancer des requêtes vouées à l'échec
        const manquants = REQUIRED_KEYS.filter(k => !String((props.config as any)?.[k] ?? '').trim())
        if (manquants.length > 0) {
          setMissing(manquants.map(k => FIELDS.find(f => f.key === k)?.label ?? k))
          setStatus('noconfig')
          return
        }

        root.style.setProperty('--sig-bg-image', 'none')

        // 4) Équivalent des DOMContentLoaded du code d'origine (propres à ce widget)
        ;(w.__sigReady?.[WIDGET_KEY] || []).forEach((fn: () => void) => {
          try { fn() } catch (e) { console.error('[SIG Portail] init :', e) }
        })

        // 5) Session ExB -> ouvre la vue par défaut
        const exbSession = getExbSession(portalUrl)
        if (!exbSession || !exbSession.token) {
          setStatus('nosession')
          return
        }
        w.sigSetSession(makeLegacySession(exbSession, portalRest), { root, loaders: LOADERS })
        setStatus('ready')
      } catch (e: any) {
        console.error('[SIG Portail]', e)
        if (!cancelled) {
          setErrorMsg(e?.message ?? String(e))
          setStatus('error')
        }
      }
    }
    void start()

    return () => {
      cancelled = true
      if (rootRef.current) rootRef.current.innerHTML = ''
    }
  }, [props.config])

  const overlay = status === 'ready'
    ? null
    : (
      <div style={{
        position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: '#f5f7f8', color: status === 'error' ? '#db2777' : '#475569',
        fontFamily: 'Inter, sans-serif', fontSize: 14, textAlign: 'center', padding: 24, zIndex: 5
      }}>
        {status === 'loading' && 'Chargement des statistiques du portail…'}
        {status === 'noconfig' && `Réglages incomplets (éditeur Experience Builder) : ${missing.join(' ; ')}`}
        {status === 'nosession' && 'Connexion au portail requise : connectez-vous à ArcGIS Enterprise puis rechargez l\'application.'}
        {status === 'error' && `Erreur de chargement : ${errorMsg}`}
      </div>
      )

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div ref={rootRef} id={ROOT_ID} className="sig-root" />
      {overlay}
    </div>
  )
}

export default Widget
