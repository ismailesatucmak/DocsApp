// Debug-only timing marks. The native side appends `debug=1` to the viewer URL in debuggable builds,
// and DocumentWebView forwards console output to logcat under the "ViewerConsole" tag.
let enabled = false

export function enableTiming(on: boolean): void {
  enabled = on
}

export function mark(label: string): void {
  if (!enabled) return
  console.debug(`[timing] ${label} +${Math.round(performance.now())}ms`)
}
