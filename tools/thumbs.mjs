// Draws the pictures on the choosing screen: one plant, once in every style.
//
//   node tools/thumbs.mjs [look ...]      (needs Playwright and Chromium)

import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Engine } from '../src/engine.js';
import { LOOKS } from '../src/looks.js';

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire('/')('playwright')); }

const PORT = 5190 + Math.floor(Math.random() * 500);
const e = new Engine('thumb:7', 'thumb:7');
e.start();
for (let i = 0; i < 9; i++) e.answer(e.prompt.options ? { index: i % e.prompt.options.length } : { t: 0.6 });

const out = new URL('../assets/looks/', import.meta.url);
mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, [new URL('serve.js', import.meta.url).pathname, String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const browser = await chromium.launch();
try {
  for (const look of process.argv.length > 2 ? process.argv.slice(2) : LOOKS.map((l) => l.id)) {
    e.look = look;
    const page = await browser.newPage({ viewport: { width: 480, height: 600 }, serviceWorkers: 'block' });
    await page.addInitScript((s) => localStorage.setItem('flower.save.v1', s), JSON.stringify(e.toJSON()));
    await page.goto(`http://localhost:${PORT}/index.html`);
    await page.waitForFunction(() => window.flower?.frames > 3, null, { timeout: 280000 });
    const data = await page.evaluate(async () => {
      for (let i = 0; i < 3; i++) await window.flower.capture();
      const img = new Image();
      img.src = await window.flower.capture();
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 320; c.height = 400;
      c.getContext('2d').drawImage(img, 0, 0, 320, 400);
      return c.toDataURL('image/jpeg', 0.82);
    });
    writeFileSync(new URL(`${look}.jpg`, out), Buffer.from(data.split(',')[1], 'base64'));
    console.log(look);
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
