import { coerceInvoice, type Invoice } from './invoice';
import { coerceTheme, type ThemeState } from './themes';

export const INVOICE_KEY = 'invoice-editor.invoice';
export const THEME_KEY = 'invoice-editor.theme';

const STORAGE_ERROR = 'This browser could not store the draft. You can still download the PDF.';

function readJson(key: string): unknown {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  return JSON.parse(raw) as unknown;
}

export function loadInvoice(): Invoice | null {
  try {
    const value = readJson(INVOICE_KEY);
    if (value === null) return null;
    return coerceInvoice(value);
  } catch {
    return null;
  }
}

export function saveInvoice(invoice: Invoice): string | null {
  try {
    localStorage.setItem(INVOICE_KEY, JSON.stringify(invoice));
    return null;
  } catch {
    return STORAGE_ERROR;
  }
}

export function loadTheme(): ThemeState | null {
  try {
    const value = readJson(THEME_KEY);
    if (value === null) return null;
    return coerceTheme(value);
  } catch {
    return null;
  }
}

export function saveTheme(state: ThemeState): string | null {
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(state));
    return null;
  } catch {
    return STORAGE_ERROR;
  }
}
