/* Developer helper: takes the screenshots used in the presentation. Requires `playwright` (not a runtime dependency). */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3100';
const OUT = __dirname + '/../docs/screenshots/';
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

  // ---- Desktop ----
  const d = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await d.goto(BASE);
  await d.waitForSelector('.card');
  await d.waitForTimeout(500);
  await d.screenshot({ path: OUT + 'desktop-board.png' });

  // Create a new application (form screenshot, then save)
  await d.click('#newBtn');
  await d.fill('#fCompany', 'Havel Software GmbH');
  await d.fill('#fPosition', 'Software Engineer (Backend)');
  await d.fill('#fCity', 'Potsdam');
  await d.selectOption('#fSource', 'StepStone');
  await d.selectOption('#fStatus', 'applied');
  await d.fill('#fSalary', '€65k');
  await d.fill('#fFollow', inDays(5));
  await d.fill('#fContact', 'Maria Schulz');
  await d.fill('#fNotes', 'Applied through the company portal.');
  await d.check('#fCv'); await d.check('#fLetter'); await d.check('#fCerts');
  await d.waitForTimeout(300);
  await d.screenshot({ path: OUT + 'desktop-form.png' });
  await d.click('#saveBtn');
  await d.waitForSelector('.card:has-text("Havel Software")');

  // Drag a card to another column (HTML5 drag and drop -> PATCH /api/applications/:id/status)
  const card = await d.locator('.card:has-text("Rheinwerk") .card-title').boundingBox();
  const target = await d.locator('.column[data-status="interview"] h2').boundingBox();
  await d.mouse.move(card.x + 10, card.y + 8); await d.mouse.down();
  await d.mouse.move(card.x + 40, card.y + 40, { steps: 5 });
  await d.mouse.move(target.x + 40, target.y + 60, { steps: 15 });
  await d.mouse.up();
  await d.waitForSelector('.column[data-status="interview"] .card:has-text("Rheinwerk")');
  await d.waitForTimeout(600);
  await d.screenshot({ path: OUT + 'desktop-board-after.png' });

  // Insights: stats tiles + insight panels (combined later into one image)
  await d.locator('.stats').screenshot({ path: OUT + '_stats.png' });
  await d.locator('.insights').screenshot({ path: OUT + '_insights.png' });

  // ---- Tablet ----
  const t = await browser.newPage({ viewport: { width: 768, height: 1024 } });
  await t.goto(BASE);
  await t.waitForSelector('.card');
  await t.screenshot({ path: OUT + 'tablet.png' });

  // ---- Phone ----
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(BASE);
  await p.waitForSelector('.card');
  await p.screenshot({ path: OUT + 'phone-top.png' });
  await p.evaluate(() => document.querySelector('.column[data-status="applied"]').scrollIntoView());
  await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + 'phone-board.png' });
  await p.click('.card:has-text("Isar") .card-main');
  await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + 'phone-dialog.png' });

  await browser.close();
})();
