// Same lists as SPAIN_TAGS / NON_REGION_CAPS in data/build_wiktionary.py.
export const SPAIN_TAGS = new Set([
  'Spain', 'Canary-Islands', 'Andalusia', 'Aragon', 'Asturias', 'Galicia', 'Valencia',
  'Navarre', 'Tenerife', 'Seville', 'Catalonia', 'Southern-Spain', 'Iberian',
])

const NON_REGION_CAPS = new Set([
  'Internet', 'Greek', 'Roman', 'Norse', 'Egyptian', 'Japanese', 'Chinese', 'Judaism', 'Hinduism',
  'Marxism', 'Mormonism', 'Spanish', 'Early', 'Modern', 'German', 'Dutch', 'Irish', 'Brazilian',
  'European', 'Ancient-Rome', 'Lunfardo',
])

export const isRegion = (tag: string) => /^[A-Z]/.test(tag) && !NON_REGION_CAPS.has(tag)
