import { SYSTEM_FONT } from './text.ts'

export const FONT_CATEGORIES = [
  'sans',
  'serif',
  'handwriting',
  'mono',
  'display',
] as const
export type FontCategory = (typeof FONT_CATEGORIES)[number]

export type CatalogFont = { id: string; label: string; category: FontCategory }

const family = (
  category: FontCategory,
  fonts: Readonly<Record<string, string>>
): CatalogFont[] =>
  Object.entries(fonts).map(([id, label]) => ({ id, label, category }))

export const FONT_CATALOG: readonly CatalogFont[] = [
  ...family('sans', {
    [SYSTEM_FONT]: 'System',
    'Poppins-Bold': 'Poppins',
    'Barlow-Bold': 'Barlow',
    'Kanit-Bold': 'Kanit',
    'TitilliumWeb-Bold': 'Titillium Web',
    'ArchivoBlack-Regular': 'Archivo Black',
    'FjallaOne-Regular': 'Fjalla One',
    'ABeeZee-Regular': 'ABeeZee',
    'PaytoneOne-Regular': 'Paytone One',
  }),
  ...family('serif', {
    'AbrilFatface-Regular': 'Abril Fatface',
    'DMSerifDisplay-Regular': 'DM Serif Display',
    'CrimsonText-Bold': 'Crimson Text',
    'Arvo-Bold': 'Arvo',
    'PlayfairDisplaySC-Bold': 'Playfair Display SC',
    'AlfaSlabOne-Regular': 'Alfa Slab One',
  }),
  ...family('handwriting', {
    'Pacifico-Regular': 'Pacifico',
    'Lobster-Regular': 'Lobster',
    'PermanentMarker-Regular': 'Permanent Marker',
    'Sacramento-Regular': 'Sacramento',
    'Satisfy-Regular': 'Satisfy',
    'KaushanScript-Regular': 'Kaushan Script',
    'IndieFlower-Regular': 'Indie Flower',
    'AmaticSC-Bold': 'Amatic SC',
    'PatrickHand-Regular': 'Patrick Hand',
    'Cookie-Regular': 'Cookie',
    'Yellowtail-Regular': 'Yellowtail',
  }),
  ...family('mono', {
    'SpaceMono-Bold': 'Space Mono',
    'CourierPrime-Bold': 'Courier Prime',
    'IBMPlexMono-Bold': 'IBM Plex Mono',
    'ShareTechMono-Regular': 'Share Tech Mono',
    'SpecialElite-Regular': 'Special Elite',
    'VT323-Regular': 'VT323',
  }),
  ...family('display', {
    'Anton-Regular': 'Anton',
    'BebasNeue-Regular': 'Bebas Neue',
    'Righteous-Regular': 'Righteous',
    'Bangers-Regular': 'Bangers',
    'LuckiestGuy-Regular': 'Luckiest Guy',
    TitanOne: 'Titan One',
    'RussoOne-Regular': 'Russo One',
    'Monoton-Regular': 'Monoton',
    'PressStart2P-Regular': 'Press Start 2P',
    'Bungee-Regular': 'Bungee',
    'Shrikhand-Regular': 'Shrikhand',
    'BlackOpsOne-Regular': 'Black Ops One',
    'Staatliches-Regular': 'Staatliches',
  }),
]

export const matchesSearch = (label: string, query: string) =>
  searchable(label).includes(searchable(query))

const searchable = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '')
