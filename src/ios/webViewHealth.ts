/**
 * Foreground health ping for the Capacitor WKWebView.
 * The native shell in ios/App/App/SceneDelegate.swift uses this same budget:
 * evaluateJavaScript("1") and reload when the page does not answer in time.
 * A reload is webView.reload() on the same WKWebView, so the website data
 * store stays. localStorage, the unlock flag, and the purchase record stay.
 * StoreKit receipts stay in the keychain.
 */
export const WEB_VIEW_HEALTH_TIMEOUT_MS = 1500;

export type WebViewPing = 'pending' | 'answered' | 'failed';

/**
 * The first launch is a fresh page. Ping only after that page has loaded
 * and the app has since been in the background, which is when a frozen
 * content process can sit on screen and ignore every tap.
 */
export function shouldPingWebView(input: { loadedOnce: boolean; wasBackgrounded: boolean }): boolean {
  return input.loadedOnce && input.wasBackgrounded;
}

/**
 * A dead or frozen page is reloaded in place.
 * An answer means the content process ran JavaScript.
 * A script error, or silence past the timeout, reloads.
 * A reload already in flight is left alone.
 */
export function webViewReloadDecision(input: {
  ping: WebViewPing;
  elapsedMs: number;
  timeoutMs?: number;
  alreadyReloading?: boolean;
}): 'keep' | 'reload' {
  if (input.alreadyReloading) return 'keep';
  if (input.ping === 'answered') return 'keep';
  if (input.ping === 'failed') return 'reload';
  const timeout = input.timeoutMs ?? WEB_VIEW_HEALTH_TIMEOUT_MS;
  if (input.elapsedMs >= timeout) return 'reload';
  return 'keep';
}
