/**
 * Search and link-preview metadata for the public Advantage pages.
 *
 * advantagebjjtimer.com is a single-page app: every route is answered with the
 * same index.html shell, and each page only sets its own title (and canonical)
 * after JavaScript runs. Link-preview crawlers (iMessage, Facebook, X, Slack,
 * WhatsApp) and many AI crawlers do not run JavaScript, so every route showed
 * the homepage title, the homepage description, a canonical pointing at "/",
 * and no Open Graph or Twitter tags at all.
 *
 * The edge middleware (functions/_middleware.ts) now writes the right <head>
 * tags into the HTML it sends for each public page, before any script runs.
 * Nothing on screen changes: only <head> metadata is touched.
 */

import { CANONICAL_SITE_ORIGIN, canonicalPath, canonicalUrlForPath } from './canonicalUrl.ts';

export const SEO_APP_STORE_URL = 'https://apps.apple.com/us/app/advantage-bjj-scoreboard/id6838547390';

export const SEO_OG_IMAGE_PATH = '/storefront/scoreboard.png';
export const SEO_OG_IMAGE_URL = `${CANONICAL_SITE_ORIGIN}${SEO_OG_IMAGE_PATH}`;
export const SEO_OG_IMAGE_WIDTH = 1280;
export const SEO_OG_IMAGE_HEIGHT = 720;
export const SEO_OG_IMAGE_ALT = 'Advantage BJJ scoreboard showing the blue and white competitors, points, advantages, penalties, and the match clock';

export const SEO_SITE_NAME = 'Advantage BJJ Scoreboard';

export type SeoPageMeta = {
  path: string;
  title: string;
  description: string;
  /** Include the SoftwareApplication structured data on this page. */
  structuredData: boolean;
};

/** Public pages that get their own server-sent title, description, and share tags. */
export const SEO_PAGES: readonly SeoPageMeta[] = [
  {
    path: '/',
    title: 'Advantage BJJ Scoreboard: BJJ Scoreboard, Round Timer & Mock Tournaments',
    description:
      'Advantage is a live, tournament-style BJJ scoreboard, round timer, and mock tournament bracket app for coaches, referees, and academies, with hands-free voice control for the timers.',
    structuredData: true,
  },
  {
    path: '/offer',
    title: 'Holiday Launch · 50% Off | Advantage',
    description:
      'Advantage is half off for the holiday launch on the App Store, Google Play, and the web: a live, tournament-style BJJ scoreboard, round timer, and mock tournament brackets.',
    structuredData: false,
  },
  {
    path: '/app-store',
    title: 'Advantage BJJ Scoreboard for iPhone and iPad',
    description:
      'Advantage BJJ Scoreboard for iPhone and iPad: a live, tournament-style BJJ scoreboard, round timer, and mock tournament brackets, with hands-free voice control for the timers.',
    structuredData: true,
  },
  {
    path: '/faq',
    title: 'FAQ | Advantage BJJ Scoreboard',
    description:
      'Answers about Advantage: buying and restoring the BJJ scoreboard, round timer, and mock tournament brackets, voice commands for the timers, skins, and using it on your phone.',
    structuredData: false,
  },
  {
    path: '/buy',
    title: 'Buy Advantage BJJ Scoreboard',
    description:
      'Buy Advantage: a one-time US $19.99 unlock or US $1.99 per month for the live, tournament-style BJJ scoreboard, round timer, and mock tournament brackets.',
    structuredData: false,
  },
];

export function seoPageForPath(pathname: string): SeoPageMeta | null {
  const path = canonicalPath(pathname);
  return SEO_PAGES.find((page) => page.path === path) ?? null;
}

/**
 * Languages the public website ships translations for (src/locales/site-*.json):
 * English, Brazilian Portuguese, Latin American Spanish, European Spanish, Japanese.
 */
export const SEO_LANGUAGES = ['en', 'pt-BR', 'es-419', 'es-ES', 'ja'] as const;

export const SEO_APP_DESCRIPTION =
  'Advantage BJJ Scoreboard is a live, tournament-style Brazilian jiu-jitsu scoreboard, round timer, and mock tournament app for coaches, referees, academies, and competitors. Score points, advantages, and penalties on a live scoreboard, run custom round timers with rest periods and a choice of skins, control the timers hands-free with voice commands, and build and run mock tournament brackets. Free preview on the web and as a free download on the App Store for iPhone and iPad.';

/** schema.org SoftwareApplication for Advantage. */
export function softwareApplicationJsonLd(): Record<string, unknown> {
  const publisher = {
    '@type': 'Organization',
    name: 'Advantage App, LLC',
    url: `${CANONICAL_SITE_ORIGIN}/`,
  };
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Advantage BJJ Scoreboard',
    alternateName: 'Advantage',
    applicationCategory: 'SportsApplication',
    operatingSystem: 'iOS, Web, Android (Web)',
    url: `${CANONICAL_SITE_ORIGIN}/`,
    downloadUrl: SEO_APP_STORE_URL,
    installUrl: SEO_APP_STORE_URL,
    sameAs: [SEO_APP_STORE_URL],
    image: SEO_OG_IMAGE_URL,
    description: SEO_APP_DESCRIPTION,
    inLanguage: [...SEO_LANGUAGES],
    offers: [
      {
        '@type': 'Offer',
        name: 'Free preview',
        price: '0',
        priceCurrency: 'USD',
        description: 'Free preview: try Advantage before you buy.',
      },
      {
        '@type': 'Offer',
        name: 'Advantage Unlock',
        price: '19.99',
        priceCurrency: 'USD',
        description: 'One-time unlock, yours to keep.',
        url: `${CANONICAL_SITE_ORIGIN}/buy`,
      },
      {
        '@type': 'Offer',
        name: 'Advantage Monthly',
        priceCurrency: 'USD',
        description: 'Monthly subscription that renews each month until cancelled.',
        url: `${CANONICAL_SITE_ORIGIN}/buy`,
        priceSpecification: {
          '@type': 'UnitPriceSpecification',
          price: '1.99',
          priceCurrency: 'USD',
          billingDuration: 'P1M',
        },
      },
    ],
    publisher,
    author: publisher,
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export const SEO_MARKER_ATTR = 'data-advantage-seo';

/**
 * Addresses left exactly as they are: the app shell file itself, which
 * Cloudflare Pages answers with a 308 to "/".
 */
const CANONICAL_SKIP_PATHS = new Set(['/index.html']);

/**
 * Give an app-shell page that is not one of the SEO pages its own canonical
 * URL in the raw HTML. index.html hardcodes the home canonical, so before this
 * every other page (for example /app-store/terms, /training, /restore) told
 * crawlers that do not run JavaScript that it was a copy of the home page.
 * Only the canonical tag changes: title, description, and the body stay as
 * they were. The URL is the clean https://www.advantagebjjtimer.com address,
 * with query strings and trailing slashes removed, the same rule the
 * client-side CanonicalLink uses.
 */
export function applyCanonicalHead(html: string, pathname: string): string {
  const path = canonicalPath(pathname);
  if (CANONICAL_SKIP_PATHS.has(path.toLowerCase())) return html;
  const headEnd = html.search(/<\/head>/i);
  if (headEnd < 0) return html;
  if (!/<div id="root"><\/div>/.test(html)) return html;

  const canonicalTag = `<link rel="canonical" href="${escapeHtml(canonicalUrlForPath(path))}" />`;
  let head = html.slice(0, headEnd);
  const rest = html.slice(headEnd);
  const canonRe = /<link\s+[^>]*rel="canonical"[^>]*>/gi;
  const found = head.match(canonRe) ?? [];
  if (found.length === 1 && found[0] === canonicalTag) return html;
  if (found.length > 0) {
    let replaced = false;
    head = head.replace(canonRe, () => {
      if (replaced) return '';
      replaced = true;
      return canonicalTag;
    });
  } else {
    head = `${head.trimEnd()}\n    ${canonicalTag}\n`;
  }
  return `${head}${rest}`;
}

type MetaTag = { attr: 'name' | 'property'; key: string; content: string };

export function seoMetaTags(page: SeoPageMeta): MetaTag[] {
  const url = canonicalUrlForPath(page.path);
  return [
    { attr: 'property', key: 'og:site_name', content: SEO_SITE_NAME },
    { attr: 'property', key: 'og:title', content: page.title },
    { attr: 'property', key: 'og:description', content: page.description },
    { attr: 'property', key: 'og:type', content: 'website' },
    { attr: 'property', key: 'og:url', content: url },
    { attr: 'property', key: 'og:image', content: SEO_OG_IMAGE_URL },
    { attr: 'property', key: 'og:image:secure_url', content: SEO_OG_IMAGE_URL },
    { attr: 'property', key: 'og:image:type', content: 'image/png' },
    { attr: 'property', key: 'og:image:width', content: String(SEO_OG_IMAGE_WIDTH) },
    { attr: 'property', key: 'og:image:height', content: String(SEO_OG_IMAGE_HEIGHT) },
    { attr: 'property', key: 'og:image:alt', content: SEO_OG_IMAGE_ALT },
    { attr: 'property', key: 'og:locale', content: 'en_US' },
    { attr: 'name', key: 'twitter:card', content: 'summary_large_image' },
    { attr: 'name', key: 'twitter:title', content: page.title },
    { attr: 'name', key: 'twitter:description', content: page.description },
    { attr: 'name', key: 'twitter:image', content: SEO_OG_IMAGE_URL },
    { attr: 'name', key: 'twitter:image:alt', content: SEO_OG_IMAGE_ALT },
  ];
}

/** The <head> block this module adds for a page. */
export function renderSeoHeadBlock(page: SeoPageMeta): string {
  const lines = seoMetaTags(page).map(
    (tag) => `    <meta ${tag.attr}="${tag.key}" content="${escapeHtml(tag.content)}" ${SEO_MARKER_ATTR} />`,
  );
  if (page.structuredData) {
    const json = JSON.stringify(softwareApplicationJsonLd()).replaceAll('<', '\\u003c');
    lines.push(`    <script type="application/ld+json" ${SEO_MARKER_ATTR}>${json}</script>`);
  }
  return lines.join('\n');
}

/**
 * Write a page's search and share metadata into an HTML document's <head>.
 * Returns the HTML unchanged when the path is not one of the SEO pages, when
 * the document is not the app shell, or when it was already rewritten.
 */
export function applySeoHead(html: string, pathname: string): string {
  const page = seoPageForPath(pathname);
  if (!page) return html;
  if (html.includes(SEO_MARKER_ATTR)) return html;
  const headEnd = html.search(/<\/head>/i);
  if (headEnd < 0) return html;
  if (!/<div id="root"><\/div>/.test(html)) return html;

  const canonical = canonicalUrlForPath(page.path);
  let head = html.slice(0, headEnd);
  const rest = html.slice(headEnd);

  const title = `<title>${escapeHtml(page.title)}</title>`;
  head = /<title>[\s\S]*?<\/title>/i.test(head) ? head.replace(/<title>[\s\S]*?<\/title>/i, title) : `${head}    ${title}\n`;

  const description = `<meta name="description" content="${escapeHtml(page.description)}" />`;
  const descRe = /<meta\s+name="description"[\s\S]*?\/?>/i;
  head = descRe.test(head) ? head.replace(descRe, description) : `${head}    ${description}\n`;

  const canonicalTag = `<link rel="canonical" href="${escapeHtml(canonical)}" />`;
  const canonRe = /<link\s+rel="canonical"[^>]*>/i;
  head = canonRe.test(head) ? head.replace(canonRe, canonicalTag) : `${head}    ${canonicalTag}\n`;

  return `${head.trimEnd()}\n${renderSeoHeadBlock(page)}\n  ${rest}`;
}

/** True when this request/response pair is an app-shell page we should tag. */
export function shouldApplySeoHead(request: Request, response: Response): boolean {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  if (response.status !== 200) return false;
  if (!/text\/html/i.test(response.headers.get('content-type') ?? '')) return false;
  return seoPageForPath(new URL(request.url).pathname) !== null;
}

/** Apply the page metadata to an HTML response, keeping its status and headers. */
export async function withSeoHead(request: Request, response: Response): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return response;
  if (response.status !== 200) return response;
  if (!/text\/html/i.test(response.headers.get('content-type') ?? '')) return response;
  const pathname = new URL(request.url).pathname;
  const html = await response.text();
  const next = seoPageForPath(pathname) !== null ? applySeoHead(html, pathname) : applyCanonicalHead(html, pathname);
  // Nothing to change (for example the separate /half-off page): send the same HTML and headers back.
  if (next === html) {
    return new Response(request.method === 'HEAD' ? null : html, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  }
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(request.method === 'HEAD' ? null : next, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
