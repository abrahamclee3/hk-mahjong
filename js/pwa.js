// Registers the service worker so the game works offline. DOM/browser only.
// No explicit scope: it defaults to the directory containing sw.js (the app root),
// which also works when the app is hosted under a sub-path.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(new URL('../sw.js', import.meta.url))
      .catch((err) => console.warn('Service worker registration failed:', err));
  });
}
