/* global document */
// Runs before the first paint, so a chosen theme never flashes. It is a file
// and not an inline script. src/client/preferences.ts writes this entry.
try {
  const saved = JSON.parse(localStorage.getItem('thw:preferences') || '{}');
  const theme = saved.values && saved.values.theme;
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  // Storage is blocked or damaged: the system theme is fine.
}
