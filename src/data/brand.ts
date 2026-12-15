export const brand = {
  name: 'Invoice Editor',
  tagline: 'Make invoicing painless',
  description:
    'Write an invoice in the browser and download a PDF. The draft stays on your device.',
  url: 'https://invoices.lostcause.dev/',
  author: {
    name: 'Razvan Muntian',
    url: 'https://razvan.page',
  },
  repository: 'https://github.com/LostCausePublication/invoices.lostcause.dev',
  writing: 'https://lostcause.dev',
  colors: {
    indigo: '#6366f1',
    indigoLight: '#818cf8',
    green: '#10b981',
    orange: '#f97316',
    ink: '#1f2937',
    muted: '#6b7280',
    line: '#e5e7eb',
    background: '#ffffff',
  },
  fonts: {
    interface: '"Inter Variable", "Inter", system-ui, sans-serif',
    previewSans: '"Avenir Next", "Segoe UI", system-ui, sans-serif',
    serif: '"Iowan Old Style", Palatino, "Palatino Linotype", Georgia, serif',
    pdfSans: 'Helvetica',
    pdfSerif: 'Times-Roman',
  },
  assets: {
    logo: 'https://invoices.lostcause.dev/logo.svg',
    brand: 'https://invoices.lostcause.dev/media-kit/brand.json',
  },
} as const;
