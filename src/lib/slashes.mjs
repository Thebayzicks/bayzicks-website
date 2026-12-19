// GitHub Pages opens /class but gives an error for /class/. After each build,
// this adds a small page at the "/" address that sends people to the right one.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const addSlashAddresses = () => ({
  name: 'slash-addresses',
  hooks: {
    'astro:build:done': ({ dir }) => {
      const root = fileURLToPath(dir);
      for (const file of fs.readdirSync(root, { recursive: true }).map(String)) {
        if (!file.endsWith('.html') || /(^|[\\/])(index|404)\.html$/.test(file) || /^google/.test(file)) continue;
        const html = fs.readFileSync(path.join(root, file), 'utf8');
        const address = '/' + file.replace(/\\/g, '/');
        const folder = path.join(root, file.replace(/\.html$/, ''));
        if (fs.existsSync(path.join(folder, 'index.html'))) continue;
        fs.mkdirSync(folder, { recursive: true });
        // An old address already sends people on, so its page is simply copied.
        fs.writeFileSync(path.join(folder, 'index.html'), html.includes('http-equiv="refresh"') ? html
          : `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Opening the page</title><meta name="robots" content="noindex"><link rel="canonical" href="https://bayzicks.com${address.replace(/\.html$/, '')}"><meta http-equiv="refresh" content="0;url=${address}"></head><body><a href="${address}">Open the page</a></body></html>`);
      }
    },
  },
});
