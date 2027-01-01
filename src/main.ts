import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { ui } from './lib/i18n.svelte'
import { loadSettings } from './lib/saved/settings.svelte'

document.documentElement.lang = ui.lang
// Without a database the app still looks words up.
loadSettings().catch(() => {})

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
