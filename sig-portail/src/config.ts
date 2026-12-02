import { type ImmutableObject } from 'seamless-immutable'

/** Tous les réglages sont des chaînes saisies dans l'éditeur Experience Builder. */
export interface Config {
  connexionsLayerUrl?: string
  connexionsDateField?: string
  connexionsCountField?: string
  inactiveMonths?: string
  portalUrl?: string
  brickMinWidth?: string
  sidebarWidth?: string
}

export type IMConfig = ImmutableObject<Config>
