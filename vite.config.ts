import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react-swc';
import fs from 'fs';
import path from 'path';
import { staticPages } from './scripts/staticPages';

/**
 * Everything the SPA cannot do for itself.
 *
 * 1. `404.html`. GitHub Pages serves static files and has no rewrite rules, so
 *    a request for a client route like `/switch` finds no file and gets GitHub's
 *    own 404 — the React router never runs. Pages does serve a `404.html` when
 *    one exists, so copying the built `index.html` there turns every unmatched
 *    path into the app, which then reads `location.pathname` and routes. It has
 *    to be a copy of the *built* index (hashed asset URLs), not the source one.
 *
 * 2. Static `privacy.html`, `terms.html`, `/guides/*`, `sitemap.xml`,
 *    `robots.txt` — see scripts/staticPages.ts for why these must exist without
 *    JavaScript.
 *
 * These are emitted in `closeBundle`, after Vite has written the output, so the
 * index.html being copied is the finished one.
 *
 * Note the ordering consequence: GitHub Pages resolves an extensionless request
 * to a matching `.html` file before falling back to 404.html, so `/privacy`
 * serves the generated static page while `/switch` falls through to the app.
 * That is the intent — the legal pages should not require JS, and both routes
 * still exist in the SPA for in-app navigation.
 */
function staticSite(outDir: string): Plugin {
  return {
    name: 'haply-static-site',
    apply: 'build',
    closeBundle() {
      const root = path.resolve(__dirname, outDir);
      const index = path.join(root, 'index.html');
      if (!fs.existsSync(index)) {
        this.error(`static-site: ${index} was not built; cannot create the SPA fallback`);
      }
      fs.copyFileSync(index, path.join(root, '404.html'));

      // /switch is an app screen people search for. Falling through to 404.html
      // showed it, but with a "not found" status that search engines drop.
      const html = fs.readFileSync(index, 'utf8');
      const title = 'Is Your Dating Site Closing? A New Home for Divorced Singles | Freshly';
      const about = 'If EliteSingles, SilverSingles or another dating site you used has closed, Freshly is a free community for divorced and legally separated people, 21+.';
      const page = html
        .replace(/<title>.*?<\/title>/s, `<title>${title}</title>`)
        .replace(/(<meta name="description" content=")[^"]*/, `$1${about}`)
        .replace(/(<link rel="canonical" href=")[^"]*/, '$1https://happilyeverafteragain.com/switch')
        .replace(/(<meta property="og:url" content=")[^"]*/, '$1https://happilyeverafteragain.com/switch')
        .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*/g, `$1${title}`)
        .replace(/(<meta (?:property="og:description"|name="twitter:description") content=")[^"]*/g, `$1${about}`);
      fs.mkdirSync(path.join(root, 'switch'), { recursive: true });
      fs.writeFileSync(path.join(root, 'switch.html'), page);
      fs.writeFileSync(path.join(root, 'switch', 'index.html'), page);

      for (const file of staticPages()) {
        const dest = path.join(root, file.fileName);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, file.source);
      }
    }
  };
}

/**
 * Limits what the page may load or talk to, so injected markup has nowhere to
 * send what it steals. GitHub Pages can't set headers, hence the meta tag; it
 * can't express frame-ancestors, which src/main.tsx covers.
 */
function contentSecurityPolicy(): Plugin {
  const api = new URL(process.env.VITE_SUPABASE_URL || 'https://ignlircqmifvmxnmwjks.supabase.co');
  // Turnstile, the "are you human" check in src/haply/botCheck.ts.
  const turnstile = 'https://challenges.cloudflare.com';
  const paypal = 'https://www.paypal.com https://www.paypalobjects.com';
  // The apps serve these same files from their own local address.
  const app = process.env.HAPLY_APP ? ' capacitor://localhost https://localhost' : '';
  const policy = [
    `default-src 'self'${app}`,
    `script-src 'self'${app} ${paypal} ${turnstile}`,
    `style-src 'self'${app} 'unsafe-inline'`,
    `font-src 'self'${app}`,
    `img-src 'self'${app} data: blob: ${api.origin} https://www.paypalobjects.com`,
    `connect-src 'self'${app} ${api.origin} ${api.protocol === 'https:' ? 'wss' : 'ws'}://${api.host} ${paypal}`,
    `frame-src ${paypal} ${turnstile}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'"
  ].join('; ');
  return {
    name: 'haply-csp',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }]
  };
}

/** The bundled icon font holds only the icons in use, and a missing one shows as a word. */
function iconsAreBundled(): Plugin {
  return {
    name: 'haply-icons',
    apply: 'build',
    buildStart() {
      const have = new Set(fs.readFileSync('public/fonts/icons.txt', 'utf8').split('\n'));
      const missing = new Set<string>();
      for (const f of fs.readdirSync('src/haply').filter((n) => n.endsWith('.tsx') || ['data.ts', 'journey.ts'].includes(n))) {
        const src = fs.readFileSync(path.join('src/haply', f), 'utf8');
        for (const m of src.matchAll(/(?:<Ic name=|\bicon: |\bicon=)["']([a-z0-9_]+)["']/g)) if (!have.has(m[1])) missing.add(m[1]);
      }
      if (missing.size) this.error(`Icons not in public/fonts: ${[...missing].join(', ')}. Run scripts/build-icon-font.py.`);
    }
  };
}

const OUT_DIR = 'build';

export default defineConfig({
  base: '/',
  plugins: [react(), iconsAreBundled(), contentSecurityPolicy(), staticSite(OUT_DIR)],
  resolve: {
    extensions: ['.js', '.jsx', '.ts', '.tsx', '.json'],
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  build: {
    // Oldest phones and browsers the site and apps promise to run on.
    target: ['es2020', 'safari15', 'ios15', 'chrome87', 'firefox90', 'edge88'],
    outDir: OUT_DIR
  },
  server: {
    port: 3000,
    open: true
  }
});
