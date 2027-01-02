// The Android test app injects these globals; in a browser they don't exist.
interface NativeApp {
  isNativePlatform(): boolean
  Plugins: {
    Filesystem: { writeFile(o: { path: string; data: string; directory: 'CACHE'; encoding: 'utf8' }): Promise<{ uri: string }> }
    Share: { share(o: { files: string[] }): Promise<unknown> }
  }
}

const capacitor = (globalThis as { Capacitor?: NativeApp }).Capacitor

/** Set in the Android test app, which carries the whole dictionary inside it. */
export const nativeApp = capacitor?.isNativePlatform() ? capacitor : undefined
