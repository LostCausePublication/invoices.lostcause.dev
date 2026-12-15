export function parseAmount(value: string): number {
  const normalized = value.trim().replace(',', '.');
  if (!normalized) return 0;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : 0;
}

export function currencyCode(value: string): string {
  const code = value.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return 'USD';
  try {
    new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(0);
    return code;
  } catch {
    return 'USD';
  }
}

export function formatMoney(amount: number, currency: string): string {
  const code = currencyCode(currency);
  const number = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${code} ${number}`;
}

export function formatQty(value: string): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(parseAmount(value));
}

export function formatPercent(value: string): string {
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(parseAmount(value));
  return `${number}%`;
}

export function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [year, month, day] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

// Standard PDF fonts encode WinAnsi. Drop marks so letters such as ă still appear.
export function toPdfText(input: string): string {
  const normalized = input.normalize('NFKD').replace(/\p{M}/gu, '');
  let out = '';
  for (const char of normalized) {
    const code = char.codePointAt(0) ?? 0;
    if (char === '\n') out += '\n';
    else if (code >= 32 && code <= 126) out += char;
    else out += ' ';
  }
  return out;
}
