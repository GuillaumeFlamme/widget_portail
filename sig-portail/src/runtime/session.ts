import { SessionManager } from 'jimu-core'

/** Récupère la session portail de l'application ExB. */
export function getExbSession (portalUrl: string): any {
  const sm: any = SessionManager.getInstance()
  return sm.getMainSession?.() || sm.getSessionByUrl?.(portalUrl) || null
}

/**
 * Adaptateur : le code d'origine attend l'objet `sessionArcgis` d'arcgis-rest-js
 * (.token, .username, .getToken). On l'expose en s'appuyant sur la session ExB,
 * donc le jeton reste toujours à jour (renouvelé par ExB).
 */
export function makeLegacySession (s: any, portalRestUrl: string) {
  return {
    portal: portalRestUrl,
    get username (): string { return s.username },
    get token (): string { return s.token },
    canRefresh: false,
    getToken: async (url?: string): Promise<string> => {
      if (typeof s.getToken === 'function') {
        try { return await s.getToken(url) } catch (e) { /* retombe sur le jeton principal */ }
      }
      return s.token
    },
    refreshCredentials: async () => undefined
  }
}
