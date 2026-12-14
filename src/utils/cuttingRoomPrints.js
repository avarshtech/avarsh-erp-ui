/**
 * The cutting room's A4 documents, printed as each is saved:
 *  - the delivery challan for cut panels sent to a job worker (FR-08, "Save & Print DC"),
 *  - the receipt for processed panels back from him (FR-10, "Save & Print Receipt"),
 *  - the bundle issue note for bundles handed to sewing (FR-07, "Issue & Print Note").
 *
 * They wear the Supplier PO print's design (utils/print/poPrintTheme), as the job-work PO does. Each returns the
 * document's HTML for a print window the screen opened inside the click (printDoc.openPendingPrintWindow).
 * Only what the saved record and the screen hold is printed; a value neither carries is left blank, never
 * guessed — the challan prints no job-worker GSTIN or address, no HSN and no value, because no cutting record
 * holds them. Every value passes through esc() (here or in the theme's builders).
 */
import { esc, documentShell, documentFileName } from './printDoc';
import { formatDate, formatNumber } from './formatters';
import { statusLabel } from './cuttingConstants';
import { panelChallanRows, processReceiptRows, bundleIssueNoteRows } from './cuttingPrintRows';
import {
  PO_PRINT_CSS, companyWatermark, headerBand, infoCards, detailsGrid, itemsSection, totalsBox, summarySection,
  noteStrip, signatures, printFooter,
} from './print/poPrintTheme';

const day = (v) => (v ? formatDate(v) : '');
const n = (v) => formatNumber(v);
const td = (v, cls = 'left') => `<td${cls ? ` class="${cls}"` : ''}>${esc(v)}</td>`;
const th = (v, cls = '') => `<th${cls ? ` class="${cls}"` : ''}>${esc(v)}</th>`;
const titleOf = (docType, party, docNo) => documentFileName({ docType, buyer: party, docNo }).replace(/\.pdf$/, '');
const page = (org, title, sections) => documentShell({
  title,
  bodyCss: PO_PRINT_CSS,
  body: `${companyWatermark(org)}<div class="page-content">${sections.filter(Boolean).join('\n')}</div>`,
});

/** Our side of a document: the company from its profile, with the unit when the screen knows it. */
const ourCard = (title, org, unitName) => ({
  title, name: org.organisationName, gstin: org.gstin, details: [unitName && `Unit: ${unitName}`],
});

/**
 * The delivery challan for panels going out on job work. `issue` is the saved panel issue, `cutPo` the Cut PO
 * as the drawer listed it (order, style, buyer, unit), `org` the company profile.
 */
export const panelChallanHtml = ({ issue, cutPo = {}, org = {} }) => {
  const { rows, hasColour, totalQty } = panelChallanRows(issue);
  const head = [th('#'), hasColour && th('Colour', 'left'), th('Panel', 'left'), th('Size'), th('Quantity'), th('Unit')]
    .filter(Boolean).join('');
  const body = rows.map((r) => `<tr>${td(r.no, 'num')}${hasColour ? td(r.colour) : ''}${td(r.panel)}${td(r.size, '')}`
    + `<td class="num">${n(r.qty)}</td>${td(r.unit, '')}</tr>`).join('');
  const foot = `<tr><td colspan="${hasColour ? 4 : 3}" class="left">Total</td><td class="num">${n(totalQty)}</td><td>Pcs</td></tr>`;
  return page(org, titleOf('DeliveryChallan', issue.vendorName, issue.panelPoNo), [
    headerBand({ org, docLabel: 'Delivery Challan · For Job Work', docNo: issue.panelPoNo }),
    infoCards([ourCard('From (consignor)', org, cutPo.unitName), { title: 'To (job worker)', name: issue.vendorName }]),
    detailsGrid([
      ['Challan No.', issue.panelPoNo], ['Challan date', day(issue.issueDate)], ['Purpose', 'For job work'], ['Process', issue.processName],
      ['Cut PO', issue.cuttingPoNo], ['Cut Panel PO', issue.jobWorkPoNo], ['Order', cutPo.orderNo], ['Style', cutPo.styleNo],
      ['Buyer', cutPo.buyer], ['Expected return', day(issue.expectedReturnDate)],
    ]),
    itemsSection({ title: 'Cut panels sent', head, body, foot }),
    noteStrip('Note', `Cut panels sent for ${issue.processName || 'processing'} on job work, to be returned after processing. `
      + `Quote challan ${issue.panelPoNo || ''} on your return delivery challan.`),
    issue.remarks && noteStrip('Remarks', issue.remarks),
    signatures([{ role: 'Prepared by' }, { role: 'Authorised signatory' }, { role: 'Received by (job worker)' }]),
    printFooter(org),
  ]);
};

/**
 * The receipt for panels back from the job worker. `ret` is the saved return, `issue` the panel issue it was
 * received against (job worker, Cut Panel PO), `colourOf` / `reasonLabel` as processReceiptRows takes them.
 */
export const processReceiptHtml = ({ ret, issue = {}, org = {}, colourOf, reasonLabel }) => {
  const { rows, hasColour, totals } = processReceiptRows(ret, { colourOf, reasonLabel });
  const head = [th('#'), hasColour && th('Colour', 'left'), th('Panel', 'left'), th('Size'), th('With vendor'), th('Good'),
    th('Rejected'), th('Still short'), th('Shortfall reason', 'left'), th('Remarks', 'left')].filter(Boolean).join('');
  const body = rows.map((r) => `<tr>${td(r.no, 'num')}${hasColour ? td(r.colour) : ''}${td(r.panel)}${td(r.size, '')}`
    + `<td class="num">${n(r.withVendor)}</td><td class="num total-col">${n(r.good)}</td><td class="num">${n(r.rejected)}</td>`
    + `<td class="num">${n(r.short)}</td>${td(r.reason)}${td(r.remarks)}</tr>`).join('');
  const foot = `<tr><td colspan="${hasColour ? 4 : 3}" class="left">Total</td><td class="num">${n(totals.withVendor)}</td>`
    + `<td class="num">${n(totals.good)}</td><td class="num">${n(totals.rejected)}</td><td class="num">${n(totals.short)}</td><td></td><td></td></tr>`;
  return page(org, titleOf('PanelReceipt', issue.vendorName, ret.returnDcNo), [
    headerBand({ org, docLabel: 'Receipt · Panels from Job Work', docNo: ret.returnDcNo, status: ret.issueStatus && statusLabel(ret.issueStatus) }),
    infoCards([
      { title: 'Received from (job worker)', name: issue.vendorName, details: [ret.vendorDcNo && `Vendor DC No.: ${ret.vendorDcNo}`] },
      ourCard('Received by', org),
    ]),
    detailsGrid([
      ['Receipt No.', ret.returnDcNo], ['Receipt date', day(ret.returnDate)], ['Vendor DC No.', ret.vendorDcNo], ['Our challan', ret.panelPoNo],
      ['Process', ret.processName], ['Cut PO', ret.cuttingPoNo], ['Cut Panel PO', issue.jobWorkPoNo], ['Issue status', ret.issueStatus && statusLabel(ret.issueStatus)],
    ]),
    itemsSection({ title: 'Panels received', head, body, foot }),
    noteStrip('Next step', 'Good panels go to Panel Check before bundling.'),
    ret.remarks && noteStrip('Remarks', ret.remarks),
    signatures([{ role: 'Received by' }, { role: 'Checked by' }, { role: "Job worker's representative" }]),
    printFooter(org),
  ]);
};

/**
 * The note that goes with bundles handed to sewing. `issue` is the saved bundle issue, `bundles` the bundles it
 * took (the saved issue's own list, else the ones the user ticked), `cutPo` the Cut PO as the drawer listed it.
 */
export const bundleIssueNoteHtml = ({ issue, bundles, cutPo = {}, org = {} }) => {
  const { rows, bySize, totalBundles, totalPcs } = bundleIssueNoteRows(bundles);
  const head = [th('#'), th('Bundle'), th('Size'), th('Pieces'), th('Serial range')].join('');
  const body = rows.map((r) => `<tr>${td(r.no, 'num')}${td(r.bundle, '')}${td(r.size, '')}<td class="num">${n(r.qty)}</td>${td(r.range, '')}</tr>`).join('');
  const foot = `<tr><td colspan="3" class="left">Total</td><td class="num">${n(totalPcs)}</td><td></td></tr>`;
  const totals = totalsBox([
    ...bySize.map((s) => ({ label: `Size ${s.size} · ${s.bundles} bundle${s.bundles === 1 ? '' : 's'}`, value: `${n(s.qty)} pcs` })),
    { label: 'Total pieces', value: `${n(totalPcs)} pcs`, kind: 'highlight' },
  ]);
  return page(org, titleOf('BundleIssueNote', issue.workOrderNo, issue.issueNo), [
    headerBand({ org, docLabel: 'Bundle Issue Note · Cutting to Sewing', docNo: issue.issueNo }),
    infoCards([ourCard('Issued by (cutting)', org, cutPo.unitName), { title: 'Issued to (sewing)', name: issue.workOrderNo && `Work Order ${issue.workOrderNo}` }]),
    detailsGrid([
      ['Issue No.', issue.issueNo], ['Issue date', day(issue.issueDate)], ['Cut PO', issue.cuttingPoNo], ['Work Order', issue.workOrderNo],
      ['Order', cutPo.orderNo], ['Style', cutPo.styleNo], ['Buyer', cutPo.buyer], ['Colour', cutPo.color],
    ]),
    itemsSection({ title: 'Bundles issued', head, body, foot }),
    summarySection({ label: 'Bundles', value: `${n(totalBundles)} bundles · ${n(totalPcs)} pcs`, totals }),
    issue.remarks && noteStrip('Remarks', issue.remarks),
    signatures([{ name: issue.issuedBy, role: 'Issued by (cutting)' }, { role: 'Received by (sewing)' }, { role: 'Authorised by' }]),
    printFooter(org),
  ]);
};
