import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { ui } from './lib/i18n.svelte'

document.documentElement.lang = ui.lang

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
