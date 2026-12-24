/**
 * The cutting room's other saved documents with pop-ups blocked: the delivery challan of panels sent out ("Save &
 * Print DC"), the receipt of panels back ("Save & Print Receipt") and the bundle issue note printed again from the
 * list. They go through the same helper as "Issue & Print Note" (03-bundle-issue-popup-blocked), each from a screen of
 * its own that has to carry on without the window.
 *
 * The API's answers are stubbed, as in 03: what is under test is the click, the save it must send and the document it
 * must print.
 */
import { test, expect } from '../../fixtures.js';
import { antSelect } from '../../helpers/antd-helpers.js';

const CUT_PO = {
  id: 9001, orderId: 77, cutPoNo: 'CPO/26-27/9001', styleNo: 'ST-9001', orderNo: 'SG/26-27/9001', buyer: 'Muse', color: 'White',
  processingUnitType: 'VENDOR', sizes: ['M', 'L'], sizeQty: { M: 40, L: 40 },
};
const PANEL_ISSUE = {
  id: 71, panelPoNo: 'PPO/26-27/0071', cuttingPoId: CUT_PO.id, cuttingPoNo: CUT_PO.cutPoNo, processId: 5, processName: 'Embroidery',
  vendorName: 'Needle Art', issueDate: '2026-12-24', status: 'ISSUED', totalIssuedQty: 20, totalPendingQty: 20,
  lines: [{ id: 701, panel: 'Front', size: 'M', issueQty: 20, pendingQty: 20 }],
};
const RETURN = {
  id: 81, returnDcNo: 'RDC/26-27/0081', panelIssueId: PANEL_ISSUE.id, panelPoNo: PANEL_ISSUE.panelPoNo, cuttingPoNo: CUT_PO.cutPoNo,
  processName: 'Embroidery', vendorDcNo: 'NA-118', returnDate: '2026-12-24', issueStatus: 'FULLY_RETURNED',
  totalReturnQty: 20, totalRejectedQty: 0, totalShortfallQty: 0,
  lines: [{ panelIssueLineId: 701, panel: 'Front', size: 'M', issuedQty: 20, returnQty: 20, rejectedQty: 0, shortfallQty: 0 }],
};
const BUNDLE_ISSUE = {
  id: 31, issueNo: 'BIS/26-27/0031', cuttingPoId: CUT_PO.id, cuttingPoNo: CUT_PO.cutPoNo, workOrderNo: 'WO/26-27/0501',
  issueDate: '2026-12-24', totalPcs: 20, issuedBy: 'Super Admin',
  bundles: [{ id: 1, cuttingPoId: CUT_PO.id, bundleNo: 1, size: 'M', qty: 20, range: '1-20', status: 'ISSUED' }],
};

/** The browser's own blocker answers null; an extension closes the window once the click is over. */
const BLOCKERS = {
  'the browser refuses the window': () => { window.open = () => null; },
  'a blocker closes the window a moment later': () => {
    const open = window.open.bind(window);
    window.open = (...args) => { const opened = open(...args); setTimeout(() => opened?.close(), 50); return opened; };
  },
};

/** Print calls land here instead of in a dialog: what was printed, and whether this page or a window of its own printed it. */
const recordPrints = () => {
  window.print = () => {
    const home = window.opener || window.top;
    home.prints = [...(home.prints || []), { text: document.body.innerText, inPage: !window.opener }];
  };
};

const listOf = (...rows) => ({ content: rows, totalElements: rows.length, totalPages: 1, page: 0, size: 20, last: true });

/** Answers a register: its rows to a read, `saved` to a save, whose body is kept in the array returned. */
async function register(page, path, rows, saved) {
  const posted = [];
  await page.route((url) => url.pathname === `/api/v1/cutting/${path}`, async (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ json: listOf(...rows) });
    posted.push(route.request().postDataJSON());
    await new Promise((done) => { setTimeout(done, 300); }); // a save takes long enough for a blocker to act
    return route.fulfill({ status: 201, json: saved });
  });
  return posted;
}

async function openCutting(page, tab) {
  const json = (body) => (route) => route.fulfill({ json: body });
  await page.route((url) => url.pathname === '/api/v1/cutting/cut-pos', json([CUT_PO]));
  await page.route((url) => url.pathname === '/api/v1/cutting/bundles', json([]));
  await page.route((url) => url.pathname === '/api/v1/parts/active', json([{ id: 1, partName: 'Front' }]));
  await page.route((url) => url.pathname === '/api/v1/processes/active', json([{ id: 5, processName: 'Embroidery', category: 'Cut Panel' }]));
  await page.goto(`/production/cutting?tab=${tab}`);
}

/** The one document printed, from the page itself, holding `text`; and nothing said to have failed. */
async function expectPrintedFromThePage(page, text) {
  await expect.poll(() => page.evaluate(() => window.prints?.length ?? 0)).toBe(1);
  const [document] = await page.evaluate(() => window.prints);
  expect(document.inPage).toBe(true);
  for (const part of text) expect(document.text).toContain(part);
  await expect(page.getByText(/did not print|could not be printed/)).toHaveCount(0);
}

test.describe('Cutting documents with pop-ups blocked', () => {
  for (const [name, block] of Object.entries(BLOCKERS)) {
    test(`${name}: the panels are sent out and their delivery challan prints`, async ({ authedPage: page, context, consoleGuard }) => {
      await context.addInitScript(recordPrints);
      await page.addInitScript(block);
      const posted = await register(page, 'panel-issues', [], PANEL_ISSUE);
      await openCutting(page, 'external');

      await page.getByRole('button', { name: /Issue to Other Vendor/ }).click();
      const drawer = page.getByRole('dialog');
      await antSelect(page, drawer.locator('.ant-select').filter({ has: page.getByRole('combobox', { name: 'Cut PO' }) }), CUT_PO.cutPoNo);
      await antSelect(page, drawer.locator('.ant-select', { hasText: 'Process' }), 'Embroidery');
      await drawer.getByRole('button', { name: /Add Panel/ }).click();
      await antSelect(page, drawer.locator('.ant-select', { hasText: 'Panel' }), 'Front');
      await antSelect(page, drawer.locator('.ant-select', { hasText: 'Size' }), 'M');
      await drawer.getByRole('spinbutton').fill('20');
      await drawer.getByRole('button', { name: /Save & Print DC/ }).click();

      await expect(page.getByText(`${PANEL_ISSUE.panelPoNo} issued to Embroidery`)).toBeVisible();
      expect(posted).toHaveLength(1);
      expect(posted[0]).toMatchObject({ cuttingPoId: CUT_PO.id, processId: 5, lines: [{ panel: 'Front', size: 'M', issueQty: 20 }] });
      await expectPrintedFromThePage(page, [PANEL_ISSUE.panelPoNo, 'Needle Art', 'Front']);
      expect(consoleGuard).toEqual([]);
    });

    test(`${name}: the panels are received and their receipt prints`, async ({ authedPage: page, context, consoleGuard }) => {
      await context.addInitScript(recordPrints);
      await page.addInitScript(block);
      await register(page, 'panel-issues', [PANEL_ISSUE], null);
      const posted = await register(page, 'process-returns', [], RETURN);
      await openCutting(page, 'external');

      await page.locator('.ant-segmented').getByText('Receive from Vendor').click();
      await page.getByRole('button', { name: /Receive from Vendor/ }).click();
      const drawer = page.getByRole('dialog');
      await antSelect(page, drawer.locator('.ant-select').filter({ has: page.getByRole('combobox', { name: 'Panel issue' }) }), PANEL_ISSUE.panelPoNo);
      await drawer.getByRole('textbox', { name: 'Vendor DC No.' }).fill(RETURN.vendorDcNo);
      await drawer.locator('[name="good-701"]').fill('20');
      await drawer.getByRole('button', { name: /Save & Print Receipt/ }).click();

      await expect(page.getByText(`${RETURN.returnDcNo} saved`)).toBeVisible();
      expect(posted).toHaveLength(1);
      expect(posted[0]).toMatchObject({ panelIssueId: PANEL_ISSUE.id, vendorDcNo: RETURN.vendorDcNo, lines: [{ panelIssueLineId: 701, returnQty: 20 }] });
      await expectPrintedFromThePage(page, [RETURN.returnDcNo, RETURN.vendorDcNo, 'Front']);
      expect(consoleGuard).toEqual([]);
    });
  }

  test('the browser refuses the window: a bundle issue note prints again from the list', async ({ authedPage: page, context, consoleGuard }) => {
    await context.addInitScript(recordPrints);
    await page.addInitScript(BLOCKERS['the browser refuses the window']);
    await register(page, 'bundle-issues', [BUNDLE_ISSUE], null);
    await openCutting(page, 'bundling');

    await page.locator('.ant-segmented').getByText('Issues to Sewing').click();
    const row = page.getByRole('row').filter({ hasText: BUNDLE_ISSUE.issueNo });
    await row.getByRole('button', { name: /print/i }).click();

    await expectPrintedFromThePage(page, [BUNDLE_ISSUE.issueNo, BUNDLE_ISSUE.workOrderNo, 'B-1']);
    expect(consoleGuard).toEqual([]);
  });
});
