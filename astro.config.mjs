import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://invoices.lostcause.dev',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    inlineStylesheets: 'never',
  },
  vite: {
    build: {
      // Inline scripts would be blocked by the `script-src 'self'` policy in Base.astro.
      assetsInlineLimit: 0,
    },
  },
});
