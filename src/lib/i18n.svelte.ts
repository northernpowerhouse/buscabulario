export type UiLang = 'en' | 'es'

const en = {
  appName: 'Buscabulario',
  tabLookup: 'Look up',
  tabWords: 'Words',
  tabStudy: 'Study',
  searchLabel: 'Word to look up',
  searchPlaceholderEs: 'Spanish word…',
  searchPlaceholderEn: 'English word…',
  search: 'Search',
  dirEsEn: 'Spanish → English',
  dirEnEs: 'English → Spanish',
  switchDirection: 'Switch direction',
  interfaceLanguage: 'Interface language',
  loading: 'Looking up…',
  loadError: 'Couldn’t load the dictionary. Check your connection and try again.',
  notFound: 'No results for “{q}”.',
  notFoundHint: 'Check the spelling, try the other direction, or look it up in WordReference.',
  openWordReference: 'Open in WordReference',
  formOf: 'From “{form}”: {label}',
  moreMeanings: 'Show {n} more meanings',
  examples: 'Examples',
  translations: 'Translations',
  from: 'From',
  sentenceBy: 'Sentence by {a}, translation by {b}',
  starLabel: 'Study “{word}”',
  noTranslation: 'No translation yet',
  translationLabel: 'Translation',
  typeTranslation: 'Type your own translation',
  noteLabel: 'Note',
  chooseMeaning: 'Choose meanings from the dictionary',
  meaningsToLearn: 'Meanings to learn',
  meaningsHint: 'Each one gives its own flashcards once the word is starred.',
  descriptionLabel: 'Which use (shown on the card)',
  removeMeaning: 'Don’t learn this one',
  addOwnMeaning: 'Add my own meaning',
  history: 'Looked up {count}× since {first}',
  delete: 'Delete',
  confirmDelete: 'Delete “{word}”?',
  show: 'Show',
  allWords: 'All',
  noWords: 'Words you look up will be listed here.',
  noStarred: 'Tap ☆ on a word to add it to Study.',
  settingsBackup: 'Settings and backup',
  autoStudy: 'Add every word I look up to Study',
  backupWarning: 'Your words are stored only in this browser. Clearing its data deletes them, so save a backup now and then.',
  iosHint: 'On iPhone or iPad, add the app to your Home Screen and use it from there, or Safari may delete your words after a week without use. It keeps its own words, so move any you have with a backup.',
  spanishVariety: 'Spanish shown first',
  peninsular: 'Spain',
  latam: 'Latin America',
  saveBackup: 'Save backup',
  restoreBackup: 'Restore backup',
  restored: 'Restored: {added} added, {updated} updated.',
  restoreFailed: 'That file isn’t a Buscabulario backup, or it’s damaged. Nothing was changed.',
  storageError: 'Couldn’t save words in this browser. Private browsing can cause this.',
  dueToday: 'Cards due today: {n}',
  dueNew: '{n} of them new',
  allCards: 'Cards in total: {n}',
  startReview: 'Start',
  nothingDue: 'Nothing left to review today.',
  nextDue: 'Next review: {date}',
  noCards: 'Star ☆ the words you want to learn and their flashcards will appear here.',
  cardsLeft: 'Left today: {n}',
  stopReview: 'Stop',
  showAnswer: 'Show answer',
  notThis: 'Not: {words}',
  grade1: 'Again',
  grade2: 'Hard',
  grade3: 'Good',
  grade4: 'Easy',
  offlineDictionary: 'Offline dictionary',
  offlineHint: 'Your words and flashcards always work offline. To look up new words without a connection too, download the whole dictionary (about 23 MB to download, 95 MB once stored).',
  offlineReady: 'The whole dictionary is stored on this device.',
  offlineOutdated: 'A newer version is available.',
  offlineDownload: 'Download whole dictionary',
  offlineUpdate: 'Update the dictionary',
  offlineRemove: 'Remove from this device',
  offlineProgress: 'Downloading… {percent}%',
  offlineFailed: 'The download stopped. Check your connection and free space, then try again; it continues where it left off.',
  gender_m: 'masculine',
  gender_f: 'feminine',
  gender_mf: 'masculine or feminine',
}

type Messages = typeof en

const es: Messages = {
  appName: 'Buscabulario',
  tabLookup: 'Buscar',
  tabWords: 'Palabras',
  tabStudy: 'Estudiar',
  searchLabel: 'Palabra que buscar',
  searchPlaceholderEs: 'Palabra en español…',
  searchPlaceholderEn: 'Palabra en inglés…',
  search: 'Buscar',
  dirEsEn: 'Español → inglés',
  dirEnEs: 'Inglés → español',
  switchDirection: 'Cambiar dirección',
  interfaceLanguage: 'Idioma de la interfaz',
  loading: 'Buscando…',
  loadError: 'No se pudo cargar el diccionario. Comprueba la conexión y vuelve a intentarlo.',
  notFound: 'No hay resultados para «{q}».',
  notFoundHint: 'Revisa la ortografía, prueba la otra dirección o búscala en WordReference.',
  openWordReference: 'Abrir en WordReference',
  formOf: 'De «{form}»: {label}',
  moreMeanings: 'Ver {n} significados más',
  examples: 'Ejemplos',
  translations: 'Traducciones',
  from: 'Fuente',
  sentenceBy: 'Frase de {a}, traducción de {b}',
  starLabel: 'Estudiar «{word}»',
  noTranslation: 'Sin traducción todavía',
  translationLabel: 'Traducción',
  typeTranslation: 'Escribe tu traducción',
  noteLabel: 'Nota',
  chooseMeaning: 'Elegir significados del diccionario',
  meaningsToLearn: 'Significados que aprender',
  meaningsHint: 'Cada uno tiene sus propias tarjetas cuando la palabra está marcada con ★.',
  descriptionLabel: 'Qué uso es (aparece en la tarjeta)',
  removeMeaning: 'No aprender este',
  addOwnMeaning: 'Añadir un significado propio',
  history: 'Buscada {count}× desde el {first}',
  delete: 'Borrar',
  confirmDelete: '¿Borrar «{word}»?',
  show: 'Mostrar',
  allWords: 'Todas',
  noWords: 'Aquí aparecerán las palabras que busques.',
  noStarred: 'Toca ☆ en una palabra para añadirla a Estudiar.',
  settingsBackup: 'Ajustes y copia de seguridad',
  autoStudy: 'Añadir a Estudiar cada palabra que busque',
  backupWarning: 'Tus palabras se guardan solo en este navegador. Si borras sus datos se pierden, así que guarda una copia de vez en cuando.',
  iosHint: 'En iPhone o iPad, añade la app a la pantalla de inicio y úsala desde ahí; si no, Safari puede borrar tus palabras tras una semana sin usarla. Guarda sus propias palabras: pasa las que tengas con una copia.',
  spanishVariety: 'Español que se muestra primero',
  peninsular: 'De España',
  latam: 'De Latinoamérica',
  saveBackup: 'Guardar copia',
  restoreBackup: 'Restaurar copia',
  restored: 'Restaurado: {added} añadidas, {updated} actualizadas.',
  restoreFailed: 'Ese archivo no es una copia de Buscabulario o está dañado. No se ha cambiado nada.',
  storageError: 'No se pudieron guardar palabras en este navegador. La navegación privada puede causarlo.',
  dueToday: 'Tarjetas para hoy: {n}',
  dueNew: '{n} de ellas nuevas',
  allCards: 'Tarjetas en total: {n}',
  startReview: 'Empezar',
  nothingDue: 'No queda nada que repasar hoy.',
  nextDue: 'Próximo repaso: {date}',
  noCards: 'Marca con ☆ las palabras que quieras aprender y sus tarjetas aparecerán aquí.',
  cardsLeft: 'Quedan hoy: {n}',
  stopReview: 'Parar',
  showAnswer: 'Ver respuesta',
  notThis: 'No es: {words}',
  grade1: 'Otra vez',
  grade2: 'Difícil',
  grade3: 'Bien',
  grade4: 'Fácil',
  offlineDictionary: 'Diccionario sin conexión',
  offlineHint: 'Tus palabras y tarjetas siempre funcionan sin conexión. Para buscar también palabras nuevas, descarga el diccionario completo (unos 23 MB de descarga, 95 MB una vez guardado).',
  offlineReady: 'El diccionario completo está guardado en este dispositivo.',
  offlineOutdated: 'Hay una versión más reciente.',
  offlineDownload: 'Descargar el diccionario completo',
  offlineUpdate: 'Actualizar el diccionario',
  offlineRemove: 'Quitar de este dispositivo',
  offlineProgress: 'Descargando… {percent} %',
  offlineFailed: 'La descarga se ha interrumpido. Comprueba la conexión y el espacio libre y vuelve a intentarlo; continuará donde se quedó.',
  gender_m: 'masculino',
  gender_f: 'femenino',
  gender_mf: 'masculino o femenino',
}

const messages: Record<UiLang, Messages> = { en, es }

function initialLang(): UiLang {
  const saved = globalThis.localStorage?.getItem('uiLang')
  if (saved === 'en' || saved === 'es') return saved
  return globalThis.navigator?.language?.toLowerCase().startsWith('es') ? 'es' : 'en'
}

export const ui = $state({ lang: initialLang() })

export function setUiLang(lang: UiLang) {
  ui.lang = lang
  globalThis.localStorage?.setItem('uiLang', lang)
  document.documentElement.lang = lang
}

export function t(key: keyof Messages, vars: Record<string, string> = {}): string {
  return messages[ui.lang][key].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
}

const POS_ES: Record<string, string> = {
  noun: 'sustantivo', verb: 'verbo', adj: 'adjetivo', adv: 'adverbio', name: 'nombre propio',
  pron: 'pronombre', prep: 'preposición', conj: 'conjunción', intj: 'interjección', det: 'determinante',
  article: 'artículo', num: 'numeral', phrase: 'frase', prep_phrase: 'locución preposicional',
  proverb: 'refrán', prefix: 'prefijo', suffix: 'sufijo', contraction: 'contracción', particle: 'partícula',
}
const POS_EN: Record<string, string> = {
  adj: 'adjective', adv: 'adverb', name: 'proper noun', pron: 'pronoun', prep: 'preposition',
  conj: 'conjunction', intj: 'interjection', det: 'determiner', num: 'numeral',
  prep_phrase: 'prepositional phrase',
}

export function posLabel(pos: string): string {
  return (ui.lang === 'es' ? POS_ES[pos] : POS_EN[pos]) ?? pos.replace(/_/g, ' ')
}

const TAGS_ES: Record<string, string> = {
  Spain: 'España', 'Latin-America': 'Latinoamérica', Mexico: 'México', 'Canary-Islands': 'Canarias',
  Andalusia: 'Andalucía', Aragon: 'Aragón', Catalonia: 'Cataluña', Navarre: 'Navarra', Seville: 'Sevilla',
  'Southern-Spain': 'sur de España', Peru: 'Perú', 'Dominican-Republic': 'República Dominicana',
  'Puerto-Rico': 'Puerto Rico', 'Costa-Rica': 'Costa Rica', 'El-Salvador': 'El Salvador', Panama: 'Panamá',
  'Central-America': 'Centroamérica', 'South-America': 'Sudamérica', Caribbean: 'Caribe',
  Philippines: 'Filipinas', US: 'EE. UU.', UK: 'Reino Unido', Rioplatense: 'rioplatense',
  masculine: 'masculino', feminine: 'femenino', neuter: 'neutro', colloquial: 'coloquial',
  informal: 'informal', formal: 'formal', familiar: 'familiar', slang: 'jerga', vulgar: 'vulgar',
  derogatory: 'despectivo', offensive: 'ofensivo', pejorative: 'peyorativo', euphemistic: 'eufemismo',
  humorous: 'humorístico', literary: 'literario', poetic: 'poético', childish: 'infantil',
  dated: 'anticuado', archaic: 'arcaico', obsolete: 'obsoleto', rare: 'poco común', uncommon: 'poco común',
  historical: 'histórico', figuratively: 'sentido figurado', idiomatic: 'locución',
  transitive: 'transitivo', intransitive: 'intransitivo', reflexive: 'reflexivo', pronominal: 'pronominal',
  uncountable: 'incontable', countable: 'contable', 'plural-only': 'solo plural', abbreviation: 'abreviatura',
  acronym: 'acrónimo', initialism: 'sigla', nonstandard: 'no estándar', regional: 'regional',
}

export function tagLabel(tag: string): string {
  if (ui.lang === 'es' && TAGS_ES[tag]) return TAGS_ES[tag]
  return tag.replace(/-/g, ' ')
}
