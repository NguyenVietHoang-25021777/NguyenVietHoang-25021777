import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 4173;

function renderModeSection(readmeHtml, mode) {
  // Rewrite <picture> elements to directly render the requested theme's SVG in an <img>.
  const replaced = readmeHtml.replace(
    /<picture>[\s\S]*?<img\s+alt="([^"]*)"\s+src="profile\/cards\/([^"]+)-light\.svg"\s+width="([^"]+)">[\s\S]*?<\/picture>/g,
    (_, alt, name, width) => `<img alt="${alt}" src="/profile/cards/${name}-${mode}.svg" width="${width}">`
  );
  const bg = mode === 'dark' ? '#0d1117' : '#ffffff';
  const border = mode === 'dark' ? '#30363d' : '#d0d7de';
  const text = mode === 'dark' ? '#e6edf3' : '#1f2328';
  const sub = mode === 'dark' ? '#8b949e' : '#656d76';
  return `
  <section class="panel" data-mode="${mode}" style="background:${bg};border-color:${border};color:${text}">
    <header class="panel-bar" style="border-color:${border};color:${sub}">
      <span><strong>NguyenVietHoang-25021777</strong> / README.md</span>
      <span class="badge" style="border-color:${border}">${mode.toUpperCase()} MODE &middot; 896px GitHub width</span>
    </header>
    <article class="readme-body">${replaced}</article>
  </section>`;
}

function renderIndexPage() {
  const readme = readFileSync(resolve(ROOT, 'README.md'), 'utf8');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>GitHub Profile README Preview — Light &amp; Dark</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 16px 64px;
      background: #161b22;
      color: #e6edf3;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .toolbar {
      max-width: 960px;
      margin: 0 auto 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .toolbar h1 { font-size: 16px; margin: 0; font-weight: 600; }
    .controls { display: flex; gap: 8px; }
    .controls button {
      background: #21262d;
      color: #e6edf3;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 6px 12px;
      font: inherit;
      font-size: 13px;
      cursor: pointer;
    }
    .controls button.active { background: #e1141a; border-color: #e1141a; color: #fff; }
    .stack {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 32px;
    }
    .panel {
      width: 100%;
      max-width: 960px;
      border: 1px solid;
      border-radius: 8px;
      overflow: hidden;
    }
    .panel.hidden { display: none; }
    .panel-bar {
      padding: 10px 20px;
      border-bottom: 1px solid;
      font-size: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .badge {
      padding: 2px 8px;
      border: 1px solid;
      border-radius: 999px;
      font-size: 11px;
    }
    .readme-body {
      max-width: 896px;
      margin: 0 auto;
      padding: 28px 32px;
    }
    .readme-body p {
      margin: 0 0 12px;
      line-height: 0;
    }
    .readme-body p:last-child { margin-bottom: 0; }
    .readme-body a { text-decoration: none; }
    .readme-body img {
      max-width: 100%;
      height: auto;
      vertical-align: middle;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <h1>GitHub Profile README Preview</h1>
    <div class="controls">
      <button type="button" class="active" data-view="both">Both</button>
      <button type="button" data-view="light">Light only</button>
      <button type="button" data-view="dark">Dark only</button>
    </div>
  </div>
  <main class="stack">
    ${renderModeSection(readme, 'light')}
    ${renderModeSection(readme, 'dark')}
  </main>
  <script>
    const buttons = document.querySelectorAll('[data-view]');
    const panels = document.querySelectorAll('.panel');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        buttons.forEach((b) => b.classList.toggle('active', b === btn));
        panels.forEach((p) => p.classList.toggle('hidden', view !== 'both' && p.dataset.mode !== view));
      });
    });
  </script>
</body>
</html>`;
}

const server = createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/' || urlPath === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(renderIndexPage());
    return;
  }

  if (urlPath.startsWith('/profile/cards/') && extname(urlPath) === '.svg') {
    const filePath = resolve(ROOT, urlPath.slice(1));
    if (filePath.startsWith(resolve(ROOT, 'profile/cards')) && existsSync(filePath)) {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(readFileSync(filePath));
      return;
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}/`);
});
