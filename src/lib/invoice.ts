import { formatMoney, parseAmount } from './money';

export type LineItem = {
  id: string;
  description: string;
  quantity: string;
  unitPrice: string;
  taxPercent: string;
};

export type Invoice = {
  company: {
    name: string;
    address: string;
    taxId: string;
    email: string;
    phone: string;
    logo: string;
  };
  customer: {
    name: string;
    address: string;
    email: string;
    phone: string;
    taxId: string;
  };
  details: {
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    currency: string;
  };
  items: LineItem[];
  payment: {
    bankName: string;
    accountName: string;
    accountNumber: string;
    iban: string;
    swift: string;
  };
  notes: string;
};

export const MAX_LOGO_BYTES = 150 * 1024;

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `item-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function emptyItem(): LineItem {
  return { id: newId(), description: '', quantity: '', unitPrice: '', taxPercent: '' };
}

export function emptyInvoice(): Invoice {
  return {
    company: { name: '', address: '', taxId: '', email: '', phone: '', logo: '' },
    customer: { name: '', address: '', email: '', phone: '', taxId: '' },
    details: { invoiceNumber: '', invoiceDate: '', dueDate: '', currency: '' },
    items: [emptyItem()],
    payment: { bankName: '', accountName: '', accountNumber: '', iban: '', swift: '' },
    notes: '',
  };
}

function isoDate(offsetMonths = 0): string {
  const date = new Date();
  date.setMonth(date.getMonth() + offsetMonths);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function exampleInvoice(): Invoice {
  return {
    company: {
      name: 'Acme Corporation',
      address: '123 Business Street\nCity, Country',
      taxId: '123456789',
      email: 'accounts@acme-corp.com',
      phone: '+1 (123) 456-7890',
      logo: '',
    },
    customer: {
      name: 'John Doe',
      address: '456 Client Avenue\nCity, Country',
      email: 'john.doe@example.com',
      phone: '+1 (234) 567-8901',
      taxId: 'TAX-ID-12345',
    },
    details: {
      invoiceNumber: 'INV-2023-0001',
      invoiceDate: isoDate(0),
      dueDate: isoDate(1),
      currency: 'USD',
    },
    items: [
      {
        id: newId(),
        description: 'Web Development',
        quantity: '40',
        unitPrice: '75',
        taxPercent: '20',
      },
    ],
    payment: {
      bankName: 'Global Bank',
      accountName: 'Acme Corporation',
      accountNumber: '1234567890',
      iban: 'GB29NWBK60161331926819',
      swift: 'NWBKGB2L',
    },
    notes: 'Thank you for your business. Please make payment by the due date.',
  };
}

export function lineAmounts(item: LineItem): { net: number; tax: number; total: number } {
  const net = parseAmount(item.quantity) * parseAmount(item.unitPrice);
  const tax = net * (parseAmount(item.taxPercent) / 100);
  return { net, tax, total: net + tax };
}

export function summarize(invoice: Invoice): { subtotal: number; tax: number; total: number } {
  return invoice.items.reduce(
    (sum, item) => {
      const line = lineAmounts(item);
      sum.subtotal += line.net;
      sum.tax += line.tax;
      sum.total += line.total;
      return sum;
    },
    { subtotal: 0, tax: 0, total: 0 },
  );
}

export function itemIsEmpty(item: LineItem): boolean {
  return !item.description.trim() && !item.quantity.trim() && !item.unitPrice.trim() && !item.taxPercent.trim();
}

export function invoiceHasContent(invoice: Invoice): boolean {
  const fields = [
    invoice.company.name,
    invoice.company.address,
    invoice.company.taxId,
    invoice.company.email,
    invoice.company.phone,
    invoice.company.logo,
    invoice.customer.name,
    invoice.customer.address,
    invoice.customer.email,
    invoice.customer.phone,
    invoice.customer.taxId,
    invoice.details.invoiceNumber,
    invoice.details.invoiceDate,
    invoice.details.dueDate,
    invoice.details.currency,
    invoice.payment.bankName,
    invoice.payment.accountName,
    invoice.payment.accountNumber,
    invoice.payment.iban,
    invoice.payment.swift,
    invoice.notes,
  ];
  return fields.some((value) => value.trim()) || invoice.items.some((item) => !itemIsEmpty(item));
}

export function invoiceFilename(invoice: Invoice): string {
  const safe = invoice.details.invoiceNumber
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return safe ? `invoice-${safe}.pdf` : 'invoice.pdf';
}

export function validLogo(value: string): boolean {
  if (!/^data:image\/(png|jpeg);base64,[a-z0-9+/=\s]+$/i.test(value)) return false;
  return value.length <= Math.ceil(MAX_LOGO_BYTES * 1.4);
}

function text(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.slice(0, max);
}

function date(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  return value;
}

export function coerceInvoice(value: unknown): Invoice {
  const source = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const company = source.company && typeof source.company === 'object' ? (source.company as Record<string, unknown>) : {};
  const customer = source.customer && typeof source.customer === 'object' ? (source.customer as Record<string, unknown>) : {};
  const details = source.details && typeof source.details === 'object' ? (source.details as Record<string, unknown>) : {};
  const payment = source.payment && typeof source.payment === 'object' ? (source.payment as Record<string, unknown>) : {};
  const logo = text(company.logo, 300_000);
  const rawItems = Array.isArray(source.items) ? source.items.slice(0, 100) : [];
  const items = rawItems.map((entry) => {
    const item = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    return {
      id: text(item.id, 80) || newId(),
      description: text(item.description, 500),
      quantity: text(item.quantity, 32),
      unitPrice: text(item.unitPrice, 32),
      taxPercent: text(item.taxPercent, 32),
    };
  });

  return {
    company: {
      name: text(company.name, 200),
      address: text(company.address, 2000),
      taxId: text(company.taxId, 80),
      email: text(company.email, 200),
      phone: text(company.phone, 80),
      logo: validLogo(logo) ? logo : '',
    },
    customer: {
      name: text(customer.name, 200),
      address: text(customer.address, 2000),
      email: text(customer.email, 200),
      phone: text(customer.phone, 80),
      taxId: text(customer.taxId, 80),
    },
    details: {
      invoiceNumber: text(details.invoiceNumber, 60),
      invoiceDate: date(details.invoiceDate),
      dueDate: date(details.dueDate),
      currency: text(details.currency, 3).toUpperCase().replace(/[^A-Z]/g, ''),
    },
    items: items.length > 0 ? items : [emptyItem()],
    payment: {
      bankName: text(payment.bankName, 120),
      accountName: text(payment.accountName, 120),
      accountNumber: text(payment.accountNumber, 120),
      iban: text(payment.iban, 120),
      swift: text(payment.swift, 120),
    },
    notes: text(source.notes, 5000),
  };
}

export function totalsLabel(invoice: Invoice): string {
  const summary = summarize(invoice);
  return `Subtotal ${formatMoney(summary.subtotal, invoice.details.currency)}, tax ${formatMoney(summary.tax, invoice.details.currency)}, total ${formatMoney(summary.total, invoice.details.currency)}`;
}
