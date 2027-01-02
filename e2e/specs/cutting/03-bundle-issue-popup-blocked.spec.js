/**
 * Issue Bundles to Sewing with pop-ups blocked: the bundles are issued and the note prints, whatever the
 * blocker does with the note's window. The browser's own blocker answers window.open with null; extensions
 * also throw, hand back a window that is already closed, or close it a moment later.
 *
 * The API's answers are stubbed: a real cut bundle needs a whole order behind it, which production-flow
 * drives. What is under test is the click, the save it must send and the note it must print.
 */
import { test, expect } from '../../fixtures.js';

const CUT_PO = { id: 9001, orderId: 77, cutPoNo: 'CPO/26-27/9001', styleNo: 'ST-9001', orderNo: 'SG/26-27/9001', buyer: 'Muse', color: 'White' };
const WORK_ORDER = { id: 501, workOrderNo: 'WO/26-27/0501', cuttingPoId: CUT_PO.id, status: 'APPROVED' };
const BUNDLES = [
  { id: 1, cuttingPoId: CUT_PO.id, bundleNo: 1, size: 'M', qty: 20, range: '1-20', status: 'BUNDLED' },
  { id: 2, cuttingPoId: CUT_PO.id, bundleNo: 2, size: 'L', qty: 20, range: '21-40', status: 'BUNDLED' },
];
const ISSUE = {
  id: 31, issueNo: 'BIS/26-27/0031', cuttingPoId: CUT_PO.id, cuttingPoNo: CUT_PO.cutPoNo, workOrderNo: WORK_ORDER.workOrderNo,
  issueDate: '2026-12-24', totalPcs: 40, bundles: BUNDLES, issuedBy: 'Super Admin',
};

const BLOCKERS = {
  'the browser refuses the window': () => { window.open = () => null; },
  'a blocker makes window.open throw': () => { window.open = () => { throw new Error('Blocked by extension'); }; },
  'a blocker hands back a dead window': () => { window.open = () => ({ closed: true }); },
  'a blocker closes the window a moment later': () => {
    const open = window.open.bind(window);
    window.open = (...args) => { const opened = open(...args); setTimeout(() => opened?.close(), 50); return opened; };
  },
};

/** Print calls land here instead of in a dialog: what was printed, and whether this page or a window of its own printed it. */
const recordPrints = () => {
  window.print = () => {
    const home = window.opener || window.top;
    home.prints = [...(home.prints || []), { title: document.title, text: document.body.innerText, inPage: !window.opener }];
  };
};

async function issueBundles(page) {
  const posted = [];
  const json = (body) => (route) => route.fulfill({ json: body });
  await page.route(/\/api\/v1\/cutting\/cut-pos(\?|$)/, json([CUT_PO]));
  await page.route(/\/api\/v1\/cutting\/bundles(\?|$)/, json(BUNDLES));
  await page.route(/\/api\/v1\/work-orders?\/approved/, json([WORK_ORDER]));
  await page.route(/\/api\/v1\/cutting\/bundle-issues(\?|$)/, async (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ json: { content: [], totalElements: 0 } });
    posted.push(route.request().postDataJSON());
    await new Promise((done) => { setTimeout(done, 300); }); // a save takes long enough for a blocker to act
    return route.fulfill({ status: 201, json: ISSUE });
  });

  await page.goto('/production/cutting?tab=bundling');
  await page.getByRole('button', { name: /Issue to Sewing/ }).click();
  const drawer = page.locator('.ant-drawer-open');
  await expect(drawer.locator('.ant-select', { hasText: WORK_ORDER.workOrderNo })).toBeVisible();
  await drawer.locator('.ant-table-thead .ant-checkbox-input').check();
  await drawer.getByRole('button', { name: /Issue & Print Note/ }).click();
  return posted;
}

test.describe('Bundle issue with pop-ups blocked', () => {
  for (const [name, block] of Object.entries(BLOCKERS)) {
    test(`${name}: the bundles are issued and the note prints from the page`, async ({ authedPage, context, consoleGuard }) => {
      await context.addInitScript(recordPrints);
      await authedPage.addInitScript(block);

      const posted = await issueBundles(authedPage);

      await expect(authedPage.getByText(`${ISSUE.issueNo}: 40 pcs issued to ${WORK_ORDER.workOrderNo}`)).toBeVisible();
      expect(posted).toEqual([{ cuttingPoId: CUT_PO.id, workOrderNo: WORK_ORDER.workOrderNo, bundleIds: [1, 2] }]);
      await expect.poll(() => authedPage.evaluate(() => window.prints?.length ?? 0)).toBe(1);
      const [note] = await authedPage.evaluate(() => window.prints);
      expect(note.inPage).toBe(true);
      expect(note.text).toContain(ISSUE.issueNo);
      await expect(authedPage.getByText(/did not print/)).toHaveCount(0);
      expect(consoleGuard).toEqual([]);
    });
  }

  test('pop-ups allowed: the note prints in its own window, once', async ({ authedPage, context, consoleGuard }) => {
    await context.addInitScript(recordPrints);

    const posted = await issueBundles(authedPage);

    await expect.poll(() => authedPage.evaluate(() => window.prints?.length ?? 0)).toBe(1);
    const [note] = await authedPage.evaluate(() => window.prints);
    expect(note.inPage).toBe(false);
    expect(note.text).toContain(ISSUE.issueNo);
    expect(posted).toHaveLength(1);
    expect(consoleGuard).toEqual([]);
  });
});
