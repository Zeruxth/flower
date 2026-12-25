// Plays the real page in a browser, from choosing a style to the gallery.
//
//   node tools/play.mjs [folder for screenshots] [only games whose name has this]
//
// Needs Playwright and Chromium.

import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire('/')('playwright')); }

const SHOTS = process.argv[2];
const PORT = 5700 + Math.floor(Math.random() * 200);
const HOME = `http://localhost:${PORT}/index.html`;
const server = spawn(process.execPath, [new URL('serve.js', import.meta.url).pathname, String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const browser = await chromium.launch();

const must = (ok, what) => { if (!ok) throw new Error(what); };
const shot = (p, name) => (SHOTS ? p.screenshot({ path: `${SHOTS}/${name}.png` }) : null);
const saved = (p, key) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);
const asking = (p) => p.waitForSelector('#prompt-panel:not([hidden])', { timeout: 60000 });
const choose = async (p, name) => { await p.click(`.style:has-text("${name}")`); await asking(p); };
/** Answer until the plant has taken `n`, without waiting to be shown each one bloom. */
async function answer(p, n) {
  for (let i = 0; i < n; i++) {
    await asking(p);
    const was = await p.evaluate(() => JSON.parse(localStorage.getItem('flower.save.v1')).history.length);
    if (await p.locator('.choice').count()) await p.locator('.choice').first().click();
    else {
      await p.mouse.move(5 + i, 300);
      await p.evaluate(() => window.flower.answer({ t: 0.7 }));
    }
    await p.waitForFunction((k) => (JSON.parse(localStorage.getItem('flower.save.v1'))?.history.length ?? 0) > k, was);
  }
  await asking(p);
}
async function fresh(query = '', viewport = { width: 1100, height: 720 }) {
  const ctx = await browser.newContext({ viewport });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') p.errors.push(m.text()); });
  // (the warning about drawing without a graphics card, which a test machine gets)
  await p.addInitScript(() => setInterval(() => document.querySelector('[role="status"]')?.remove(), 100));
  await p.goto(HOME + query);
  return p;
}

const games = {
  async 'a whole game, then the gallery, then no network'() {
    const p = await fresh();
    await p.waitForSelector('#choose:not([hidden])');
    must(await p.locator('.style').count() === 12, 'not twelve styles');
    must(!(await p.isVisible('#prompt-panel')), 'a question before a style');
    await p.waitForTimeout(900);
    await shot(p, 'choose');
    await choose(p, 'Illustrated');
    must(await p.locator('.looks').count() === 0, 'the style could be changed during the game');
    await answer(p, 5);
    await shot(p, 'game');
    const before = await saved(p, 'flower.save.v1');
    must(before.look === 'print', `saved as ${before.look}`);
    await p.reload();
    await asking(p);
    must((await saved(p, 'flower.save.v1')).look === 'print', 'the style changed on a reload');
    await p.click('#finish');
    must(!(await p.isVisible('#ending-inherited')), 'told it was inherited');
    await p.click('#ending-go');
    must((await p.textContent('#last-question')) === 'What do you see of yourself in what you grew?', 'wrong question');
    await p.fill('#plant-name', 'משהו שלי');
    await p.fill('#plant-reflection', 'It leans the way I do.');
    await p.waitForTimeout(900);
    await shot(p, 'reflection');
    await p.click('#seal');
    const plant = JSON.stringify((await saved(p, 'flower.save.v1')).plant);
    await p.click('#restyle .chip:has-text("Riso")');
    await p.waitForSelector('#restyle .chip[aria-pressed="true"]:has-text("Riso"):not([disabled])', { timeout: 60000 });
    must(JSON.stringify((await saved(p, 'flower.save.v1')).plant) === plant, 'a new style changed the plant');
    await p.waitForTimeout(1500);
    await shot(p, 'restyle');
    await p.click('#restyle-keep');
    await p.waitForSelector('#entry:not([hidden])', { timeout: 60000 });
    await p.waitForTimeout(900);
    await shot(p, 'entry');
    must((await p.textContent('#entry-name')) === 'משהו שלי', 'the name was lost');
    must((await p.textContent('#entry-reflection')) === 'It leans the way I do.', 'the reflection was lost');
    must((await saved(p, 'flower.save.v1')) === null, 'the finished game was kept as a game');
    must((await saved(p, 'flower.seed.v1')) === null, 'a finished game left a seed');
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.context().setOffline(true);
    await p.reload();
    await p.click('#choose-gallery');
    await p.waitForSelector('.hung-one');
    await p.waitForFunction(() => document.querySelector('.hung-one img').naturalWidth > 100);
    await shot(p, 'gallery');
    await p.click('.hung-one');
    must(await p.isVisible('#entry-reflection'), 'the gallery lost the reflection');
    await p.click('#entry-new');
    await choose(p, 'Clay');   // a style never opened before, with no network
    await p.waitForFunction(() => window.flower.frames > 2, null, { timeout: 60000 });
    must(!(await p.locator('[role="alert"]').count()), 'a new style would not start offline');
    return p;
  },

  async 'left behind, and taken up by the next player'() {
    const p = await fresh('?idle=14', { width: 640, height: 520 });
    await choose(p, 'Coloured Pencil');
    await answer(p, 3);
    const was = await saved(p, 'flower.save.v1');
    await p.waitForSelector('#choose:not([hidden])', { timeout: 30000 });
    const seed = await saved(p, 'flower.seed.v1');
    must(seed && seed.promptId === was.promptId, 'no seed, or another question');
    must((await saved(p, 'flower.save.v1')) === null, 'the plant left behind is still there');
    await choose(p, 'Aura');
    const now = await saved(p, 'flower.save.v1');
    must(now.promptId === was.promptId && now.history.length === 0, 'the next player got another question');
    must(now.plant.sections[0].segments.length === 2, 'the growth was not handed on');
    must((await saved(p, 'flower.seed.v1')) === null, 'the seed is still there to be taken again');
    must(!(await p.textContent('body')).includes("someone else's last"), 'told too early');
    await answer(p, 3);
    await p.click('#finish');
    must((await p.textContent('#ending-inherited')) === "Your first question was someone else's last.", 'never told');
    await shot(p, 'inherited');
    // and walked away from here, it is still hung, with no reflection
    await p.waitForSelector('#choose:not([hidden])', { timeout: 60000 });
    must((await saved(p, 'flower.seed.v1')) === null, 'a finished game left a seed');
    await p.click('#choose-gallery');
    await p.click('.hung-one');
    must(await p.isHidden('#entry-reflection'), 'an empty reflection has a place');
    return p;
  },

  async 'closed on an unfinished game, and opened much later'() {
    const p = await fresh('', { width: 640, height: 520 });
    await choose(p, 'Coloured Pencil');
    await answer(p, 2);
    await p.evaluate(() => localStorage.setItem('flower.touched.v1', String(Date.now() - 3600e3)));
    await p.goto(HOME);
    await p.waitForSelector('#choose:not([hidden])');
    must(await saved(p, 'flower.seed.v1'), 'no seed');
    // the next one dies, and is hung like any other
    await choose(p, 'Coloured Pencil');
    await answer(p, 1);
    await p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('flower.save.v1'));
      s.vit.dead = true;
      localStorage.setItem('flower.save.v1', JSON.stringify(s));
    });
    await p.reload();
    await asking(p);
    await p.evaluate(() => window.flower.answer({ index: 0, t: 0.5 }));
    // closed while dying, it has still died
    must((await saved(p, 'flower.save.v1')).ending === 'death', 'the death was not kept');
    await p.reload();
    must((await p.textContent('#ending-line')).startsWith('It has stopped growing'), 'wrong ending');
    must(await p.isVisible('#ending-inherited'), 'never told');
    await p.click('#ending-go');
    await p.click('#seal');
    await p.click('#restyle-keep');
    await p.waitForSelector('#entry:not([hidden])', { timeout: 60000 });
    must((await p.textContent('#entry-summary')).includes('it died'), 'the summary does not say so');
    return p;
  },

  async 'holding on completes itself; a phone fits'() {
    const p = await fresh('', { width: 390, height: 780 });
    await p.waitForTimeout(900);
    await shot(p, 'phone-choose');
    await choose(p, 'Aura');
    // put a hold on the table, as a saved game would
    await p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('flower.save.v1'));
      s.promptId = 'until-certain';
      localStorage.setItem('flower.save.v1', JSON.stringify(s));
    });
    await p.reload();
    const c = p.locator('.action-stage');
    await c.waitFor();
    const b = await c.boundingBox();
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await p.mouse.down();
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('flower.save.v1')).history.length === 1, null, { timeout: 12000 });
    const h = (await saved(p, 'flower.save.v1')).history[0];
    must(h.t === 1 && h.label === 'held 7.0s', `took it as ${h.label}`);
    await p.mouse.up();
    await answer(p, 4);
    await shot(p, 'phone-game');
    await p.click('#finish');
    await p.click('#ending-go');
    await p.waitForTimeout(900);
    await shot(p, 'phone-reflection');
    await p.click('#seal');
    await p.waitForTimeout(1500);
    await shot(p, 'phone-restyle');
    await p.click('#restyle-keep');
    await p.waitForSelector('#entry:not([hidden])', { timeout: 60000 });
    await p.waitForTimeout(900);
    await shot(p, 'phone-entry');
    must(await p.isHidden('#entry-reflection'), 'an empty reflection has a place');
    return p;
  },
};

const results = await Promise.all(Object.entries(games).filter(([n]) => n.includes(process.argv[3] ?? '')).map(async ([name, play]) => {
  try {
    const p = await play();
    const errors = p.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e));
    if (errors.length) throw new Error(errors[0]);
    return `  ok    ${name}`;
  } catch (err) { process.exitCode = 1; return `  FAIL  ${name}: ${err.message.split('\n').slice(0, 9).join(' ')}`; }
}));
console.log(results.join('\n'));
await browser.close();
server.kill();
