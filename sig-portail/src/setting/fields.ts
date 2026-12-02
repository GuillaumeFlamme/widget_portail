/**
 * Liste unique des réglages du widget (éditeur Experience Builder).
 * Utilisée par le panneau de réglages ET par le widget au runtime : ajouter une ligne ici suffit.
 * Aucune information sur ton SIG n'est écrite dans le code : tout se saisit ici.
 */
export interface SettingField {
  section: string
  key: string
  label: string
  hint: string
  placeholder: string
  required: boolean
  multiline: boolean
}

export interface SettingSectionInfo {
  title: string
  intro: string
}

/** Les sections, dans l'ordre d'affichage, avec une phrase qui dit à quoi elles servent. */
export const SECTIONS: SettingSectionInfo[] = [
  {
    title: '1. Dashboard Connexions',
    intro: "Le graphique des connexions est lu dans une table de ton portail. Seul réglage à faire pour cet onglet : l'adresse de cette table."
  },
  {
    title: '2. Dashboard Utilisateurs',
    intro: 'Rien à configurer pour les onglets Groupes, Items et Rapport : ils lisent directement le portail avec ton compte.'
  },
  {
    title: '3. Avancé (facultatif)',
    intro: 'À laisser vide dans la plupart des cas.'
  }
]

export const FIELDS: SettingField[] = [
  {
    section: '1. Dashboard Connexions',
    key: 'connexionsLayerUrl',
    label: 'Adresse de la table des connexions',
    hint: "Collez l'URL de la couche (celle qui finit par …/FeatureServer/0). L'identifiant de l'item ou l'adresse de sa page fonctionnent aussi.",
    placeholder: 'https://…/FeatureServer/0',
    required: false,
    multiline: false
  },
  {
    section: '1. Dashboard Connexions',
    key: 'connexionsDateField',
    label: 'Champ « date » (facultatif)',
    hint: 'Nom du champ qui contient le jour. Vide = détecté automatiquement (ex. date_stat).',
    placeholder: 'date_stat',
    required: false,
    multiline: false
  },
  {
    section: '1. Dashboard Connexions',
    key: 'connexionsCountField',
    label: 'Champ « nombre de connexions » (facultatif)',
    hint: 'Nom du champ numérique à additionner. Vide = détecté automatiquement (ex. nb_connexions).',
    placeholder: 'nb_connexions',
    required: false,
    multiline: false
  },
  {
    section: '2. Dashboard Utilisateurs',
    key: 'inactiveMonths',
    label: 'Alerte « inactifs » : nombre de mois sans connexion',
    hint: 'Un utilisateur est signalé inactif au-delà de ce nombre de mois. Vide = 6.',
    placeholder: '6',
    required: false,
    multiline: false
  },
  {
    section: '3. Avancé (facultatif)',
    key: 'portalUrl',
    label: 'Adresse du portail',
    hint: "Vide = le portail de l'application Experience Builder est utilisé automatiquement.",
    placeholder: 'https://mon-serveur/portal',
    required: false,
    multiline: false
  },
  {
    section: '3. Avancé (facultatif)',
    key: 'brickMinWidth',
    label: 'Largeur minimale des cartes (px)',
    hint: "Plus petit = plus de cartes par ligne. Vide = 300.",
    placeholder: '300',
    required: false,
    multiline: false
  },
  {
    section: '3. Avancé (facultatif)',
    key: 'sidebarWidth',
    label: 'Largeur du menu de gauche (px)',
    hint: 'Vide = 240.',
    placeholder: '240',
    required: false,
    multiline: false
  }
]

/** Réglages transmis au code d'origine (l'affichage et l'adresse du portail sont gérés par le widget lui-même). */
export const RUNTIME_KEYS: string[] = FIELDS.filter(f => !['brickMinWidth', 'sidebarWidth', 'portalUrl'].includes(f.key)).map(f => f.key)

export const REQUIRED_KEYS: string[] = FIELDS.filter(f => f.required).map(f => f.key)
