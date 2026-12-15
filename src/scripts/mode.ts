export const MODE_KEY = 'invoice-editor.mode';

type Mode = 'system' | 'light' | 'dark';

const order: Mode[] = ['system', 'light', 'dark'];
const labels: Record<Mode, string> = { system: 'System', light: 'Light', dark: 'Dark' };
const chrome = { light: '#ffffff', dark: '#12141c' };
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function currentMode(): Mode {
  const value = document.documentElement.dataset.mode;
  return value === 'light' || value === 'dark' ? value : 'system';
}

function paintThemeColor(): void {
  const mode = currentMode();
  const dark = mode === 'dark' || (mode === 'system' && darkQuery.matches);
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', dark ? chrome.dark : chrome.light);
}

function labelButtons(): void {
  const mode = currentMode();
  const next = order[(order.indexOf(mode) + 1) % order.length];
  document.querySelectorAll<HTMLButtonElement>('[data-mode-toggle]').forEach((button) => {
    button.setAttribute('aria-label', `Color mode: ${labels[mode]}. Switch to ${labels[next]}.`);
    button.title = `Color mode: ${labels[mode]}`;
  });
}

function applyMode(mode: Mode): void {
  if (mode === 'system') delete document.documentElement.dataset.mode;
  else document.documentElement.dataset.mode = mode;
  try {
    if (mode === 'system') localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, mode);
  } catch {
    // The mode still applies for this page view.
  }
  paintThemeColor();
  labelButtons();
}

export function startModeToggle(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-mode-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const mode = currentMode();
      applyMode(order[(order.indexOf(mode) + 1) % order.length]);
    });
  });
  darkQuery.addEventListener('change', paintThemeColor);
  paintThemeColor();
  labelButtons();
}
