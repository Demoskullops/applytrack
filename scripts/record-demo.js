/* Developer helper: records the short demo screencast (desktop, tablet, phone) with on-screen subtitles.
   Requires `playwright` and `ffmpeg` (not runtime dependencies of the app). */
const { chromium } = require('playwright');
const fs = require('fs');
const { execSync } = require('child_process');

const BASE = process.env.BASE || 'http://localhost:3100';
const TMP = '/tmp/applytrack-video';
const OUT = process.argv[2] || 'demo.mp4';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/** Show a subtitle bar at the top of the page. */
async function caption(page, text) {
  await page.evaluate((t) => {
    let c = document.getElementById('__cap');
    if (!c) {
      c = document.createElement('div');
      c.id = '__cap';
      c.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);max-width:92%;z-index:2147483647;' +
        'background:rgba(26,27,46,.93);color:#fff;font:600 20px/1.3 Segoe UI,Arial,sans-serif;padding:10px 18px;' +
        'border-radius:10px;text-align:center;box-shadow:0 4px 18px rgba(0,0,0,.3);pointer-events:none';
      document.body.appendChild(c);
    }
    c.textContent = t;
  }, text);
}
const smoothScroll = (page, y) => page.evaluate((v) => window.scrollBy({ top: v, behavior: 'smooth' }), y);
let browser;

async function record(name, contextOptions, script) {
  const ctx = await browser.newContext({ ...contextOptions, recordVideo: { dir: TMP, size: contextOptions.viewport } });
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.waitForSelector('.card');
  await script(page);
  const video = page.video();
  await ctx.close();
  fs.renameSync(await video.path(), `${TMP}/${name}.webm`);
}

/** Drag a card to a column with the real mouse. */
async function dragCard(p, cardText, status) {
  const card = await p.locator(`.card:has-text("${cardText}") .card-title`).boundingBox();
  const target = await p.locator(`.column[data-status="${status}"] h2`).boundingBox();
  await p.mouse.move(card.x + 10, card.y + 8); await p.mouse.down();
  await p.mouse.move(card.x + 40, card.y + 40, { steps: 8 });
  await p.mouse.move(target.x + 40, target.y + 60, { steps: 25 });
  await p.mouse.up();
}

(async () => {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(TMP, { recursive: true });
  browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

  await record('1-desktop', { viewport: { width: 1280, height: 720 } }, async (p) => {
    await caption(p, 'Desktop view: ApplyTrack tracks job applications in Germany'); await sleep(3500);
    await caption(p, '1) Kanban board: one column per status'); await sleep(3000);
    await caption(p, '2) Search and filter (GET /api/applications)');
    await p.click('#q'); await p.type('#q', 'Hamburg', { delay: 130 }); await sleep(2200);
    await p.fill('#q', ''); await p.dispatchEvent('#q', 'input'); await sleep(1200);
    await caption(p, '3) Add a new application (POST /api/applications)');
    await p.click('#newBtn'); await sleep(900);
    await p.type('#fCompany', 'Havel Software GmbH', { delay: 60 });
    await p.type('#fPosition', 'Software Engineer (Backend)', { delay: 60 });
    await p.type('#fCity', 'Potsdam', { delay: 60 });
    await p.selectOption('#fSource', 'StepStone'); await p.selectOption('#fStatus', 'applied');
    await p.fill('#fFollow', inDays(5)); await p.check('#fCv'); await p.check('#fLetter'); await sleep(1200);
    await p.click('#saveBtn'); await p.waitForSelector('.card:has-text("Havel Software")'); await sleep(2200);
    await caption(p, '4) Drag a card to a new status (PATCH /api/applications/:id/status)');
    await sleep(1200);
    await dragCard(p, 'Rheinwerk', 'interview'); await sleep(2800);
    await caption(p, '5) Click a card to edit it, including documents and notes');
    await p.click('.card:has-text("Elbe Digital") .card-main'); await sleep(3200);
    await p.click('#cancelBtn'); await sleep(600);
    await caption(p, '6) Statistics and follow-up reminders update automatically (GET /api/stats)');
    await p.evaluate(() => document.querySelector('.insights').scrollIntoView({ behavior: 'smooth', block: 'end' })); await sleep(4500);
  });

  await record('2-tablet', { viewport: { width: 768, height: 1024 } }, async (p) => {
    await caption(p, 'Tablet view (768 px): the board uses two columns'); await sleep(3500);
    await smoothScroll(p, 700); await sleep(3000);
  });

  await record('3-phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, async (p) => {
    await caption(p, 'Phone view (390 px): one column'); await sleep(3200);
    await smoothScroll(p, 600); await sleep(2200);
    await caption(p, 'Arrow buttons move a card on touch screens');
    await p.click('.card:has-text("Isar") .move >> nth=1'); await sleep(2500);
    await caption(p, 'Tap a card to edit it');
    await p.click('.card:has-text("Nordlicht") .card-main'); await sleep(3000);
  });
  await browser.close();

  const norm = (n) => `ffmpeg -y -i ${TMP}/${n}.webm -vf "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0x1a1b2e,fps=25,format=yuv420p" -an -c:v libx264 -preset veryfast -crf 24 ${TMP}/${n}.mp4`;
  ['1-desktop', '2-tablet', '3-phone'].forEach((n) => execSync(norm(n), { stdio: 'ignore' }));
  fs.writeFileSync(`${TMP}/list.txt`, ['1-desktop', '2-tablet', '3-phone'].map((n) => `file '${TMP}/${n}.mp4'`).join('\n'));
  execSync(`ffmpeg -y -f concat -safe 0 -i ${TMP}/list.txt -c copy ${OUT}`, { stdio: 'ignore' });
  console.log('Saved', OUT);
})();
