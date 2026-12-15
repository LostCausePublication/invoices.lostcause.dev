import {
  MAX_LOGO_BYTES,
  emptyInvoice,
  emptyItem,
  exampleInvoice,
  invoiceFilename,
  invoiceHasContent,
  itemIsEmpty,
  lineAmounts,
  summarize,
  validLogo,
  type Invoice,
} from '../lib/invoice';
import { formatDate, formatMoney, parseAmount } from '../lib/money';
import { getZoom, renderPreview, setZoom, stepZoom, watchPreview, zoomPercent } from '../lib/preview';
import { loadInvoice, loadTheme, saveInvoice, saveTheme } from '../lib/storage';
import {
  isThemeId,
  resetThemeColors,
  resolveTheme,
  selectTheme,
  setThemeColor,
  themeById,
  themeIsCustom,
  type ThemeColors,
  type ThemeState,
} from '../lib/themes';

type SectionId = 'company' | 'customer' | 'details' | 'items' | 'payment' | 'notes';
type SectionState = { summary: string; complete: boolean };
type DownloadState = 'idle' | 'busy' | 'done';

const STATUS_TIMEOUT = 5000;
const downloadLabels: Record<DownloadState, string> = { idle: 'Download PDF', busy: 'Preparing…', done: 'Downloaded' };
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function required<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing ${selector}`);
  return node;
}

function hasText(value: string): boolean {
  return value.trim().length > 0;
}

function firstLine(value: string): string {
  return value.trim().split('\n')[0]?.trim() ?? '';
}

function joinParts(parts: string[], separator = ', '): string {
  return parts.filter(Boolean).join(separator);
}

export function startEditor(): void {
  if (!document.querySelector('#invoice-form')) return;
  const form = required<HTMLFormElement>('#invoice-form');
  const panel = required<HTMLElement>('#pane-edit');
  const status = required<HTMLElement>('#form-status');
  const totals = required<HTMLElement>('#invoice-totals');
  const itemsRoot = required<HTMLElement>('#line-items');
  const frame = required<HTMLElement>('#preview-frame');
  const canvasScroll = required<HTMLElement>('#canvas-scroll');
  const previewEmpty = required<HTMLElement>('#preview-empty');
  const mobileTotal = required<HTMLElement>('#mobile-total');
  const themeSummary = required<HTMLElement>('#theme-summary');
  const themeButton = required<HTMLButtonElement>('#theme-button');
  const themeButtonName = required<HTMLElement>('#theme-button-name');
  const themeButtonSwatch = required<HTMLElement>('#theme-button-swatch');
  const themePopover = required<HTMLElement>('#theme-popover');
  const downloadButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-download]')];
  const logoInput = required<HTMLInputElement>('#company-logo');
  const logoPreview = required<HTMLImageElement>('#company-logo-preview');
  const removeLogo = required<HTMLButtonElement>('#remove-logo');
  const accentInput = required<HTMLInputElement>('#color-accent');
  const inkInput = required<HTMLInputElement>('#color-ink');
  const backgroundInput = required<HTMLInputElement>('#color-background');
  const resetColors = required<HTMLButtonElement>('#reset-colors');
  const zoomOut = required<HTMLButtonElement>('#zoom-out');
  const zoomIn = required<HTMLButtonElement>('#zoom-in');
  const zoomFit = required<HTMLButtonElement>('#zoom-fit');
  const zoomActual = required<HTMLButtonElement>('#zoom-actual');
  const zoomLevel = required<HTMLOutputElement>('#zoom-level');
  const tabs = {
    edit: required<HTMLButtonElement>('#tab-edit'),
    preview: required<HTMLButtonElement>('#tab-preview'),
  };

  const fields = {
    companyName: required<HTMLInputElement>('#company-name'),
    companyAddress: required<HTMLTextAreaElement>('#company-address'),
    companyTaxId: required<HTMLInputElement>('#company-tax-id'),
    companyEmail: required<HTMLInputElement>('#company-email'),
    companyPhone: required<HTMLInputElement>('#company-phone'),
    customerName: required<HTMLInputElement>('#customer-name'),
    customerAddress: required<HTMLTextAreaElement>('#customer-address'),
    customerEmail: required<HTMLInputElement>('#customer-email'),
    customerPhone: required<HTMLInputElement>('#customer-phone'),
    customerTaxId: required<HTMLInputElement>('#customer-tax-id'),
    invoiceNumber: required<HTMLInputElement>('#invoice-number'),
    invoiceDate: required<HTMLInputElement>('#invoice-date'),
    dueDate: required<HTMLInputElement>('#due-date'),
    currency: required<HTMLInputElement>('#currency'),
    bankName: required<HTMLInputElement>('#bank-name'),
    accountName: required<HTMLInputElement>('#account-name'),
    accountNumber: required<HTMLInputElement>('#account-number'),
    iban: required<HTMLInputElement>('#iban'),
    swift: required<HTMLInputElement>('#swift'),
    notes: required<HTMLTextAreaElement>('#notes'),
  };

  let invoice: Invoice = loadInvoice() ?? emptyInvoice();
  let themeState: ThemeState = loadTheme() ?? { activeThemeId: 'classic', overrides: {} };
  let focusItemId = '';
  let focusedField = '';
  let statusTimer = 0;
  let downloadTimer = 0;

  function setStatus(message: string, isError = false): void {
    window.clearTimeout(statusTimer);
    status.textContent = message;
    status.classList.toggle('error', isError && message.length > 0);
    if (message && !isError) statusTimer = window.setTimeout(() => (status.textContent = ''), STATUS_TIMEOUT);
  }

  function sectionStates(): Record<SectionId, SectionState> {
    const { company, customer, details, payment } = invoice;
    const filled = invoice.items.filter((item) => !itemIsEmpty(item));
    const total = formatMoney(summarize(invoice).total, details.currency);
    const due = formatDate(details.dueDate);
    return {
      company: {
        summary: joinParts([company.name.trim(), firstLine(company.address)]),
        complete: hasText(company.name) && hasText(company.address),
      },
      customer: {
        summary: joinParts([customer.name.trim(), firstLine(customer.address)]),
        complete: hasText(customer.name),
      },
      details: {
        summary: joinParts([hasText(details.invoiceNumber) ? `No. ${details.invoiceNumber.trim()}` : '', due ? `due ${due}` : ''], ' · '),
        complete: hasText(details.invoiceNumber) && hasText(details.invoiceDate),
      },
      items: {
        summary: filled.length ? `${filled.length} ${filled.length === 1 ? 'item' : 'items'} · ${total}` : '',
        complete: filled.some((item) => hasText(item.description) && parseAmount(item.unitPrice) > 0),
      },
      payment: {
        summary: joinParts([payment.bankName.trim(), payment.iban.trim() || payment.accountNumber.trim()]),
        complete: hasText(payment.iban) || hasText(payment.accountNumber),
      },
      notes: {
        summary: firstLine(invoice.notes).slice(0, 80),
        complete: hasText(invoice.notes),
      },
    };
  }

  function paintSections(): void {
    for (const [id, state] of Object.entries(sectionStates())) {
      const section = form.querySelector<HTMLElement>(`[data-section="${id}"]`);
      const summary = form.querySelector<HTMLElement>(`[data-summary="${id}"]`);
      const label = form.querySelector<HTMLElement>(`[data-section-status="${id}"]`);
      if (section) section.dataset.complete = String(state.complete);
      if (summary) summary.textContent = state.summary || summary.dataset.placeholder || '';
      if (label) label.textContent = state.complete ? 'Complete' : '';
    }
  }

  function revealInPreview(node: HTMLElement): void {
    const box = canvasScroll.getBoundingClientRect();
    if (!box.height) return;
    const rect = node.getBoundingClientRect();
    if (rect.top >= box.top + 24 && rect.bottom <= box.bottom - 24) return;
    canvasScroll.scrollTo({
      top: canvasScroll.scrollTop + rect.top - box.top - box.height / 3,
      behavior: reducedMotion.matches ? 'auto' : 'smooth',
    });
  }

  function highlight(reveal = false): void {
    frame.querySelectorAll('.is-focused').forEach((node) => node.classList.remove('is-focused'));
    if (!focusedField) return;
    const nodes = frame.querySelectorAll<HTMLElement>(`[data-field="${CSS.escape(focusedField)}"]`);
    nodes.forEach((node) => node.classList.add('is-focused'));
    if (reveal && nodes[0]) revealInPreview(nodes[0]);
  }

  function syncZoom(): void {
    const percent = zoomPercent();
    const zoom = getZoom();
    zoomLevel.textContent = `${percent}%`;
    zoomFit.setAttribute('aria-pressed', String(zoom === 'fit'));
    zoomActual.setAttribute('aria-pressed', String(zoom === 1));
    zoomOut.disabled = percent <= 50;
    zoomIn.disabled = percent >= 200;
  }

  function paint(): void {
    renderPreview(frame, invoice, resolveTheme(themeState));
    previewEmpty.hidden = invoiceHasContent(invoice);
    const summary = summarize(invoice);
    const currency = invoice.details.currency;
    totals.replaceChildren();
    for (const [label, amount, grand] of [
      ['Subtotal', summary.subtotal, false],
      ['Tax', summary.tax, false],
      ['Total', summary.total, true],
    ] as const) {
      const row = document.createElement('p');
      row.className = grand ? 'totals-row grand' : 'totals-row';
      const name = document.createElement('span');
      name.textContent = label;
      const value = document.createElement('span');
      value.textContent = formatMoney(amount, currency);
      row.append(name, value);
      totals.append(row);
    }
    mobileTotal.textContent = formatMoney(summary.total, currency);
    itemsRoot.querySelectorAll<HTMLElement>('.line-total').forEach((node, index) => {
      const item = invoice.items[index];
      if (!item) return;
      node.textContent = formatMoney(lineAmounts(item).total, currency);
    });
    paintSections();
    highlight();
    syncZoom();
  }

  function commitInvoice(message = ''): void {
    const error = saveInvoice(invoice);
    paint();
    if (error) setStatus(error, true);
    else if (message) setStatus(message);
  }

  function commitTheme(): void {
    const error = saveTheme(themeState);
    applyThemeControls();
    paint();
    if (error) setStatus(error, true);
  }

  function syncLogo(): void {
    const logo = validLogo(invoice.company.logo) ? invoice.company.logo : '';
    invoice.company.logo = logo;
    logoPreview.hidden = !logo;
    removeLogo.hidden = !logo;
    if (logo) logoPreview.src = logo;
    else logoPreview.removeAttribute('src');
  }

  function writeFixed(): void {
    fields.companyName.value = invoice.company.name;
    fields.companyAddress.value = invoice.company.address;
    fields.companyTaxId.value = invoice.company.taxId;
    fields.companyEmail.value = invoice.company.email;
    fields.companyPhone.value = invoice.company.phone;
    fields.customerName.value = invoice.customer.name;
    fields.customerAddress.value = invoice.customer.address;
    fields.customerEmail.value = invoice.customer.email;
    fields.customerPhone.value = invoice.customer.phone;
    fields.customerTaxId.value = invoice.customer.taxId;
    fields.invoiceNumber.value = invoice.details.invoiceNumber;
    fields.invoiceDate.value = invoice.details.invoiceDate;
    fields.dueDate.value = invoice.details.dueDate;
    fields.currency.value = invoice.details.currency;
    fields.bankName.value = invoice.payment.bankName;
    fields.accountName.value = invoice.payment.accountName;
    fields.accountNumber.value = invoice.payment.accountNumber;
    fields.iban.value = invoice.payment.iban;
    fields.swift.value = invoice.payment.swift;
    fields.notes.value = invoice.notes;
    syncLogo();
  }

  function renderItems(): void {
    itemsRoot.replaceChildren();
    invoice.items.forEach((item, index) => {
      const line = index + 1;
      const row = document.createElement('div');
      row.className = 'item-row';
      row.dataset.field = `item.${item.id}`;

      const description = textInput(`Description, line ${line}`, item.description);
      description.classList.add('item-description');
      description.placeholder = 'What did you do?';
      description.addEventListener('input', () => {
        item.description = description.value;
        commitInvoice();
      });

      const quantity = numberField('Qty', `Quantity, line ${line}`, item.quantity, 'item-qty');
      quantity.input.addEventListener('input', () => {
        item.quantity = quantity.input.value;
        commitInvoice();
      });

      const unitPrice = numberField('Unit price', `Unit price, line ${line}`, item.unitPrice, 'item-price');
      unitPrice.input.addEventListener('input', () => {
        item.unitPrice = unitPrice.input.value;
        commitInvoice();
      });

      const tax = numberField('Tax %', `Tax percent, line ${line}`, item.taxPercent, 'item-tax');
      tax.input.addEventListener('input', () => {
        item.taxPercent = tax.input.value;
        commitInvoice();
      });

      const amount = document.createElement('div');
      amount.className = 'item-amount';
      const amountLabel = document.createElement('span');
      amountLabel.className = 'field-label';
      amountLabel.textContent = 'Amount';
      const total = document.createElement('p');
      total.className = 'line-total';
      total.textContent = formatMoney(lineAmounts(item).total, invoice.details.currency);
      amount.append(amountLabel, total);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-button small danger item-remove';
      remove.title = 'Remove line';
      remove.setAttribute('aria-label', `Remove line ${line}`);
      remove.append(icon('M7 7l10 10M17 7 7 17'));
      remove.addEventListener('click', () => {
        invoice.items = invoice.items.filter((entry) => entry.id !== item.id);
        if (invoice.items.length === 0) invoice.items.push(emptyItem());
        renderItems();
        commitInvoice();
      });

      row.append(description, remove, quantity.label, unitPrice.label, tax.label, amount);
      itemsRoot.append(row);
      if (focusItemId === item.id) description.focus();
    });
    focusItemId = '';
  }

  function applyThemeControls(): void {
    const active = resolveTheme(themeState);
    themeSummary.textContent = active.description;
    themeButtonName.textContent = active.name;
    themeButtonSwatch.style.background = active.colors.accent;
    accentInput.value = active.colors.accent;
    inkInput.value = active.colors.ink;
    backgroundInput.value = active.colors.background;
    resetColors.disabled = !themeIsCustom(themeState);
    document.querySelectorAll<HTMLButtonElement>('.theme-option').forEach((button) => {
      const id = button.dataset.theme ?? '';
      if (!isThemeId(id)) return;
      const resolved = resolveTheme({ ...themeState, activeThemeId: id });
      button.setAttribute('aria-pressed', id === themeState.activeThemeId ? 'true' : 'false');
      paintSwatch(button, '.accent', resolved.colors.accent);
      paintSwatch(button, '.ink', resolved.colors.ink);
      paintSwatch(button, '.paper', resolved.colors.background);
    });
  }

  function setDownloadState(state: DownloadState): void {
    window.clearTimeout(downloadTimer);
    for (const button of downloadButtons) {
      button.disabled = state === 'busy';
      if (state === 'idle') delete button.dataset.state;
      else button.dataset.state = state;
      const label = button.querySelector('.button-label');
      if (label) label.textContent = downloadLabels[state];
    }
    if (state === 'done') downloadTimer = window.setTimeout(() => setDownloadState('idle'), 2200);
  }

  function setView(view: keyof typeof tabs): void {
    form.dataset.view = view;
    for (const [name, tab] of Object.entries(tabs)) {
      const selected = name === view;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    window.scrollTo({ top: 0 });
  }

  form.addEventListener('submit', (event) => event.preventDefault());

  form.addEventListener('focusin', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !panel.contains(target)) return;
    const field = target.closest<HTMLElement>('[data-field]')?.dataset.field ?? '';
    if (field === focusedField) return;
    focusedField = field;
    highlight(true);
  });

  form.addEventListener('focusout', (event) => {
    const next = event.relatedTarget;
    if (next instanceof HTMLElement && panel.contains(next) && next.closest('[data-field]')) return;
    focusedField = '';
    highlight();
  });

  const bind = (element: HTMLInputElement | HTMLTextAreaElement, apply: (value: string) => void) => {
    element.addEventListener('input', () => {
      apply(element.value);
      commitInvoice();
    });
  };

  bind(fields.companyName, (value) => {
    invoice.company.name = value;
  });
  bind(fields.companyAddress, (value) => {
    invoice.company.address = value;
  });
  bind(fields.companyTaxId, (value) => {
    invoice.company.taxId = value;
  });
  bind(fields.companyEmail, (value) => {
    invoice.company.email = value;
  });
  bind(fields.companyPhone, (value) => {
    invoice.company.phone = value;
  });
  bind(fields.customerName, (value) => {
    invoice.customer.name = value;
  });
  bind(fields.customerAddress, (value) => {
    invoice.customer.address = value;
  });
  bind(fields.customerEmail, (value) => {
    invoice.customer.email = value;
  });
  bind(fields.customerPhone, (value) => {
    invoice.customer.phone = value;
  });
  bind(fields.customerTaxId, (value) => {
    invoice.customer.taxId = value;
  });
  bind(fields.invoiceNumber, (value) => {
    invoice.details.invoiceNumber = value;
  });
  bind(fields.invoiceDate, (value) => {
    invoice.details.invoiceDate = value;
  });
  bind(fields.dueDate, (value) => {
    invoice.details.dueDate = value;
  });
  bind(fields.bankName, (value) => {
    invoice.payment.bankName = value;
  });
  bind(fields.accountName, (value) => {
    invoice.payment.accountName = value;
  });
  bind(fields.accountNumber, (value) => {
    invoice.payment.accountNumber = value;
  });
  bind(fields.iban, (value) => {
    invoice.payment.iban = value;
  });
  bind(fields.swift, (value) => {
    invoice.payment.swift = value;
  });
  bind(fields.notes, (value) => {
    invoice.notes = value;
  });

  fields.currency.addEventListener('input', () => {
    const next = fields.currency.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
    if (fields.currency.value !== next) fields.currency.value = next;
    invoice.details.currency = next;
    commitInvoice();
  });

  logoInput.addEventListener('change', () => {
    const file = logoInput.files?.[0];
    logoInput.value = '';
    if (!file) return;
    if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
      setStatus('Use a PNG or JPEG logo.', true);
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setStatus('That logo is larger than 150 KB.', true);
      return;
    }
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!validLogo(result)) {
        setStatus('Use a PNG or JPEG logo under 150 KB.', true);
        return;
      }
      invoice.company.logo = result;
      syncLogo();
      commitInvoice('Logo added.');
    });
    reader.readAsDataURL(file);
  });

  removeLogo.addEventListener('click', () => {
    invoice.company.logo = '';
    syncLogo();
    commitInvoice();
  });

  required<HTMLButtonElement>('#add-line').addEventListener('click', () => {
    if (invoice.items.length >= 100) {
      setStatus('This invoice already has 100 lines.', true);
      return;
    }
    const item = emptyItem();
    invoice.items.push(item);
    focusItemId = item.id;
    renderItems();
    commitInvoice();
  });

  required<HTMLButtonElement>('#fill-example').addEventListener('click', () => {
    if (invoiceHasContent(invoice) && !window.confirm('Replace this draft with the example invoice?')) return;
    invoice = exampleInvoice();
    writeFixed();
    renderItems();
    commitInvoice('Example loaded. Swap Acme for someone who actually pays.');
  });

  required<HTMLButtonElement>('#clear').addEventListener('click', () => {
    if (invoiceHasContent(invoice) && !window.confirm('Clear this invoice? This removes the draft stored in this browser.')) return;
    invoice = emptyInvoice();
    writeFixed();
    renderItems();
    commitInvoice('Draft cleared. Clean slate.');
  });

  for (const button of downloadButtons) {
    button.addEventListener('click', () => {
      void downloadPdf();
    });
  }

  document.querySelectorAll<HTMLButtonElement>('.theme-option').forEach((button) => {
    button.addEventListener('click', () => {
      const id = button.dataset.theme ?? '';
      if (!isThemeId(id) || id === themeState.activeThemeId) return;
      themeState = selectTheme(themeState, id);
      commitTheme();
    });
  });

  const colorInputs: Array<[HTMLInputElement, keyof ThemeColors]> = [
    [accentInput, 'accent'],
    [inkInput, 'ink'],
    [backgroundInput, 'background'],
  ];
  for (const [input, key] of colorInputs) {
    input.addEventListener('input', () => {
      themeState = setThemeColor(themeState, key, input.value);
      commitTheme();
    });
  }

  resetColors.addEventListener('click', () => {
    themeState = resetThemeColors(themeState);
    commitTheme();
    setStatus(`${themeById(themeState.activeThemeId).name} colors reset.`);
  });

  themePopover.addEventListener('beforetoggle', (event) => {
    if ((event as ToggleEvent).newState !== 'open') return;
    const rect = themeButton.getBoundingClientRect();
    const width = Math.min(352, window.innerWidth - 24);
    themePopover.style.setProperty('--pop-top', `${rect.bottom + 8}px`);
    themePopover.style.setProperty('--pop-left', `${Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))}px`);
  });

  window.addEventListener('resize', () => {
    if (themePopover.matches(':popover-open')) themePopover.hidePopover();
  });

  zoomIn.addEventListener('click', () => {
    stepZoom(frame, 1);
    syncZoom();
  });
  zoomOut.addEventListener('click', () => {
    stepZoom(frame, -1);
    syncZoom();
  });
  zoomFit.addEventListener('click', () => {
    setZoom(frame, 'fit');
    syncZoom();
  });
  zoomActual.addEventListener('click', () => {
    setZoom(frame, 1);
    syncZoom();
  });

  for (const [name, tab] of Object.entries(tabs) as Array<[keyof typeof tabs, HTMLButtonElement]>) {
    tab.addEventListener('click', () => setView(name));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const next = name === 'edit' ? 'preview' : 'edit';
      setView(next);
      tabs[next].focus();
    });
  }

  watchPreview(frame, syncZoom);
  writeFixed();
  renderItems();
  applyThemeControls();
  paint();

  async function downloadPdf(): Promise<void> {
    setDownloadState('busy');
    setStatus('Preparing the PDF…');
    try {
      const { buildPdf } = await import('../lib/pdf');
      const bytes = await buildPdf(invoice, resolveTheme(themeState));
      const copy = new Uint8Array(bytes);
      const blob = new Blob([copy], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = invoiceFilename(invoice);
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setStatus(`Downloaded ${invoiceFilename(invoice)}. Go get paid.`);
      setDownloadState('done');
    } catch {
      setStatus('The PDF could not be created.', true);
      setDownloadState('idle');
    }
  }
}

function textInput(label: string, value: string): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'text';
  input.value = value;
  input.autocomplete = 'off';
  input.setAttribute('aria-label', label);
  return input;
}

function numberField(caption: string, label: string, value: string, className: string): { label: HTMLLabelElement; input: HTMLInputElement } {
  const wrapper = document.createElement('label');
  wrapper.className = className;
  const text = document.createElement('span');
  text.className = 'field-label';
  text.textContent = caption;
  const input = textInput(label, value);
  input.inputMode = 'decimal';
  wrapper.append(text, input);
  return { label: wrapper, input };
}

function icon(path: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

function paintSwatch(button: HTMLElement, selector: string, color: string): void {
  const swatch = button.querySelector<HTMLElement>(selector);
  if (swatch) swatch.style.background = color;
}
