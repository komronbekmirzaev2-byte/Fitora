// Production server: serves the built app from dist/ and the AI proxy under /api. Run: `npm run build && npm start`.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi, aiConfigured } from './stylist.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// tiny .env loader (no dependency): KEY=value lines, existing environment wins
try {
  for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
} catch {
  /* no .env */
}
const dist = path.join(root, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon' };

const server = http.createServer(async (req, res) => {
  try {
    if (await handleApi(req, res)) return;
    let p = decodeURIComponent((req.url || '/').split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    let file = path.join(dist, path.normalize(p));
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
    res.setHeader('content-type', MIME[path.extname(file)] || 'application/octet-stream');
    if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('cache-control', 'public, max-age=31536000, immutable');
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    res.statusCode = 500;
    res.end('Server error');
  }
});
const port = +process.env.PORT || 8080;
server.listen(port, () => console.log(`FITORA on http://localhost:${port}  (AI stylist: ${aiConfigured(process.env) ? 'configured' : 'NOT configured – set ANTHROPIC_API_KEY'})`));
