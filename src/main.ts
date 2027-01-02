import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { registerSW } from 'virtual:pwa-register'
import { lookup } from './lib/dictionary'
import { ui } from './lib/i18n.svelte'
import { nativeApp } from './lib/native'
import { loadSettings } from './lib/saved/settings.svelte'
import { linkMeanings } from './lib/saved/upgrade'

document.documentElement.lang = ui.lang
// Without a database the app still looks words up.
loadSettings().catch(() => {})
linkMeanings(lookup).catch(() => {})
// A new version takes over once the app has been closed, never in the middle of a review.
if (!nativeApp) registerSW()

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
