// Broad browser acceptance for the development-only showcase. GitHub Actions only.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(new URL('../../android/www/package.json', import.meta.url))('playwright');
assert.equal(process.env.GITHUB_ACTIONS, 'true');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1100 } });
const errors = [], external = [];
const record = { checks: [], ok: false };
page.on('pageerror', error => errors.push(error.message));
await page.route('**/*', route => {
  if (new URL(route.request().url()).hostname !== '127.0.0.1') { external.push(route.request().url()); return route.abort(); }
  return route.continue();
});
mkdirSync('artifacts/qa', { recursive: true });
async function viewport(width) {
  await page.getByLabel('Viewport', { exact: true }).selectOption(String(width));
  await page.waitForFunction(expected => document.querySelector('iframe')?.contentWindow?.innerWidth === expected, width);
}

try {
  await page.goto('http://127.0.0.1:5173/showcase.html');
  const frame = page.frameLocator('iframe');
  await frame.getByRole('navigation', { name: 'Main navigation' }).waitFor();
  for (const destination of ['Activity', 'Mind', 'Workspace', 'Assistant']) {
    await frame.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: destination, exact: true }).click();
    await frame.locator(`[data-destination="${destination.toLowerCase()}"]`).waitFor({ state: 'visible' });
  }
  record.checks.push('All four primary destinations render through the actual application shell');
  await frame.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Workspace', exact: true }).click();
  await frame.locator('[data-workspace-browser="scoped"]').waitFor();
  await frame.locator('.workspace-files .setting-row').filter({ hasText: 'outputs' }).click();
  await frame.locator('.workspace-files .setting-row').filter({ hasText: 'Report.md' }).click();
  await frame.locator('.workspace-preview .markdown').getByText('A scoped file preview fixture.').waitFor();
  await frame.getByRole('button', { name: 'Close Report.md', exact: true }).click();
  await frame.getByRole('button', { name: 'Settings', exact: true }).click();
  await frame.getByRole('button', { name: 'Close settings', exact: true }).click();
  await frame.getByRole('navigation', { name: 'Workspace folders' }).getByRole('button', { name: 'outputs', exact: true }).waitFor();
  await frame.getByRole('navigation', { name: 'Workspace folders' }).getByRole('button', { name: 'Workspace', exact: true }).click();
  await page.getByLabel('Scenario', { exact: true }).selectOption('Large file list');
  await frame.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Workspace', exact: true }).click();
  await frame.getByRole('button', { name: 'Next files', exact: true }).click();
  await frame.getByText('101–151 of 151', { exact: true }).waitFor();
  record.checks.push('Scoped workspace folders, readable previews, route restoration and file pagination use the actual UI');

  await page.getByLabel('Scenario', { exact: true }).selectOption('Long Markdown');
  await frame.locator('.code-block').waitFor();
  await frame.locator('.code-block .hljs-keyword').waitFor();
  await frame.getByRole('button', { name: 'Copy code', exact: true }).click();
  await frame.getByText('Copied', { exact: true }).waitFor();
  await frame.getByRole('button', { name: 'Conversation model', exact: true }).click();
  await frame.getByRole('searchbox', { name: 'Search models' }).fill('Focused');
  await frame.getByRole('button', { name: /Focused assistant/ }).click();
  record.checks.push('Shared Markdown/code rendering, copy feedback and searchable model sheet work interactively');
  for (const theme of ['light', 'dark']) {
    await page.getByLabel('Theme', { exact: true }).selectOption(theme);
    await frame.locator(`html[data-theme="${theme}"]`).waitFor();
    await viewport(320);
    assert.equal(await frame.locator('html').evaluate(element => element.scrollWidth <= innerWidth + 1), true);
    await frame.locator('body').screenshot({ path: `artifacts/qa/showcase-${theme}.png` });
  }
  record.checks.push('Light/dark and 320px phone preview stay within the viewport');
  await page.getByLabel('Scenario', { exact: true }).selectOption('Offline');
  await frame.locator('.offline-note').waitFor();
  assert.equal(await frame.getByRole('button', { name: 'Send message', exact: true }).isDisabled(), true);
  await page.getByLabel('Scenario', { exact: true }).selectOption('Approval required');
  await frame.locator('[data-destination="activity"] .approval').waitFor();
  record.checks.push('Offline state disables sending; the approval fixture uses the real approval presentation');
  await page.getByLabel('Scenario', { exact: true }).selectOption('Failed tool');
  await frame.locator('.execution-card summary').click();
  await frame.getByText('Reported an error', { exact: true }).waitFor();
  record.checks.push('Execution details display observed tool failure without fabricated progress stages');
  await viewport(900);
  const rail = await frame.locator('.bottom-nav').boundingBox();
  assert.ok(rail.height > rail.width, 'Wide previews use the adaptive navigation rail');
  await viewport(1280);
  await frame.getByRole('complementary', { name: 'Conversation history' }).waitFor();
  await page.getByLabel('Scenario', { exact: true }).selectOption('Interrupted onboarding');
  await frame.getByRole('button', { name: 'Resume installation' }).waitFor();
  record.checks.push('Wide navigation adapts to a rail; interrupted setup presents an explicit recovery action');
  assert.deepEqual(errors, []);
  assert.deepEqual(external, [], 'The development preview must not contact any external service');
  record.ok = true;
  console.log(JSON.stringify(record));
} catch (error) { record.failure = error.message; throw error; }
finally { writeFileSync('artifacts/qa/ui-preview.json', JSON.stringify(record, null, 2) + '\n'); await browser.close(); }
