// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { readdirSync, readFileSync } from 'node:fs';

/**
 * <lastmod> per URL voor de sitemap — alleen waar we een échte datum hebben.
 * Kennisbankpagina's: frontmatter `gecontroleerd` (inhoudelijk nagelopen) —
 * dezelfde datum die dateModified in het Article-schema vult. Zonder
 * `gecontroleerd` geen lastmod: het schema valt dan terug op
 * LAATST_BIJGEWERKT, en twee verschillende datums zouden elkaar tegenspreken. /stroomprijzen-vandaag/ verandert elke build (dagelijkse prijzen) en
 * krijgt de builddatum. Overige pagina's krijgen géén lastmod: een verzonnen
 * datum leert Google het veld te negeren.
 */
function lastmodPerPad() {
  /** @type {Map<string, string>} */
  const kaart = new Map();
  const map = new URL('./src/content/pages/', import.meta.url);
  for (const bestand of readdirSync(map)) {
    if (!bestand.endsWith('.mdx') || bestand.startsWith('_')) continue;
    const tekst = readFileSync(new URL(bestand, map), 'utf-8');
    const fm = tekst.split(/^---\s*$/m)[1] ?? '';
    const veld = (/** @type {string} */ naam) =>
      fm.match(new RegExp(`^${naam}:\\s*['"]?(\\d{4}-\\d{2}-\\d{2})`, 'm'))?.[1];
    const datum = veld('gecontroleerd');
    if (datum) kaart.set(`/${bestand.replace(/\.mdx$/, '')}/`, datum);
  }
  kaart.set('/stroomprijzen-vandaag/', new Date().toISOString().slice(0, 10));
  return kaart;
}
const LASTMOD = lastmodPerPad();

/**
 * Interne werkpagina's (zoals /concepten) bestaan alleen tijdens ontwikkeling
 * en op Vercel-previews. Het bestand heet `_concepten.astro`: Astro routeert
 * niets dat met een underscore begint, dus in een productiebuild wordt de
 * pagina niet gegenereerd — er is niets om af te schermen.
 *
 * Vercel zet VERCEL_ENV op 'preview' of 'production'; lokaal is die leeg, dus
 * een lokale `npm run build` gedraagt zich als productie.
 */
/** @returns {import('astro').AstroIntegration} */
function internePaginas() {
  return {
    name: 'interne-paginas',
    hooks: {
      'astro:config:setup': ({ command, injectRoute, logger }) => {
        const preview = process.env.VERCEL_ENV === 'preview';
        if (command !== 'dev' && !preview) {
          logger.info('Interne pagina /concepten wordt NIET gebouwd (productie).');
          return;
        }
        injectRoute({
          pattern: '/concepten',
          entrypoint: './src/pages/_concepten.astro',
        });
        logger.info('Interne pagina /concepten is beschikbaar.');
      },
    },
  };
}

// https://astro.build/config
export default defineConfig({
  site: 'https://thuisbatterijrekenaar.nl',
  output: 'static',
  // Eén canonieke URL-vorm. Zonder deze regel is de standaard 'ignore' en
  // serveert Vercel zowel /pagina als /pagina/ met 200 — Search Console zag
  // die als twee URL's en splitste het signaal.
  trailingSlash: 'always',
  integrations: [
    react(),
    mdx(),
    internePaginas(),
    // Extra vangnet: mocht de pagina ooit tóch gebouwd worden, dan blijft ze
    // uit de sitemap (net als de noindex-tag en de robots.txt-regel).
    sitemap({
      filter: (page) => !page.includes('/concepten'),
      serialize(item) {
        const datum = LASTMOD.get(new URL(item.url).pathname);
        return datum ? { ...item, lastmod: datum } : item;
      },
    }),
  ],

  vite: {
    plugins: [tailwindcss()]
  }
});