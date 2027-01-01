import { createLookup } from './lookup'
import { fetchLoader } from './sources/loader'

export const lookup = createLookup(fetchLoader())
