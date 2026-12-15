import {
  itemIsEmpty,
  lineAmounts,
  summarize,
  type Invoice,
  type LineItem,
} from './invoice';
import { formatDate, formatMoney, formatPercent, formatQty, parseAmount } from './money';
import type { ResolvedTheme } from './themes';

export type Zoom = 'fit' | number;

const PX_PER_PT = 96 / 72;
const FIT_MAX_WIDTH = 760;
const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

let zoom: Zoom = 'fit';
let scale = 1;

function element(tag: string, className?: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function tagged<T extends HTMLElement>(node: T, field: string): T {
  node.dataset.field = field;
  return node;
}

function hasText(value: string): boolean {
  return value.trim().length > 0;
}

function appendPair(parent: HTMLElement, label: string, value: string, field: string): void {
  if (!hasText(value)) return;
  const row = tagged(element('p', 'pair'), field);
  row.append(element('span', 'pair-label muted', label), document.createTextNode(value.trim()));
  parent.append(row);
}

function appendBlock(parent: HTMLElement, label: string): HTMLElement {
  const block = element('section', 'block');
  block.append(element('h3', 'label', label));
  parent.append(block);
  return block;
}

function appendTable(parent: HTMLElement, items: LineItem[], currency: string): void {
  const table = document.createElement('table');
  const head = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const [label, className] of [
    ['Description', ''],
    ['Qty', 'num'],
    ['Unit price', 'num'],
    ['Tax', 'num'],
    ['Total', 'num'],
  ] as const) {
    const cell = document.createElement('th');
    cell.textContent = label;
    if (className) cell.className = className;
    headRow.append(cell);
  }
  head.append(headRow);
  table.append(head);

  const body = document.createElement('tbody');
  for (const item of items) {
    if (itemIsEmpty(item)) continue;
    const line = lineAmounts(item);
    const row = tagged(document.createElement('tr'), `item.${item.id}`);
    const description = document.createElement('td');
    description.textContent = item.description;
    const quantity = element('td', 'num', formatQty(item.quantity));
    const price = element('td', 'num', formatMoney(parseAmount(item.unitPrice), currency));
    const tax = element('td', 'num', formatPercent(item.taxPercent));
    const total = element('td', 'num', formatMoney(line.total, currency));
    row.append(description, quantity, price, tax, total);
    body.append(row);
  }
  table.append(body);
  parent.append(table);
}

function appendTotals(parent: HTMLElement, invoice: Invoice): void {
  const summary = summarize(invoice);
  const table = element('table', 'totals');
  const body = document.createElement('tbody');
  const rows: Array<[string, number, boolean]> = [
    ['Subtotal', summary.subtotal, false],
    ['Tax', summary.tax, false],
    ['Total', summary.total, true],
  ];
  for (const [label, amount, grand] of rows) {
    const row = document.createElement('tr');
    if (grand) row.className = 'grand';
    row.append(element('td', '', label), element('td', 'num', formatMoney(amount, invoice.details.currency)));
    body.append(row);
  }
  table.append(body);
  parent.append(table);
}

function fitSheet(frame: HTMLElement, sheet: HTMLElement): void {
  const container = frame.parentElement;
  if (!container) return;
  const style = getComputedStyle(container);
  const available = container.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
  if (available <= 0) return;
  const sheetWidth = sheet.offsetWidth || 595;
  scale = zoom === 'fit' ? Math.min(available, FIT_MAX_WIDTH) / sheetWidth : zoom * PX_PER_PT;
  sheet.style.transform = `scale(${scale})`;
  frame.style.width = `${sheetWidth * scale}px`;
  frame.style.height = `${sheet.offsetHeight * scale}px`;
}

export function getZoom(): Zoom {
  return zoom;
}

export function zoomPercent(): number {
  return Math.round((scale / PX_PER_PT) * 100);
}

export function setZoom(frame: HTMLElement, next: Zoom): void {
  zoom = next === 'fit' ? 'fit' : Math.min(Math.max(next, ZOOM_STEPS[0]), ZOOM_STEPS[ZOOM_STEPS.length - 1]);
  const sheet = frame.querySelector<HTMLElement>('.sheet');
  if (sheet) fitSheet(frame, sheet);
}

export function stepZoom(frame: HTMLElement, direction: 1 | -1): void {
  const current = scale / PX_PER_PT;
  const next =
    direction > 0
      ? ZOOM_STEPS.find((step) => step > current + 0.01)
      : [...ZOOM_STEPS].reverse().find((step) => step < current - 0.01);
  setZoom(frame, next ?? (direction > 0 ? ZOOM_STEPS[ZOOM_STEPS.length - 1] : ZOOM_STEPS[0]));
}

export function renderPreview(frame: HTMLElement, invoice: Invoice, theme: ResolvedTheme): void {
  const root = frame.querySelector('#preview-root');
  if (!root) return;
  root.replaceChildren();

  const sheet = element('div', 'sheet');
  sheet.dataset.font = theme.font;
  sheet.style.setProperty('--accent', theme.colors.accent);
  sheet.style.setProperty('--ink', theme.colors.ink);
  sheet.style.setProperty('--paper', theme.colors.background);
  sheet.style.setProperty('--on-accent', theme.onAccent);
  sheet.style.setProperty('--rule', theme.rule);
  sheet.style.setProperty('--muted', theme.muted);

  const header = element('div', 'sheet-header');
  const left = element('div', 'sheet-from');
  if (invoice.company.logo.startsWith('data:image/png') || invoice.company.logo.startsWith('data:image/jpeg')) {
    const logo = tagged(document.createElement('img'), 'company.logo');
    logo.className = 'logo';
    logo.src = invoice.company.logo;
    logo.alt = invoice.company.name ? '' : 'Logo';
    left.append(logo);
  }
  const company = invoice.company;
  if (hasText(company.name)) left.append(tagged(element('p', 'company-name', company.name.trim()), 'company.name'));
  if (hasText(company.address)) left.append(tagged(element('p', 'pre muted', company.address.trim()), 'company.address'));
  if (hasText(company.email)) left.append(tagged(element('p', 'muted', company.email.trim()), 'company.email'));
  if (hasText(company.phone)) left.append(tagged(element('p', 'muted', company.phone.trim()), 'company.phone'));
  if (hasText(company.taxId)) left.append(tagged(element('p', 'muted', `Tax ID: ${company.taxId.trim()}`), 'company.taxId'));

  const right = element('div', 'sheet-meta');
  right.append(element('p', 'invoice-title', 'INVOICE'));
  const metaLines: Array<[string, string, string]> = [
    ['No. ', invoice.details.invoiceNumber.trim(), 'details.invoiceNumber'],
    ['Issued ', formatDate(invoice.details.invoiceDate), 'details.invoiceDate'],
    ['Due ', formatDate(invoice.details.dueDate), 'details.dueDate'],
    ['Currency ', invoice.details.currency.trim().toUpperCase(), 'details.currency'],
  ];
  for (const [label, value, field] of metaLines) {
    if (!value) continue;
    const line = tagged(element('p', 'meta-line'), field);
    line.append(element('span', 'muted', label), document.createTextNode(value));
    right.append(line);
  }
  header.append(left, right);
  sheet.append(header, element('hr', 'header-rule'));

  const customerFields = [
    invoice.customer.name,
    invoice.customer.address,
    invoice.customer.email,
    invoice.customer.phone,
    invoice.customer.taxId,
  ];
  if (customerFields.some(hasText)) {
    const block = appendBlock(sheet, 'Bill to');
    const customer = invoice.customer;
    if (hasText(customer.name)) block.append(tagged(element('p', 'customer-name', customer.name.trim()), 'customer.name'));
    if (hasText(customer.address)) block.append(tagged(element('p', 'pre', customer.address.trim()), 'customer.address'));
    if (hasText(customer.email)) block.append(tagged(element('p', '', customer.email.trim()), 'customer.email'));
    if (hasText(customer.phone)) block.append(tagged(element('p', '', customer.phone.trim()), 'customer.phone'));
    if (hasText(customer.taxId)) block.append(tagged(element('p', '', `Tax ID: ${customer.taxId.trim()}`), 'customer.taxId'));
  }

  const items = element('section', 'block');
  appendTable(items, invoice.items, invoice.details.currency);
  appendTotals(items, invoice);
  sheet.append(items);

  const paymentFields: Array<[string, string, string]> = [
    ['Bank', invoice.payment.bankName, 'payment.bankName'],
    ['Account name', invoice.payment.accountName, 'payment.accountName'],
    ['Account number', invoice.payment.accountNumber, 'payment.accountNumber'],
    ['IBAN', invoice.payment.iban, 'payment.iban'],
    ['SWIFT', invoice.payment.swift, 'payment.swift'],
  ];
  if (paymentFields.some(([, value]) => hasText(value))) {
    const block = appendBlock(sheet, 'Payment details');
    for (const [label, value, field] of paymentFields) appendPair(block, label, value, field);
  }

  if (hasText(invoice.notes)) {
    const block = appendBlock(sheet, 'Notes');
    block.append(tagged(element('p', 'pre', invoice.notes.trim()), 'notes'));
  }

  root.append(sheet);
  fitSheet(frame, sheet);
}

export function watchPreview(frame: HTMLElement, onFit?: () => void): void {
  const container = frame.parentElement;
  if (!container) return;
  const observer = new ResizeObserver(() => {
    const sheet = frame.querySelector<HTMLElement>('.sheet');
    if (sheet) fitSheet(frame, sheet);
    onFit?.();
  });
  observer.observe(container);
}
