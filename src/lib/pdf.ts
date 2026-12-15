import { PDFDocument, PageSizes, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { brand } from '../data/brand';
import { itemIsEmpty, lineAmounts, summarize, validLogo, type Invoice } from './invoice';
import { formatDate, formatMoney, formatPercent, formatQty, parseAmount, toPdfText } from './money';
import { hexToRgb, type ResolvedTheme } from './themes';

const MARGIN = 40;
const BOTTOM = 46;

function paint(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  return rgb(r / 255, g / 255, b / 255);
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1).replace(/\s/g, '');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  if (!text) return [];
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    const words = paragraph.split(/\s+/).filter(Boolean);
    let current = '';
    const pushLongWord = (word: string) => {
      let chunk = '';
      for (const char of word) {
        const next = chunk + char;
        if (chunk && font.widthOfTextAtSize(next, size) > maxWidth) {
          lines.push(chunk);
          chunk = char;
        } else chunk = next;
      }
      current = chunk;
    };
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
      else {
        if (current) lines.push(current);
        if (font.widthOfTextAtSize(word, size) <= maxWidth) current = word;
        else pushLongWord(word);
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

type Column = { label: string; width: number; align: 'left' | 'right' };

export async function buildPdf(invoice: Invoice, theme: ResolvedTheme): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(theme.font === 'serif' ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
  const bold = await doc.embedFont(theme.font === 'serif' ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);
  const ink = paint(theme.colors.ink);
  const accent = paint(theme.colors.accent);
  const muted = paint(theme.muted);
  const onAccent = paint(theme.onAccent);
  const paper = paint(theme.colors.background);
  const rule = paint(theme.rule);

  let image: PDFImage | undefined;
  if (validLogo(invoice.company.logo)) {
    try {
      const bytes = dataUrlToBytes(invoice.company.logo);
      image = invoice.company.logo.startsWith('data:image/png') ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    } catch {
      image = undefined;
    }
  }

  const pages: PDFPage[] = [];
  let page: PDFPage;
  let cursor = 0;
  let inTable = false;
  let breaks = 0;

  const contentWidth = () => page.getWidth() - MARGIN * 2;
  const rightEdge = () => page.getWidth() - MARGIN;

  function createPage(): PDFPage {
    const next = doc.addPage(PageSizes.A4);
    next.drawRectangle({ x: 0, y: 0, width: next.getWidth(), height: next.getHeight(), color: paper });
    pages.push(next);
    return next;
  }

  function tableColumns(): Column[] {
    const qty = 40;
    const price = 84;
    const tax = 46;
    const total = 88;
    return [
      { label: 'Description', width: contentWidth() - qty - price - tax - total, align: 'left' },
      { label: 'Qty', width: qty, align: 'right' },
      { label: 'Unit price', width: price, align: 'right' },
      { label: 'Tax', width: tax, align: 'right' },
      { label: 'Total', width: total, align: 'right' },
    ];
  }

  function drawTableHeader(): void {
    const columns = tableColumns();
    const height = 18;
    page.drawRectangle({ x: MARGIN, y: cursor - height, width: contentWidth(), height, color: accent });
    let x = MARGIN;
    const size = 8;
    for (const column of columns) {
      const baseline = cursor - height + (height - size) / 2;
      const textWidth = bold.widthOfTextAtSize(column.label, size);
      const textX = column.align === 'right' ? x + column.width - 4 - textWidth : x + 4;
      page.drawText(column.label, { x: textX, y: baseline, size, font: bold, color: onAccent });
      x += column.width;
    }
    cursor -= height;
  }

  function addPage(): void {
    page = createPage();
    cursor = page.getHeight() - MARGIN;
  }

  function ensure(height: number): boolean {
    if (cursor - height >= BOTTOM) return false;
    if (breaks >= 40) return false;
    breaks += 1;
    addPage();
    if (inTable) drawTableHeader();
    return true;
  }

  function drawWrapped(
    text: string,
    x: number,
    top: number,
    maxWidth: number,
    font: PDFFont,
    size: number,
    color: ReturnType<typeof rgb>,
    align: 'left' | 'right' = 'left',
  ): number {
    const lines = wrap(toPdfText(text), font, size, maxWidth);
    let y = top;
    for (const line of lines) {
      const baseline = y - size;
      if (line) {
        const textX = align === 'right' ? x + maxWidth - font.widthOfTextAtSize(line, size) : x;
        page.drawText(line, { x: textX, y: baseline, size, font, color });
      }
      y = baseline - 2;
    }
    return y;
  }

  page = createPage();
  cursor = page.getHeight() - MARGIN;

  const top = cursor;
  let leftY = top;
  const leftWidth = contentWidth() - 190;
  if (image) {
    const scale = Math.min(120 / image.width, 48 / image.height, 1);
    const width = image.width * scale;
    const height = image.height * scale;
    page.drawImage(image, { x: MARGIN, y: leftY - height, width, height });
    leftY -= height + 8;
  }
  if (invoice.company.name.trim()) {
    leftY = drawWrapped(invoice.company.name.trim(), MARGIN, leftY, leftWidth, bold, 16, ink);
    leftY -= 2;
  }
  if (invoice.company.address.trim()) leftY = drawWrapped(invoice.company.address.trim(), MARGIN, leftY, leftWidth, regular, 10, muted);
  for (const line of [invoice.company.email, invoice.company.phone].map((value) => value.trim()).filter(Boolean)) {
    leftY = drawWrapped(line, MARGIN, leftY, leftWidth, regular, 10, muted);
  }
  if (invoice.company.taxId.trim()) {
    leftY = drawWrapped(`Tax ID: ${invoice.company.taxId.trim()}`, MARGIN, leftY, leftWidth, regular, 10, muted);
  }

  const metaWidth = 180;
  const metaX = rightEdge() - metaWidth;
  let rightY = drawWrapped('INVOICE', metaX, top, metaWidth, bold, 16, accent, 'right');
  rightY -= 4;
  const issued = formatDate(invoice.details.invoiceDate);
  const due = formatDate(invoice.details.dueDate);
  const meta = [
    invoice.details.invoiceNumber.trim() ? `No. ${invoice.details.invoiceNumber.trim()}` : '',
    issued ? `Issued ${issued}` : '',
    due ? `Due ${due}` : '',
    invoice.details.currency.trim() ? `Currency ${invoice.details.currency.trim().toUpperCase()}` : '',
  ].filter(Boolean);
  for (const line of meta) rightY = drawWrapped(line, metaX, rightY, metaWidth, regular, 10, ink, 'right');

  cursor = Math.min(leftY, rightY) - 8;
  page.drawLine({
    start: { x: MARGIN, y: cursor },
    end: { x: rightEdge(), y: cursor },
    thickness: 1.5,
    color: accent,
  });
  cursor -= 18;

  if (
    [invoice.customer.name, invoice.customer.address, invoice.customer.email, invoice.customer.phone, invoice.customer.taxId].some(
      (value) => value.trim(),
    )
  ) {
    ensure(22);
    cursor = drawWrapped('BILL TO', MARGIN, cursor, contentWidth(), bold, 8, accent);
    cursor -= 2;
    const customerLines = [
      invoice.customer.name.trim() ? { text: invoice.customer.name.trim(), font: bold, size: 11 } : null,
      ...invoice.customer.address
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => ({ text: line, font: regular, size: 10 })),
      invoice.customer.email.trim() ? { text: invoice.customer.email.trim(), font: regular, size: 10 } : null,
      invoice.customer.phone.trim() ? { text: invoice.customer.phone.trim(), font: regular, size: 10 } : null,
      invoice.customer.taxId.trim() ? { text: `Tax ID: ${invoice.customer.taxId.trim()}`, font: regular, size: 10 } : null,
    ].filter((line): line is { text: string; font: PDFFont; size: number } => line !== null);
    for (const line of customerLines) {
      const wrapped = wrap(toPdfText(line.text), line.font, line.size, contentWidth());
      for (const part of wrapped.length > 0 ? wrapped : ['']) {
        ensure(line.size + 4);
        if (part) page.drawText(part, { x: MARGIN, y: cursor - line.size, size: line.size, font: line.font, color: ink });
        cursor -= line.size + 3;
      }
    }
    cursor -= 8;
  }

  inTable = true;
  if (!ensure(18)) drawTableHeader();
  for (const item of invoice.items.filter((entry) => !itemIsEmpty(entry))) {
    const columns = tableColumns();
    const description = wrap(toPdfText(item.description), regular, 9, columns[0].width - 8);
    const descriptionLines = description.length > 0 ? description : [''];
    const rowHeight = Math.max(18, descriptionLines.length * 12 + 6);
    ensure(rowHeight);
    const values = [
      descriptionLines,
      [formatQty(item.quantity)],
      [formatMoney(parseAmount(item.unitPrice), invoice.details.currency)],
      [formatPercent(item.taxPercent)],
      [formatMoney(lineAmounts(item).total, invoice.details.currency)],
    ];
    let x = MARGIN;
    const size = 9;
    columns.forEach((column, index) => {
      values[index].forEach((line, lineIndex) => {
        const safe = toPdfText(line);
        if (!safe) return;
        const baseline = cursor - 4 - size - lineIndex * 12;
        const textWidth = regular.widthOfTextAtSize(safe, size);
        const textX = column.align === 'right' ? x + column.width - 4 - textWidth : x + 4;
        page.drawText(safe, { x: textX, y: baseline, size, font: regular, color: ink });
      });
      x += column.width;
    });
    cursor -= rowHeight;
    page.drawLine({
      start: { x: MARGIN, y: cursor },
      end: { x: rightEdge(), y: cursor },
      thickness: 0.5,
      color: rule,
    });
  }
  inTable = false;
  cursor -= 12;

  const summary = summarize(invoice);
  const totalRows = [
    { label: 'Subtotal', value: formatMoney(summary.subtotal, invoice.details.currency), grand: false },
    { label: 'Tax', value: formatMoney(summary.tax, invoice.details.currency), grand: false },
    { label: 'Total', value: formatMoney(summary.total, invoice.details.currency), grand: true },
  ];
  ensure(58);
  const labelX = rightEdge() - 210;
  for (const row of totalRows) {
    const size = row.grand ? 12 : 10;
    const font = row.grand ? bold : regular;
    if (row.grand) {
      page.drawLine({
        start: { x: labelX, y: cursor },
        end: { x: rightEdge(), y: cursor },
        thickness: 1.5,
        color: accent,
      });
      cursor -= 6;
    }
    const baseline = cursor - size;
    const value = toPdfText(row.value);
    page.drawText(row.label, { x: labelX, y: baseline, size, font, color: ink });
    page.drawText(value, { x: rightEdge() - font.widthOfTextAtSize(value, size), y: baseline, size, font, color: ink });
    cursor = baseline - 5;
  }
  cursor -= 14;

  const pairs: Array<[string, string]> = [
    ['Bank', invoice.payment.bankName],
    ['Account name', invoice.payment.accountName],
    ['Account number', invoice.payment.accountNumber],
    ['IBAN', invoice.payment.iban],
    ['SWIFT', invoice.payment.swift],
  ];
  if (pairs.some(([, value]) => value.trim())) {
    ensure(20);
    page.drawText('PAYMENT DETAILS', { x: MARGIN, y: cursor - 8, size: 8, font: bold, color: accent });
    cursor -= 18;
    for (const [label, value] of pairs) {
      if (!value.trim()) continue;
      const lines = wrap(toPdfText(value.trim()), regular, 10, contentWidth() - 120);
      const drawn = lines.length > 0 ? lines : [''];
      for (const [index, line] of drawn.entries()) {
        ensure(14);
        if (index === 0) page.drawText(label, { x: MARGIN, y: cursor - 10, size: 10, font: regular, color: muted });
        if (line) page.drawText(line, { x: MARGIN + 120, y: cursor - 10, size: 10, font: regular, color: ink });
        cursor -= 13;
      }
      cursor -= 1;
    }
    cursor -= 8;
  }

  if (invoice.notes.trim()) {
    ensure(20);
    page.drawText('NOTES', { x: MARGIN, y: cursor - 8, size: 8, font: bold, color: accent });
    cursor -= 16;
    for (const line of wrap(toPdfText(invoice.notes.trim()), regular, 10, contentWidth())) {
      ensure(14);
      if (line) page.drawText(line, { x: MARGIN, y: cursor - 10, size: 10, font: regular, color: ink });
      cursor -= 13;
    }
  }

  const title = invoice.details.invoiceNumber.trim()
    ? `Invoice ${toPdfText(invoice.details.invoiceNumber).replace(/\s+/g, ' ').trim()}`
    : 'Invoice';
  doc.setTitle(title);
  const author = toPdfText(invoice.company.name).replace(/\s+/g, ' ').trim();
  if (author) doc.setAuthor(author);
  doc.setCreator(brand.name);
  doc.setProducer(brand.name);

  if (pages.length > 1) {
    pages.forEach((pdfPage, index) => {
      const label = `${index + 1} / ${pages.length}`;
      const size = 8;
      pdfPage.drawText(label, {
        x: pdfPage.getWidth() - MARGIN - regular.widthOfTextAtSize(label, size),
        y: 24,
        size,
        font: regular,
        color: muted,
      });
    });
  }

  return doc.save();
}
