import type { APIRoute } from 'astro';
import { brand } from '../../data/brand';
import { themes } from '../../lib/themes';

export const GET: APIRoute = () => {
  const body = {
    name: brand.name,
    tagline: brand.tagline,
    description: brand.description,
    url: brand.url,
    author: brand.author,
    repository: brand.repository,
    writing: brand.writing,
    colors: brand.colors,
    fonts: brand.fonts,
    assets: brand.assets,
    themes: themes.map((theme) => ({
      id: theme.id,
      name: theme.name,
      description: theme.description,
      pdfFont: theme.font === 'serif' ? brand.fonts.pdfSerif : brand.fonts.pdfSans,
      colors: theme.colors,
    })),
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
