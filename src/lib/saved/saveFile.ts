import { nativeApp } from '../native'

export async function saveFile(name: string, json: string): Promise<void> {
  // Android's WebView ignores download links, so the APK build shares the file instead.
  if (nativeApp) {
    const { Filesystem, Share } = nativeApp.Plugins
    const { uri } = await Filesystem.writeFile({ path: name, data: json, directory: 'CACHE', encoding: 'utf8' })
    // Rejects when the share sheet is closed without choosing, which isn't an error.
    await Share.share({ files: [uri] }).catch(() => {})
    return
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
