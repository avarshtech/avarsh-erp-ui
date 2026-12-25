/**
 * T&A 04 — a dialog opens with the row it was opened for, also right after another row's was open.
 * The dialogs once kept the values of the first row opened, and saving wrote them to the next one.
 *
 * What this tests:
 *   - Masters: the template activity dialog, on a draft template of its own (never activated)
 *   - Plan: "Report data issue" names the activity it was opened from
 *
 * Prerequisites: a production-flow order for the plan (production-flow/01-upstream-chain).
 */
import { test, expect } from '../../fixtures.js';
import { act, newestFlowOrder, ok, planOf } from './helpers.js';

const visibleModal = (page, text) => page.locator('.ant-modal').filter({ hasText: text });

test.describe('T&A dialogs opened for one row after another', () => {
  test('a template activity shows its own duration, not that of the one opened before', async ({ api, authedPage: page, consoleGuard }) => {
    const name = `Reopen check ${Date.now()}`;
    ok(await api.post('/tna/masters/templates', { name, garmentType: name }), 'draft template');
    await page.goto('/tna/masters?tab=templates');
    await expect(page.getByRole('heading', { name: 'T&A masters', level: 1 })).toBeVisible({ timeout: 90000 });
    await page.locator('#main-content .ant-select').first().click(); // the template picker heads the tab
    await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option', { hasText: name }).click();

    const seen = {};
    for (const code of ['A09', 'A05']) {
      const row = page.locator(`tr[data-row-key="${code}"]`);
      await page.getByRole('button', { name: `Edit ${code}` }).click();
      const modal = visibleModal(page, `${code} ·`);
      const duration = modal.getByLabel('Planned duration');
      await expect(duration).toBeVisible();
      seen[code] = await duration.inputValue();
      await expect(row, `${code}: the dialog and its row agree`).toContainText(`${seen[code]} WD`);
      await modal.getByRole('button', { name: 'Cancel' }).click();
      await expect(modal).toBeHidden();
    }
    expect(seen.A05, 'the two activities have different durations, or this proves nothing').not.toBe(seen.A09);
    expect(consoleGuard).toEqual([]);
  });

  test('a data issue is reported against the activity it was opened from', async ({ api, authedPage: page, consoleGuard }) => {
    const order = await newestFlowOrder(api);
    const plan = await planOf(api, order.id);
    await page.goto(`/tna/plan/${plan.header.id}`);
    await expect(page.getByRole('heading', { name: `T&A plan — ${order.orderNo}`, level: 1 })).toBeVisible({ timeout: 90000 });

    for (const code of ['A05', 'A07']) {
      const { name } = act(plan, code);
      await page.locator(`tr[data-row-key="${code}"]`).getByText(name, { exact: true }).click();
      const drawer = page.locator('.ant-drawer-open');
      await drawer.getByRole('button', { name: /Report data issue/ }).click();
      const modal = visibleModal(page, 'Report data issue');
      await expect(modal.locator('.ant-form-item').filter({ hasText: 'Activity' })).toContainText(`${code} ${name}`);
      await modal.getByRole('button', { name: 'Cancel' }).click();
      await expect(modal).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(drawer).toHaveCount(0);
    }
    expect(consoleGuard).toEqual([]);
  });
});
