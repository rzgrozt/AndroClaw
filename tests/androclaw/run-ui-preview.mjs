// Broad browser acceptance for the development-only showcase. GitHub Actions only.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(new URL('../../android/www/package.json', import.meta.url))('playwright');
assert.equal(process.env.GITHUB_ACTIONS, 'true');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1100 } });
const errors = [], external = [];
const record = { checks: [], ok: false, previewTimings: { primaryNavigationMs: [] } };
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
  const openedAt = performance.now();
  await page.goto('http://127.0.0.1:5173/showcase.html');
  const frame = page.frameLocator('iframe');
  await frame.getByRole('navigation', { name: 'Main navigation' }).waitFor();
  record.previewTimings.shellReadyMs = Math.round(performance.now() - openedAt);
  for (const destination of ['Activity', 'Mind', 'Workspace', 'Assistant']) {
    const beganAt = performance.now();
    await frame.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: destination, exact: true }).click();
    await frame.locator(`[data-destination="${destination.toLowerCase()}"]`).waitFor({ state: 'visible' });
    record.previewTimings.primaryNavigationMs.push({ destination, ms: Math.round(performance.now() - beganAt) });
  }
  record.checks.push('All four primary destinations render through the actual application shell');
  const composer = frame.getByRole('textbox', { name: 'Message your assistant', exact: true });
  await composer.fill('/');
  await frame.getByRole('listbox', { name: 'OpenClaw capabilities' }).waitFor();
  await frame.getByRole('option').filter({ hasText: '/research_2' }).click();
  assert.equal(await composer.inputValue(), '/research_2 ');
  await composer.fill('/');
  await composer.press('Escape');
  assert.equal(await composer.inputValue(), '/');
  await frame.getByRole('listbox', { name: 'OpenClaw capabilities' }).waitFor({ state: 'hidden' });
  await composer.fill('/cal');
  await frame.getByRole('option').filter({ hasText: '/calendar' }).waitFor();
  await composer.press('Enter');
  assert.equal(await composer.inputValue(), '/calendar ');
  await composer.fill('find tomorrow’s meeting');
  await frame.getByRole('button', { name: 'Browse skills and tools', exact: true }).click();
  await frame.getByRole('button', { name: 'Tools', exact: true }).click();
  assert.equal(await frame.getByRole('option').filter({ hasText: 'Run a command' }).isDisabled(), true);
  await frame.getByRole('option').filter({ hasText: 'Find a calendar event' }).click();
  assert.equal(await composer.inputValue(), 'Use the "calendar.lookup" tool to find tomorrow’s meeting');
  await composer.fill('');
  record.checks.push('Slash discovery exposes canonical skills and plugin commands, blocks denied tools, supports keyboard selection and preserves drafts without sending');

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
  await page.getByLabel('Scenario', { exact: true }).selectOption('Scheduled results');
  await frame.getByRole('button', { name: 'Create schedule', exact: true }).click();
  const scheduleDialog = frame.getByRole('dialog', { name: 'Schedule a task', exact: true });
  await scheduleDialog.getByLabel('Name', { exact: true }).fill('Weekly research');
  await scheduleDialog.getByLabel('What should your assistant do?', { exact: true }).fill('Review the project notes.');
  await scheduleDialog.getByLabel('Repeat', { exact: true }).selectOption('weekdays');
  await scheduleDialog.getByLabel('Wed', { exact: true }).check();
  await scheduleDialog.getByLabel('Timezone', { exact: true }).fill('UTC');
  await scheduleDialog.getByRole('button', { name: 'Create schedule', exact: true }).click();
  const task = frame.locator('.schedule-card').filter({ has: frame.getByRole('heading', { name: 'Weekly research', exact: true }) });
  await task.getByText('Mon, Wed at 09:00 · UTC', { exact: true }).waitFor();
  await task.getByRole('button', { name: 'Edit', exact: true }).click();
  const editor = frame.getByRole('dialog', { name: 'Edit scheduled task', exact: true });
  await editor.getByLabel('Name', { exact: true }).fill('Weekly review');
  await editor.getByRole('button', { name: 'Save changes', exact: true }).click();
  await frame.getByRole('heading', { name: 'Weekly review', exact: true }).waitFor();
  record.checks.push('Schedule creation and editing preserve explicit recurrence through the shared feature UI');
  await frame.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Mind', exact: true }).click();
  await frame.getByRole('button', { name: 'Assistants', exact: true }).click();
  await frame.getByRole('button', { name: 'New assistant', exact: true }).click();
  const agentDialog = frame.getByRole('dialog', { name: 'New assistant', exact: true });
  await agentDialog.getByLabel('Name', { exact: true }).fill('Research assistant');
  await agentDialog.getByRole('button', { name: 'Create assistant', exact: true }).click();
  await frame.getByRole('heading', { name: 'Research assistant', exact: true }).waitFor();
  const research = frame.locator('.agent-card').filter({ has: frame.getByRole('heading', { name: 'Research assistant', exact: true }) });
  await research.getByRole('button', { name: 'Start conversation', exact: true }).click();
  await frame.getByRole('button', { name: 'New conversation', exact: true }).waitFor();
  await frame.getByRole('button', { name: 'New conversation', exact: true }).click();
  const selectedSession = await frame.locator('body').evaluate(() => localStorage.getItem('androclaw.selectedSession'));
  await frame.getByRole('textbox', { name: 'Message your assistant', exact: true }).fill('Keep this unsent draft.');
  await frame.getByRole('button', { name: 'Settings', exact: true }).click();
  await frame.getByRole('button', { name: 'Close settings', exact: true }).click();
  await frame.getByRole('textbox', { name: 'Message your assistant', exact: true }).waitFor();
  assert.equal(await frame.locator('body').evaluate(() => localStorage.getItem('androclaw.selectedSession')), selectedSession);
  assert.equal(await frame.getByRole('textbox', { name: 'Message your assistant', exact: true }).inputValue(), 'Keep this unsent draft.');
  record.checks.push('Assistant creation, guarded conversation handoff and later selections survive Settings navigation');
  await page.getByLabel('Scenario', { exact: true }).selectOption('Populated memory');
  await frame.getByRole('button', { name: 'Skills', exact: true }).click();
  await frame.locator('.skill-card').filter({ hasText: 'Web research' }).locator('summary').click();
  await frame.getByRole('button', { name: 'Install fixture dependency', exact: true }).click();
  await frame.getByRole('dialog', { name: 'Install dependencies for Web research?', exact: true }).getByRole('button', { name: 'Install dependencies', exact: true }).click();
  await frame.locator('.skill-catalog [role=alert]').filter({ hasText: 'Development fixture: dependency installation is not executed.' }).waitFor();
  await frame.locator('.skill-card').filter({ hasText: 'Web research' }).getByText('Needs setup', { exact: true }).waitFor();
  record.checks.push('Declared skill installers require confirmation and an unavailable installer does not become a ready capability');
  await frame.locator('#mind-tabs').getByRole('button', { name: 'Workspace', exact: true }).click();
  await frame.locator('.heartbeat-status > summary').click();
  await frame.getByText('Checked · no update', { exact: true }).waitFor();
  await frame.getByRole('button', { name: 'Pause check-ins', exact: true }).click();
  await frame.getByRole('dialog', { name: 'Pause background check-ins?', exact: true }).getByRole('button', { name: 'Pause check-ins', exact: true }).click();
  await frame.getByText(/Last confirmed request: pause check-ins/).waitFor();
  record.checks.push('Mind reports actual-shaped heartbeat events and confirms only acknowledged process-scoped controls');
  await frame.locator('.memory-consolidation > summary').click();
  await frame.getByText('Disabled in configuration', { exact: true }).first().waitFor();
  await frame.getByText('Recorded promotions: 2', { exact: true }).waitFor();
  await frame.locator('.memory-consolidation details > summary').click();
  await frame.getByRole('heading', { name: 'Recorded development consolidation', exact: true }).waitFor();
  record.checks.push('Mind reads scoped consolidation settings and canonical diary content without implying active work');
  await page.getByLabel('Scenario', { exact: true }).selectOption('Connected channels');
  await frame.getByRole('heading', { name: 'Development channel', exact: true }).waitFor();
  await frame.locator('.integrations-panel').getByText('Connected', { exact: true }).waitFor();
  await page.getByLabel('Scenario', { exact: true }).selectOption('Browser tabs');
  await frame.getByRole('heading', { name: 'Research notes', exact: true }).waitFor();
  await frame.getByText('https://example.com/report', { exact: true }).waitFor();
  assert.equal(await frame.locator('.browser-panel').evaluate(element=>element.textContent.includes('token=fixture')), false);
  await page.getByLabel('Scenario', { exact: true }).selectOption('Browser unavailable');
  await frame.getByText(/No compatible local browser was detected/).waitFor();
  assert.equal(await frame.getByRole('button', { name: 'Start browser', exact: true }).count(), 0);
  record.checks.push('Connections and browser state stay truthful; browser page metadata does not expose URL credentials');




  await page.getByLabel('Scenario', { exact: true }).selectOption('Long Markdown');
  await frame.locator('.code-block').waitFor();
  await frame.locator('.code-block .hljs-keyword').waitFor();
  await frame.getByRole('button', { name: 'Copy code', exact: true }).click();
  await frame.getByText('Copied', { exact: true }).waitFor();
  await frame.getByRole('button', { name: 'Conversation model', exact: true }).click();
  await frame.getByRole('searchbox', { name: 'Search models' }).fill('Focused');
  await frame.getByRole('button', { name: /Focused assistant/ }).click();
  await frame.getByRole('button', { name: 'Conversation model', exact: true }).click();
  await frame.getByRole('dialog', { name: 'Choose a model', exact: true }).waitFor();
  await frame.locator('body').evaluate(() => { location.hash = '#/activity'; });
  await frame.getByRole('dialog', { name: 'Choose a model', exact: true }).waitFor({ state: 'hidden' });
  await frame.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Assistant', exact: true }).click();
  await frame.getByRole('button', { name: 'Close Choose a model', exact: true }).click();
  record.checks.push('Shared Markdown/code, model search and page-scoped overlays work through route changes');
  for (const theme of ['light', 'dark']) {
    await page.getByLabel('Theme', { exact: true }).selectOption(theme);
    await frame.locator(`html[data-theme="${theme}"]`).waitFor();
    await viewport(320);
    assert.equal(await frame.locator('html').evaluate(element => element.scrollWidth <= innerWidth + 1), true);
    await frame.locator('body').screenshot({ path: `artifacts/qa/showcase-${theme}.png` });
  }
  record.checks.push('Light/dark and 320px phone preview stay within the viewport');
  await frame.locator('html').evaluate(element => { element.style.fontSize = '150%'; });
  for (const destination of ['Activity', 'Mind', 'Workspace', 'Assistant']) {
    await frame.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: destination, exact: true }).click();
    await frame.locator(`[data-destination="${destination.toLowerCase()}"]`).waitFor({ state: 'visible' });
    assert.equal(await frame.locator(`[data-destination="${destination.toLowerCase()}"]`).evaluate(element=>element.scrollWidth<=element.clientWidth+1), true, `${destination} must fit at 150% CSS text size`);
    assert.equal(await frame.locator('.bottom-nav').evaluate(element=>element.scrollWidth<=element.clientWidth+1), true);
  }
  await frame.locator('html').evaluate(element => { element.style.removeProperty('font-size'); });
  record.checks.push('All primary destinations and navigation fit the narrow preview at 150% CSS text size');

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
  await page.getByLabel('Scenario', { exact: true }).selectOption('Tool execution');
  await frame.locator('.tool-result summary').click();
  await frame.getByText('Development fixture: found three relevant workspace notes.', { exact: true }).waitFor();
  record.checks.push('Completed canonical tool output stays available through compact disclosure');
  await viewport(900);
  const rail = await frame.locator('.bottom-nav').boundingBox();
  assert.ok(rail.height > rail.width, 'Wide previews use the adaptive navigation rail');
  await viewport(1280);
  await frame.getByRole('complementary', { name: 'Conversation history' }).waitFor();
  const transcriptBeganAt = performance.now();
  await page.getByLabel('Scenario', { exact: true }).selectOption('Long conversation');
  await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.querySelectorAll('.message').length === 120);
  record.longTranscript = await frame.locator('.messages').evaluate(element => ({ messages: element.querySelectorAll('.message').length, scrollHeight: element.scrollHeight, viewportHeight: element.clientHeight, overflow: element.scrollWidth > element.clientWidth + 1 }));
  record.longTranscript.readyWallMs = Math.round(performance.now() - transcriptBeganAt);
  assert.equal(record.longTranscript.overflow, false);
  assert.ok(record.longTranscript.scrollHeight > record.longTranscript.viewportHeight);
  await frame.locator('.messages').evaluate(element => { element.scrollTop = 0; element.dispatchEvent(new Event('scroll')); });
  await frame.getByRole('button', { name: 'Jump to latest', exact: true }).click();
  record.checks.push('A 120-message transcript renders and scrolls with bounded content widths; preview timing is recorded');
  await page.getByLabel('Scenario', { exact: true }).selectOption('Interrupted onboarding');
  await frame.getByRole('button', { name: 'Resume installation' }).waitFor();
  record.checks.push('Wide navigation adapts to a rail; interrupted setup presents an explicit recovery action');
  assert.deepEqual(errors, []);
  assert.deepEqual(external, [], 'The development preview must not contact any external service');
  record.ok = true;
  console.log(JSON.stringify(record));
} catch (error) { record.failure = error.message; throw error; }
finally { writeFileSync('artifacts/qa/ui-preview.json', JSON.stringify(record, null, 2) + '\n'); await browser.close(); }
