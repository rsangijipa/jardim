import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { buildComponentCatalog } from './src/scene/ComponentRegistry';

const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

function addPortalBridge(html: string, study: string): string {
  const injection = '<link rel="stylesheet" href="/garden-portal-theme.css">\n' +
    '<script defer src="/garden-portal-theme.js"></script>\n';
  const runtime = `<script src="/garden-study.js" data-study="${study}"></script>
`;
  html = html.replace(/<head(?:\s[^>]*)?>/i, (head) => head + '\n' + runtime);
  // Standalone launcher additions refer to files that are absent in this garden.
  html = html.replace(/<!-- barra-imersiva -->[\s\S]*?<!-- \/barra-imersiva -->/g, '')
    .replace(/<link rel="stylesheet" href="\.\.\/_kit\/s3d-kit\.css"\s*\/?>/g, '');
  return /<\/head\s*>/i.test(html)
    ? html.replace(/<\/head\s*>/i, (tag) => injection + tag)
    : injection + html;
}

function gardenStudies(): Plugin {
  const root = __dirname;
  const studies = new Map(buildComponentCatalog().map(({ id, entryUrl }) => [
    decodeURIComponent(entryUrl).slice(1), id,
  ]));
  const entries = [...studies.keys()];
  const locations = new Set(entries.map((entry) => entry.split('/').length === 2 ? entry : path.posix.dirname(entry)));
  const previewIndex = () => JSON.stringify([...studies.values()].filter((id) =>
    fs.existsSync(path.join(root, 'public', 'estudos', id, 'previa.webp'))));
  let output: string;

  return {
    name: 'garden-studies',
    configResolved(config) {
      output = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        if (url === '/garden-preview-index.json') {
          res.setHeader('Content-Type', mimeTypes['.json']);
          res.end(previewIndex());
          return;
        }
        if (!url.startsWith('/componentes/') || url.startsWith('/componentes/_kit/')) return next();
        let relative: string;
        try {
          relative = decodeURIComponent(url.slice(1));
        } catch {
          res.writeHead(400).end();
          return;
        }
        if (relative.includes('\\') || relative.split('/').some((part) => part === '..' || part === '.')) {
          res.writeHead(400).end();
          return;
        }
        if (![...locations].some((location) => relative === location || relative.startsWith(location + '/'))) return next();
        const file = path.resolve(root, relative);
        if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
          res.writeHead(404).end();
          return;
        }
        res.setHeader('Content-Type', mimeTypes[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
        const study = studies.get(relative);
        if (study) return void res.end(addPortalBridge(fs.readFileSync(file, 'utf8'), study));
        fs.createReadStream(file).pipe(res);
      });
    },
    writeBundle() {
      fs.writeFileSync(path.join(output, 'garden-preview-index.json'), previewIndex());
      for (const location of locations) {
        const source = path.resolve(root, location);
        const target = path.resolve(output, location);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.cpSync(source, target, { recursive: true });
      }
      for (const entry of entries) {
        const target = path.resolve(output, entry);
        fs.writeFileSync(target, addPortalBridge(fs.readFileSync(target, 'utf8'), studies.get(entry)!));
      }
    },
  };
}

export default defineConfig({
  plugins: [gardenStudies()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'vendor-three';
        },
      },
    },
  },
});
