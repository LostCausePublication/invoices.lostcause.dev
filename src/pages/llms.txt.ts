import type { APIRoute } from 'astro';
import { brand } from '../data/brand';

const page = (path: string) => new URL(path, brand.url).href;

const text = `# ${brand.name}

> ${brand.tagline}. ${brand.description}

${brand.name} is a free static website. It has no account, no backend, and no analytics. The invoice draft, an optional PNG or JPEG logo, and theme colors are stored in localStorage on the device. The PDF is created in the browser and downloaded as a file. Nothing on the invoice is uploaded.

The invoice is an A4 layout: your business, the customer, line items with tax, totals, payment details, and notes. Four themes (Classic, Paper, Ink, and Forest) change the colors and the font. Accent, ink, and background can be changed. Those changes are saved on the theme in localStorage.

## Pages

- [Home](${page('./')}): The invoice editor.
- [Media kit](${page('media-kit/')}): Name, description, colors, fonts, and logo.
- [Brand file](${page('media-kit/brand.json')}): The same facts as JSON.
- [Terms of use](${page('terms/')}): Free to use. Frontend only. Not tax or legal advice.
- [Privacy](${page('privacy/')}): No accounts, no cookies, and no upload. The draft stays on the device.

## Optional

- [Logo](${brand.assets.logo}): The indigo mark.
- [Source code](${brand.repository}): The repository.
- [razvan.page](${brand.author.url}): Other projects by the author.
- [Lost Cause Publication](${brand.writing}): Writing that sits alongside this project.
`;

export const GET: APIRoute = () =>
  new Response(text, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
