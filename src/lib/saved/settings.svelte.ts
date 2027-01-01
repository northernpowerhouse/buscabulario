import { setUiLang, ui, type UiLang } from '../i18n.svelte'
import type { Region } from '../meanings'
import type { Direction } from '../sources/types'
import { db, type Setting } from './db'

function initialDirection(): Direction {
  const saved = localStorage.getItem('direction')
  if (saved === 'es-en' || saved === 'en-es') return saved
  return ui.lang === 'es' ? 'en-es' : 'es-en'
}

export const settings = $state({ direction: initialDirection(), autoStudy: false, region: 'peninsular' as Region })

const put = (id: Setting['id'], value: Setting['value']) => db.settings.put({ id, value, updatedAt: Date.now() })

// localStorage is kept as a copy so the first screen is right before the database has opened.
export function saveUiLang(lang: UiLang) {
  setUiLang(lang)
  void put('uiLang', lang)
}

export function saveDirection(direction: Direction) {
  settings.direction = direction
  localStorage.setItem('direction', direction)
  void put('direction', direction)
}

export function saveAutoStudy(on: boolean) {
  settings.autoStudy = on
  void put('autoStudy', on)
}

export function saveRegion(region: Region) {
  settings.region = region
  void put('region', region)
}

export async function loadSettings() {
  for (const { id, value } of await db.settings.toArray()) {
    if (id === 'uiLang') setUiLang(value as UiLang)
    else if (id === 'direction') {
      settings.direction = value as Direction
      localStorage.setItem('direction', settings.direction)
    } else if (id === 'autoStudy') settings.autoStudy = value as boolean
    else if (id === 'region') settings.region = value as Region
  }
}
