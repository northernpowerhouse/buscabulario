// Android's WebView ignores download links, so the APK build shares the file instead.
// The app injects these globals there; in a browser they don't exist.
interface NativeApp {
  isNativePlatform(): boolean
  Plugins: {
    Filesystem: { writeFile(o: { path: string; data: string; directory: 'CACHE'; encoding: 'utf8' }): Promise<{ uri: string }> }
    Share: { share(o: { files: string[] }): Promise<unknown> }
  }
}

export async function saveFile(name: string, json: string): Promise<void> {
  const app = (globalThis as { Capacitor?: NativeApp }).Capacitor
  if (app?.isNativePlatform()) {
    const { uri } = await app.Plugins.Filesystem.writeFile({ path: name, data: json, directory: 'CACHE', encoding: 'utf8' })
    // Rejects when the share sheet is closed without choosing, which isn't an error.
    await app.Plugins.Share.share({ files: [uri] }).catch(() => {})
    return
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
