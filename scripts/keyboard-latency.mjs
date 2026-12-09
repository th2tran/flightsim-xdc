import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
const pending = [];
const captureErrors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const samples = [];
  const snapshots = [];
  page.on('console', message => {
    if (message.text().startsWith('[flight snapshot]')) {
      pending.push(message.args()[2].jsonValue().then(value => snapshots.push(value)).catch(error => captureErrors.push(error)));
      return;
    }
    if (!message.text().startsWith('[keydown]') && !message.text().startsWith('[keyup received]')) return;
    pending.push(message.args()[1].jsonValue().then(value => samples.push(value)).catch(error => captureErrors.push(error)));
  });
  await page.goto(process.env.APP_URL ?? 'http://localhost:7451');
  await page.getByRole('button', { name: /Flight school/ }).click();
  await page.getByRole('button', { name: /LAUNCH SORTIE/ }).click();
  await page.locator('.modal-backdrop').waitFor({ state: 'hidden' });
  for (const code of ['ArrowDown', 'ArrowUp']) {
    await page.keyboard.down(code);
    for (let i = 0; i < 100; i++) {
      await page.waitForTimeout(35);
      await page.keyboard.down(code);
    }
    await page.keyboard.up(code);
  }
  const ammunition = Number(await page.locator('.hold-button strong').textContent());
  await page.keyboard.down('Space');
  await page.waitForFunction(before => Number(document.querySelector('.hold-button strong').textContent) < before, ammunition, { timeout: 1000 });
  await page.keyboard.up('Space');
  await page.waitForTimeout(1200);
  await Promise.all(pending);
  assert.equal(captureErrors.length, 0, `Unable to capture keyboard diagnostics: ${captureErrors.map(String).join('; ')}`);
  const ages = samples.map(sample => sample.eventAgeMs).filter(age => typeof age === 'number').sort((a, b) => a - b);
  assert.equal(ages.length, samples.length, 'Every captured event must have a usable timestamp');
  const repeatEvents = snapshots.reduce((count, snapshot) => count
    + Object.values(snapshot.repeatedKeys).reduce((total, repeats) => total + repeats.count, 0), 0);
  assert.equal(repeatEvents, 200, 'Capture summaries of both repeated arrow holds');
  assert.ok(samples.every(sample => !sample.repeat), 'Only fresh presses and releases contribute to delivery latency');
  assert.ok(samples.some(sample => sample.code === 'Space'), 'Capture firing input');
  assert.equal(ages.length, 6, 'Capture both fresh arrow presses, releases and fire input');
  const p95 = ages[Math.ceil(ages.length * 0.95) - 1];
  console.log(JSON.stringify({
    environment: 'Headless Chromium; Playwright-generated repeats, not native Linux/Vector repeat delivery',
    freshEvents: ages.length, summarizedRepeats: repeatEvents, p95EventAgeMs: p95, maxEventAgeMs: ages.at(-1),
    fireEventAgeMs: samples.filter(sample => sample.code === 'Space').map(sample => sample.eventAgeMs),
    frameCosts: snapshots.at(-1).frameCosts,
  }, null, 2));
  assert.ok(p95 < 250, `95th-percentile event delivery must stay below 250ms, observed ${p95}ms`);
  await page.getByRole('button', { name: 'LOG', exact: true }).click();
  await page.getByRole('button', { name: 'DISABLE 3D', exact: true }).click();
  await page.getByRole('button', { name: 'CLOSE', exact: true }).click();
  await page.waitForTimeout(1200);
  await Promise.all(pending);
  assert.equal(snapshots.at(-1).frameCosts.renderingEnabled, false, 'Capture a 3D-disabled comparison');
  assert.equal(await page.locator('.world').evaluate(canvas => getComputedStyle(canvas).visibility), 'hidden');
  const roundsWithout3d = Number(await page.locator('.hold-button strong').textContent());
  await page.keyboard.down('Space');
  await page.waitForFunction(before => Number(document.querySelector('.hold-button strong').textContent) < before, roundsWithout3d, { timeout: 1000 });
  await page.keyboard.up('Space');
  console.log('3D-disabled frame costs:', JSON.stringify(snapshots.at(-1).frameCosts));
  await page.getByRole('button', { name: 'LOG', exact: true }).click();
  await page.getByRole('button', { name: 'ENABLE 3D', exact: true }).click();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.world')).visibility === 'visible');
} finally {
  await Promise.all(pending);
  await browser.close();
}
