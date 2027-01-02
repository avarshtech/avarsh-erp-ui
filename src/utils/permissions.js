/**
 * RBAC Permission System
 * Defines pages, operations, and permission utilities
 *
 * Permission JSON Structure (stored in DB & JWT token):
 * {
 *   "dashboard":        { "access": true, "operations": { "view": true } },
 *   "orders":           { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "order-actions":    { "access": true, "operations": { "refer_back": true, "cancel": true, "approve": true, "reject": true } },
 *   "bom":              { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "purchase-orders":  { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "po-approval":      { "access": true, "operations": { "approve": true, "reject": true, "cancel": true, "refer_back": true } },
 *   "cutting-po":       { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "work-order":       { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "finishing-po":     { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "production-cutting":   { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "production-sewing":    { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "production-finishing": { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "production-masters":   { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "inventory":        { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "inventory-qc":     { "access": true, "operations": { "view": true, "add": true, "update": true, "approve": true } },
 *   "inventory-issue":  { "access": true, "operations": { "view": true, "add": true, "update": true } },
 *   "inventory-adjustment": { "access": true, "operations": { "view": true, "add": true, "update": true, "approve": true } },
 *   "costing":          { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "costing-approval": { "access": true, "operations": { "approve": true, "revise": true } },
 *   "buyer-info":       { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "supplier-info":    { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "master-data":      { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "items":            { "access": true, "operations": { "view": true, "add": true, "update": true } },
 *   "style-master":     { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "size-presets":     { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "payment-terms":    { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "process-master":   { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "parts-master":     { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "overhead-master":  { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "users":            { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "roles":            { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "couriers":         { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "approval-flows":   { "access": true, "operations": { "view": true, "add": true, "update": true, "delete": true } },
 *   "company-profile":  { "access": true, "operations": { "view": true, "add": true, "update": true } },
 *   "ai-assistant":     { "access": true, "operations": { "view": true } }
 * }
 */

// ─── SECTIONS ───────────────────────────────────────────────────────────────
//
// One section per top-level sidebar group, so the permission matrix and the
// navigation an admin already knows are the same shape. The previous layout put
// 38 of the 64 screens into a single "Transactions" bucket, which is what made
// the matrix unreadable as screens kept arriving.
//
// `icon` names an @ant-design/icons export; the matrix resolves it through its
// own map, and assertRegistryIntegrity checks every name is present there.

export const SECTIONS = [
  { key: 'dashboard',  label: 'Dashboard',            icon: 'DashboardOutlined' },
  { key: 'orders',     label: 'Orders',               icon: 'ShoppingCartOutlined' },
  { key: 'bom',        label: 'Bill of Materials',    icon: 'FileTextOutlined' },
  { key: 'costing',    label: 'Costing',              icon: 'DollarOutlined' },
  { key: 'purchase',   label: 'Purchase Orders',      icon: 'ShoppingOutlined' },
  { key: 'samples',    label: 'Sample Requests',      icon: 'ExperimentOutlined' },
  { key: 'inventory',  label: 'Inventory',            icon: 'AppstoreOutlined' },
  { key: 'production', label: 'Production',           icon: 'ScissorOutlined' },
  { key: 'tna',        label: 'Time & Action',        icon: 'FieldTimeOutlined' },
  { key: 'expdoc',     label: 'Export Documentation', icon: 'ContainerOutlined' },
  { key: 'master',     label: 'Master Data',          icon: 'DatabaseOutlined',
    description: 'Every tab of the Master Data workspace is granted separately.' },
  { key: 'reports',    label: 'Reports',              icon: 'BarChartOutlined' },
  { key: 'hr',         label: 'HR & Payroll',         icon: 'TeamOutlined' },
  { key: 'assets',     label: 'Asset Management',     icon: 'ToolOutlined' },
  { key: 'admin',      label: 'Administration',       icon: 'SettingOutlined' },
];

// ─── OPERATION DEFINITIONS ─────────────────────────────────────────────────────

export const OPERATIONS = {
  VIEW: { id: 'view', name: 'View' },
  ADD: { id: 'add', name: 'Add' },
  UPDATE: { id: 'update', name: 'Update' },
  DELETE: { id: 'delete', name: 'Delete' },
  SUBMIT: { id: 'submit', name: 'Submit' },
  APPROVE: { id: 'approve', name: 'Approve' },
  REJECT: { id: 'reject', name: 'Reject' },
  CANCEL: { id: 'cancel', name: 'Cancel' },
  REFER_BACK: { id: 'refer_back', name: 'Refer Back' },
};

// Standard CRUD operations
export const STANDARD_OPERATIONS = ['view', 'add', 'update', 'delete'];

// Order Action operations
export const ORDER_ACTION_OPERATIONS = ['refer_back', 'cancel', 'approve', 'reject'];

// PO Approval operations
export const PO_APPROVAL_OPERATIONS = ['refer_back', 'cancel', 'approve', 'reject'];

// Bill Passing splits the clerk (add/update), the verifier (verify) and the
// approver (approve) across one module, the way inventory-qc already does.
export const BILL_PASSING_OPERATIONS = ['view', 'add', 'update', 'delete', 'verify', 'approve'];

// GRN approval-action operations — mirror exactly what the GRN helpers check:
// canApproveGRNReferBack → grn-approval.refer_back, canApproveGRNReversal → grn-reversal.approve
export const GRN_APPROVAL_OPERATIONS = ['refer_back'];
export const GRN_REVERSAL_OPERATIONS = ['approve'];

// Costing Approval operations
export const COSTING_APPROVAL_OPERATIONS = ['approve', 'revise'];

// Export documents (Packing List / Export Invoice) have NO approver: whoever
// builds a document finalises it, so there is no `approve` op. What remains are
// the maker rights (add/update) and the two post-finalise powers the PRD
// separates — `revise` opens a new draft version of a final document, `override`
// forces a non-default template version onto one document. Both are logged;
// neither is ordinary editing. Acknowledging a validation WARNing maps to
// `update`: every role that may acknowledge already holds an edit right.
// No `finalise` op — repo-wide, leaving Draft is gated on `update`
// (see canSubmitOrder below, and Bill Passing).
export const EXPORT_DOC_OPERATIONS = ['view', 'add', 'update', 'delete', 'revise', 'override'];

// Stickers have no lifecycle of their own — they inherit the packing list's
// state, so there is nothing to add/update/delete. What varies is who may put ink
// on paper: `print` from a final PL, `reprint` a carton/range (an audited
// exception), `override` to print from a still-Draft PL.
export const EXPORT_STICKER_OPERATIONS = ['view', 'print', 'reprint', 'override'];

// `publish` moves a Draft template to Active and retires the template's previous
// Active revision — the act that changes what new documents print, so it is
// separated from ordinary draft editing.
export const EXPORT_TEMPLATE_OPERATIONS = ['view', 'add', 'update', 'delete', 'publish'];

// Dashboard only has view
export const DASHBOARD_OPERATIONS = ['view'];

// ─── SCREEN REGISTRY ───────────────────────────────────────────────────────────
//
// ONE ENTRY PER URL-ADDRESSABLE SCREEN. This array is the single source of
// truth: MODULES, PERMISSION_GROUPS and getOperationsForModule are all derived
// from it below. Adding a screen means adding one row here and nothing else.
//
// Before this existed the same 64 screens were declared in four parallel lists
// that had to be hand-synced, and they had drifted: three screens declared one
// operation set in the matrix layout and a different one in the if-ladder that
// actually decided which checkboxes rendered.
//
//   id        REQUIRED  The key persisted in sys_roles.permissions (jsonb).
//                       NEVER rename without a Flyway backfill — see
//                       erp-purchase V29__split_production_rbac.sql.
//   name      REQUIRED  Label shown in the permission matrix.
//   section   REQUIRED  A SECTIONS[].key.
//   kind      REQUIRED  'dashboard' — read-only landing; ops must be ['view'].
//                       'screen'    — an ordinary routed screen.
//                       'tab'       — lives inside a shell page (e.g. /master).
//                       'approval'  — no route of its own; a bundle of rights
//                                     attached to the screen named by `requires`.
//   path      REQUIRED unless kind is 'approval'. The canonical landing route,
//                       and it must match a real <Route> in App.jsx.
//   routes    optional  Every route this key gates, when it gates more than one.
//   ops       REQUIRED  The authoritative operation list.
//   opLabels  optional  Per-screen label override, e.g. { delete: 'Cancel GRN' }.
//   requires  optional  A hard dependency on another screen, declared ONLY where
//                       the code actually enforces one.
//   description optional One line, shown muted under the name.
//   preview   optional  true while the screen keeps its data in the browser (a mock
//                       store) rather than the API: the menu tags it "Preview" and its
//                       routes show PreviewBanner. Remove it at the screen's API cutover.
//
// Order matters: buildPermissions walks this array, so it fixes the key order of
// the persisted jsonb.

export const SCREENS = [
  // ── Dashboard ──
  { id: 'dashboard', name: 'Dashboard', section: 'dashboard', kind: 'dashboard',
    path: '/', ops: DASHBOARD_OPERATIONS },
  // Admins only for now: this key lives only in the web app (admins see every SCREENS key), so a
  // grant to another role is dropped by the API until its registry learns the key.
  { id: 'virtual-factory', name: 'Virtual Factory', section: 'dashboard', kind: 'dashboard',
    path: '/virtual-factory', ops: DASHBOARD_OPERATIONS,
    description: 'Admins only for now — the 3D factory twin of live orders, materials and production' },

  // ── Orders ──
  { id: 'orders', name: 'Orders', section: 'orders', kind: 'screen',
    path: '/orders/list', routes: ['/orders/list', '/orders/new', '/orders/edit/:id'],
    ops: STANDARD_OPERATIONS },

  // ── Bill of Materials ──
  { id: 'bom', name: 'Bill of Materials', section: 'bom', kind: 'screen',
    path: '/bom/list', routes: ['/bom/list', '/bom/new', '/bom/edit/:id'],
    ops: STANDARD_OPERATIONS },
  // Process requirements. No approval step: Submit is add || update, update also edits a submitted requirement in
  // place until a PO is placed, cancel closes it; garment-process override submits a line above the order quantity.
  // Their job-work POs have keys of their own (cut-panel-po, garment-process-po, under Purchase Orders).
  { id: 'cut-panel', name: 'Cut Panel Requirement', section: 'bom', kind: 'screen',
    path: '/bom/cut-panel/list',
    routes: ['/bom/cut-panel/list', '/bom/cut-panel/new', '/bom/cut-panel/:id'],
    ops: ['view', 'add', 'update', 'delete', 'cancel'],
    opLabels: { delete: 'Delete draft', cancel: 'Close requirement' },
    description: 'Processes (printing, embroidery…) needed on cut panels before sewing.' },
  { id: 'garment-process', name: 'Garment Process Requirement', section: 'bom', kind: 'screen',
    path: '/bom/garment-process/list',
    routes: ['/bom/garment-process/list', '/bom/garment-process/new', '/bom/garment-process/:id'],
    ops: ['view', 'add', 'update', 'cancel', 'override'],
    opLabels: { cancel: 'Close requirement', override: 'Submit above order qty' },
    description: 'Processes (washing, dyeing…) needed on sewn garments.' },

  // ── Sample Requests ──
  { id: 'sample-requests', name: 'Sample Requests', section: 'samples', kind: 'screen',
    path: '/sample-requests/list',
    routes: ['/sample-requests/list', '/sample-requests/new', '/sample-requests/edit/:id'],
    ops: STANDARD_OPERATIONS },
  // dispatch marks the parcel sent, irreversibly; drafting a dispatch stays add / update.
  { id: 'sample-dispatches', name: 'Sample Dispatches', section: 'samples', kind: 'screen',
    path: '/sample-requests/dispatches/list',
    routes: ['/sample-requests/dispatches/list', '/sample-requests/dispatches/new', '/sample-requests/dispatches/edit/:id'],
    ops: [...STANDARD_OPERATIONS, 'dispatch'] },
  { id: 'sample-comments', name: 'Customer Comments', section: 'samples', kind: 'screen',
    path: '/sample-requests/comments', ops: STANDARD_OPERATIONS },
  // post issues an invoice (numbers and locks it); cancel withdraws an issued one.
  { id: 'sample-invoices', name: 'Invoices (Samples)', section: 'samples', kind: 'screen',
    path: '/sample-requests/invoices/list',
    routes: ['/sample-requests/invoices/list', '/sample-requests/invoices/new', '/sample-requests/invoices/edit/:id'],
    ops: [...STANDARD_OPERATIONS, 'post', 'cancel'],
    opLabels: { post: 'Issue' } },

  // ── Purchase Orders ──
  { id: 'purchase-orders', name: 'Supplier PO', section: 'purchase', kind: 'screen',
    path: '/purchase-orders/supplier-po/list',
    routes: ['/purchase-orders/supplier-po/list', '/purchase-orders/supplier-po/new', '/purchase-orders/supplier-po/edit/:id'],
    ops: STANDARD_OPERATIONS },
  { id: 'order-actions', name: 'Order Approval Actions', section: 'orders', kind: 'approval',
    requires: 'orders', ops: ORDER_ACTION_OPERATIONS,
    description: 'Act on an order awaiting approval, from inside the Orders screen.' },
  { id: 'po-approval', name: 'PO Approval Actions', section: 'purchase', kind: 'approval',
    requires: 'purchase-orders', ops: PO_APPROVAL_OPERATIONS,
    description: 'Act on a Supplier PO awaiting approval.' },
  { id: 'grn-approval', name: 'GRN Refer-Back Approval', section: 'inventory', kind: 'approval',
    requires: 'inventory', ops: GRN_APPROVAL_OPERATIONS },
  { id: 'grn-reversal', name: 'GRN Reversal Approval', section: 'inventory', kind: 'approval',
    requires: 'inventory', ops: GRN_REVERSAL_OPERATIONS },
  // approve is the approver's: approve, reject and refer back, and cancelling a PO once it is
  // approved. Submitting, and cancelling before approval, stay update.
  { id: 'cutting-po', name: 'Cutting PO', section: 'purchase', kind: 'screen',
    path: '/purchase-orders/cutting-po/list',
    routes: ['/purchase-orders/cutting-po/list', '/purchase-orders/cutting-po/new', '/purchase-orders/cutting-po/edit/:id'],
    ops: [...STANDARD_OPERATIONS, 'approve'] },
  { id: 'work-order', name: 'Work Orders', section: 'purchase', kind: 'screen',
    path: '/purchase-orders/work-order/list',
    routes: ['/purchase-orders/work-order/list', '/purchase-orders/work-order/new', '/purchase-orders/work-order/edit/:id'],
    ops: [...STANDARD_OPERATIONS, 'approve'] },
  // Work Order Print and Trims Card (CR-WOP-001): add generates, update submits, picks images, withdraws and issues,
  // verify checks, approve signs off, receive is the factory's acknowledgement, override changes a fabric's CAD
  // consumption. The module settings are a superuser's.
  { id: 'work-order-docs', name: 'WO Prints & Trims Cards', section: 'purchase', kind: 'screen',
    path: '/purchase-orders/work-order-docs/list',
    routes: ['/purchase-orders/work-order-docs/list', '/purchase-orders/work-order-docs/work-order/:workOrderId',
      '/purchase-orders/work-order-docs/settings'],
    ops: ['view', 'add', 'update', 'verify', 'approve', 'receive', 'override'],
    opLabels: {
      add: 'Generate',
      update: 'Submit / issue / choose images',
      verify: 'Check',
      approve: 'Approve / return to draft',
      receive: 'Acknowledge receipt',
      override: 'Override fabric consumption',
    },
    description: 'Controlled Work Order Prints and Trims Cards: generate, review, approve and issue to the factory.' },
  { id: 'finishing-po', name: 'Finishing PO', section: 'purchase', kind: 'screen',
    path: '/purchase-orders/finishing-po/list',
    routes: ['/purchase-orders/finishing-po/list', '/purchase-orders/finishing-po/new', '/purchase-orders/finishing-po/edit/:id'],
    ops: [...STANDARD_OPERATIONS, 'approve'] },
  // Job-work POs, against the BOM's process requirements. Approval is the engine's (approve, reject, send back);
  // cancel covers cancel and short close; override authorises a Cut Panel PO over-allocation / approves a
  // Garment Process PO excess. Submit is add || update.
  { id: 'cut-panel-po', name: 'Cut Panel PO', section: 'purchase', kind: 'screen',
    path: '/purchase-orders/cut-panel-po/list',
    routes: ['/purchase-orders/cut-panel-po/list', '/purchase-orders/cut-panel-po/new', '/purchase-orders/cut-panel-po/:id'],
    ops: ['view', 'add', 'update', 'delete', 'approve', 'reject', 'refer_back', 'cancel', 'override'],
    opLabels: {
      delete: 'Delete draft',
      approve: 'Approve / send PO',
      reject: 'Reject PO',
      refer_back: 'Send back PO',
      cancel: 'Cancel / short close PO',
      override: 'Authorise over-allocation',
    },
    description: 'Cut panel job work given to job workers against submitted Cut Panel Requirements.' },
  { id: 'garment-process-po', name: 'Garment Process PO', section: 'purchase', kind: 'screen',
    path: '/purchase-orders/garment-process-po/list',
    routes: ['/purchase-orders/garment-process-po/list', '/purchase-orders/garment-process-po/new', '/purchase-orders/garment-process-po/:id'],
    ops: ['view', 'add', 'update', 'delete', 'approve', 'reject', 'refer_back', 'cancel', 'override'],
    opLabels: {
      delete: 'Delete draft',
      approve: 'Approve / send PO',
      reject: 'Reject PO (back to draft)',
      refer_back: 'Send back PO',
      cancel: 'Cancel / short close PO',
      override: 'Approve PO excess',
    },
    description: 'Garment processing given to job workers against submitted Garment Process Requirements.' },

  // ── Time & Action ──
  { id: 'tna', name: 'Time & Action', section: 'tna', kind: 'screen',
    path: '/tna/control-tower',
    routes: ['/tna/control-tower', '/tna/my-activities', '/tna/exceptions', '/tna/analytics', '/tna/plan/:planId'],
    ops: STANDARD_OPERATIONS },
  { id: 'tna-masters', name: 'TNA Masters', section: 'tna', kind: 'screen',
    path: '/tna/masters', ops: STANDARD_OPERATIONS },
  // Key kept from the retired re-plan approval queue (FR-5.8); the screen is now Revisions & Audit.
  { id: 'tna-replan-approval', name: 'TNA Revisions & Audit', section: 'tna', kind: 'screen',
    path: '/tna/revisions', ops: STANDARD_OPERATIONS },

  // ── Production ──
  { id: 'production-cutting', name: 'Production — Cutting', section: 'production', kind: 'screen',
    path: '/production/cutting',
    routes: ['/production/cutting', '/production/cutting/marker-plan/new', '/production/cutting/marker-plan/:id',
             '/production/cutting/lay-audit/new', '/production/cutting/lay-audit/:id',
             '/production/cutting/tmb/new', '/production/cutting/tmb/:id',
             '/production/cutting/panel-check/new', '/production/cutting/panel-check/:id'],
    ops: STANDARD_OPERATIONS },
  // approve approves a production plan; loading the line and every later move stay update.
  { id: 'production-sewing', name: 'Production — Sewing', section: 'production', kind: 'screen',
    path: '/production/sewing',
    routes: ['/production/sewing', '/production/sewing/plan/new', '/production/sewing/plan/:id',
             '/production/sewing/measurement/new', '/production/sewing/measurement/:id',
             '/production/sewing/topse/new', '/production/sewing/topse/:id'],
    ops: [...STANDARD_OPERATIONS, 'approve'] },
  { id: 'production-finishing', name: 'Production — Finishing', section: 'production', kind: 'screen',
    path: '/production/finishing',
    routes: ['/production/finishing', '/production/finishing/checking/new', '/production/finishing/checking/:id'],
    ops: STANDARD_OPERATIONS },
  { id: 'production-packing', name: 'Production — Packing', section: 'production', kind: 'screen',
    path: '/production/packing/list',
    routes: ['/production/packing/list', '/production/packing/new', '/production/packing/edit/:id'],
    ops: STANDARD_OPERATIONS },
  // UI mock round 1: this key lives only in the web app (admins see every SCREENS key); the API key
  // and its grant migration come with the backend once the screens are signed off.
  { id: 'production-job-work', name: 'Production — Job Work', section: 'production', kind: 'screen',
    path: '/production/job-work',
    routes: ['/production/job-work'],
    ops: ['view', 'add', 'delete', 'receive', 'cancel', 'approve'],
    opLabels: {
      add: 'Enter daily progress · Raise pull-back · Inward job orders, principals, issues',
      delete: 'Delete latest progress entry',
      receive: 'Receive from vendor · Pull-back returns · Material in from principals · Returns to principals',
      cancel: 'Short-close job · Cancel receipt / pull-back · Close or cancel inward job orders',
      approve: 'Approve pull-back',
    },
    description: 'Job work both ways: outsourced jobs at vendors (daily status, receipts, pull-backs, order split) and work we do for principals on their material (job orders, party stock, returns, statements).',
    preview: true },

  // ── Export Documentation ──
  { id: 'export-shipments', name: 'Shipments', section: 'expdoc', kind: 'screen',
    path: '/export-docs/shipments/list',
    routes: ['/export-docs/shipments/list', '/export-docs/shipments/new', '/export-docs/shipments/edit/:id'],
    ops: STANDARD_OPERATIONS },
  { id: 'export-packing-list', name: 'Packing List', section: 'expdoc', kind: 'screen',
    path: '/export-docs/packing-lists/list',
    routes: ['/export-docs/packing-lists/list', '/export-docs/packing-lists/edit/:id',
             '/export-docs/reports', '/export-docs/audit'],
    ops: EXPORT_DOC_OPERATIONS,
    description: 'Also gates the export reports and the audit trail.' },
  { id: 'export-invoice', name: 'Export Invoice', section: 'expdoc', kind: 'screen',
    path: '/export-docs/invoices/list',
    routes: ['/export-docs/invoices/list', '/export-docs/invoices/edit/:id'],
    ops: EXPORT_DOC_OPERATIONS },
  { id: 'export-stickers', name: 'Carton Stickers', section: 'expdoc', kind: 'screen',
    path: '/export-docs/stickers', routes: ['/export-docs/stickers', '/export-docs/stickers/:plId'],
    requires: 'export-packing-list', ops: EXPORT_STICKER_OPERATIONS },
  { id: 'export-templates', name: 'Buyer Document Templates', section: 'expdoc', kind: 'screen',
    path: '/export-docs/templates/list',
    routes: ['/export-docs/templates/list', '/export-docs/templates/edit/:id', '/export-docs/templates/import'],
    ops: EXPORT_TEMPLATE_OPERATIONS },

  // ── Production masters (routed under /production, listed in the Production section) ──
  { id: 'production-masters', name: 'Production Masters', section: 'production', kind: 'screen',
    path: '/production/masters', ops: STANDARD_OPERATIONS },

  // ── Inventory ──
  //
  // One key used to gate four unrelated screens: a read-only KPI dashboard, the
  // GRN register with full CRUD, and the read-only stock register. So the
  // dashboard row offered Add, Update and Delete, none of which it can do, and
  // there was no way to let someone read stock without also letting them raise
  // a GRN. Split per the one-key-per-screen rule; `inventory` keeps its id so
  // no stored role loses its GRN rights.
  { id: 'inventory-dashboard', name: 'Inventory Dashboard', section: 'inventory', kind: 'dashboard',
    path: '/inventory/dashboard', ops: ['view'],
    description: 'Read-only stock and GRN indicators.' },
  // `cancel` reverses a posted GRN and `delete` removes a draft. Cancel used to
  // ride on the delete operation while the Delete button itself was gated by
  // nothing at all, so the checkbox named Delete authorised Cancel and actual
  // deletion was free. They are separate rights now.
  { id: 'inventory', name: 'GRN Register', section: 'inventory', kind: 'screen',
    path: '/inventory/grn/list',
    routes: ['/inventory/grn/list', '/inventory/grn/allowance',
             '/inventory/grn/fabric/new', '/inventory/grn/fabric/edit/:id',
             '/inventory/grn/accessories/new', '/inventory/grn/accessories/edit/:id'],
    ops: ['view', 'add', 'update', 'delete', 'cancel'],
    opLabels: { delete: 'Delete draft', cancel: 'Cancel GRN' },
    description: 'Goods receipt notes and the GRN allowance report.' },
  { id: 'inventory-stock', name: 'Stock Register', section: 'inventory', kind: 'screen',
    path: '/inventory/stock', ops: ['view'],
    description: 'Read-only stock balances.' },
  // `delete` removes a QC draft, and also governs the two QC masters — defect types
  // and trims QC criteria — which have no key of their own. It used to ride on
  // `update`, so anyone who could edit a draft could delete one and there was no way
  // to separate the two rights.
  { id: 'inventory-qc', name: 'Quality Control', section: 'inventory', kind: 'screen',
    path: '/inventory/qc',
    routes: ['/inventory/qc', '/inventory/qc/fabric/new', '/inventory/qc/fabric/:id',
             '/inventory/qc/trims/new', '/inventory/qc/trims/:id'],
    ops: ['view', 'add', 'update', 'delete', 'approve'],
    opLabels: { delete: 'Delete draft' } },
  { id: 'inventory-issue', name: 'Material Issue', section: 'inventory', kind: 'screen',
    path: '/inventory/issue',
    routes: ['/inventory/issue', '/inventory/issue/fabric/new', '/inventory/issue/accessories/new',
             '/inventory/issue/sample/fabric/new', '/inventory/issue/sample/trims/new'],
    ops: ['view', 'add', 'update'] },
  { id: 'inventory-adjustment', name: 'Stock Adjustment', section: 'inventory', kind: 'screen',
    path: '/inventory/adjustment',
    routes: ['/inventory/adjustment', '/inventory/adjustment/new', '/inventory/adjustment/:id'],
    ops: ['view', 'add', 'update', 'approve'] },
  { id: 'inventory-return-supplier', name: 'Return to Supplier', section: 'inventory', kind: 'screen',
    path: '/inventory/return-to-supplier', ops: ['view', 'add'] },
  // Multi-branch companies only: the menu entry and the screen key off isMultiBranch.
  // dispatch = goods leave the source store; receive = they land at the destination.
  { id: 'inventory-transfer', name: 'Stock Transfer', section: 'inventory', kind: 'screen',
    path: '/inventory/transfer',
    routes: ['/inventory/transfer', '/inventory/transfer/new', '/inventory/transfer/:id'],
    ops: ['view', 'add', 'update', 'dispatch', 'receive', 'cancel'] },
  // verify = the Accounts Executive check; approve = the value-band approver.
  { id: 'inventory-bill-passing', name: 'Bill Passing', section: 'inventory', kind: 'screen',
    path: '/inventory/bill-passing',
    routes: ['/inventory/bill-passing', '/inventory/bill-passing/:id', '/inventory/bill-passing/job-work/:id'],
    ops: BILL_PASSING_OPERATIONS },
  // `post` commits a batch to stock. It is checked by the screens
  // (OpeningStockBatchForm:54) but the old if-ladder never returned it, so the
  // button it gates was hidden from every role including Super Admin, whose map
  // is built from this same list. `delete` goes the other way: it was offered
  // and nothing ever read it. `finalize` sealed the feature after go-live and
  // is gone — the screen no longer locks, on either side.
  { id: 'opening-stock', name: 'Opening Stock Balance', section: 'inventory', kind: 'screen',
    path: '/inventory/opening-stock',
    routes: ['/inventory/opening-stock', '/inventory/opening-stock/fabric/new', '/inventory/opening-stock/fabric/:id',
             '/inventory/opening-stock/accessories/new', '/inventory/opening-stock/accessories/:id'],
    ops: ['view', 'add', 'update', 'post'],
    description: 'Post commits a batch to stock.' },

  // ── Costing ──
  { id: 'costing', name: 'Costing', section: 'costing', kind: 'screen',
    path: '/costing/list',
    routes: ['/costing/list', '/costing/new', '/costing/edit/:id', '/costing/compare', '/costing/:id', '/reports/order-pnl'],
    ops: STANDARD_OPERATIONS },
  { id: 'costing-approval', name: 'Costing Approval Actions', section: 'costing', kind: 'approval',
    requires: 'costing', ops: COSTING_APPROVAL_OPERATIONS },

  // ── Reports ──
  { id: 'reports', name: 'Reports & Analytics', section: 'reports', kind: 'screen',
    path: '/reports/list', routes: ['/reports/list', '/reports/builder/:id', '/reports/saved'],
    ops: STANDARD_OPERATIONS },

  // ── Master Data — every entry is a tab inside the /master workspace ──
  { id: 'buyer-info', name: 'Buyers', section: 'master', kind: 'tab',
    path: '/master', description: 'Order Entry', ops: STANDARD_OPERATIONS },
  { id: 'supplier-info', name: 'Suppliers', section: 'master', kind: 'tab',
    path: '/master', description: 'Purchase Order', ops: STANDARD_OPERATIONS },
  // Job workers and outside processing units. The pickers (costing, Cut Panel / Garment Process
  // POs, production POs) read vendors under their own keys; this key is for the master screen.
  { id: 'vendor-info', name: 'Vendors', section: 'master', kind: 'tab',
    path: '/master', description: 'Job-work POs, Production POs, Costing', ops: STANDARD_OPERATIONS },
  // `delete` has no control on Item Master — the API endpoint is a maintenance back door for
  // a Super Admin correcting a bad entry, and their superuser flag bypasses this matrix
  // anyway. It is declared so the endpoint stops riding on `update`, which silently gave
  // item deletion to every role holding edit rights. Leave the checkbox unticked.
  { id: 'items', name: 'Items', section: 'master', kind: 'tab',
    path: '/master', description: 'Purchase Order',
    ops: ['view', 'add', 'update', 'delete'],
    opLabels: { delete: 'Delete unused item' } },
  { id: 'master-data', name: 'Product Catalog', section: 'master', kind: 'tab',
    path: '/master', description: 'Categories, Sub-Categories, Item Types, UOM, Attributes',
    ops: STANDARD_OPERATIONS },
  { id: 'style-master', name: 'Style Master', section: 'master', kind: 'tab',
    path: '/master', description: 'Order Entry, Costing', ops: STANDARD_OPERATIONS },
  { id: 'size-presets', name: 'Size Presets', section: 'master', kind: 'tab',
    path: '/master', description: 'Order Entry, Costing', ops: STANDARD_OPERATIONS },
  { id: 'payment-terms', name: 'Payment Terms', section: 'master', kind: 'tab',
    path: '/master', description: 'Order Entry', ops: STANDARD_OPERATIONS },
  { id: 'terms-conditions', name: 'Terms & Conditions', section: 'master', kind: 'tab',
    path: '/master', description: 'Purchase Order', ops: STANDARD_OPERATIONS },
  { id: 'process-master', name: 'Processes', section: 'master', kind: 'tab',
    path: '/master', description: 'BOM, Manufacturing, Cut Panel, Garment Process', ops: STANDARD_OPERATIONS },
  { id: 'parts-master', name: 'Parts Master', section: 'master', kind: 'tab',
    path: '/master', description: 'BOM, Manufacturing, Cut Panel', ops: STANDARD_OPERATIONS },
  { id: 'overhead-master', name: 'Overheads', section: 'master', kind: 'tab',
    path: '/master', description: 'Costing, Shipment', ops: STANDARD_OPERATIONS },
  { id: 'couriers', name: 'Couriers', section: 'master', kind: 'tab',
    path: '/master', description: 'Sample Dispatch', ops: STANDARD_OPERATIONS },
  { id: 'branches', name: 'Branches', section: 'master', kind: 'tab',
    path: '/master', description: 'Organisation — sites, GSTIN, units', ops: STANDARD_OPERATIONS },
  // The rules a bill is checked against, kept off the bill workspace key so a bill clerk does not
  // set them. Saving a type is an upsert by code, so add covers editing one as well as creating it;
  // update is the tolerance. Either key reads the lists.
  { id: 'inventory-bill-passing-masters', name: 'Bill Passing Masters', section: 'master', kind: 'tab',
    path: '/master',
    description: 'Bill Passing — debit, charge and issue types (Add saves one, new or edited) and the tolerance (Update)',
    ops: STANDARD_OPERATIONS },

  // ── Administration ──
  { id: 'users', name: 'User Management', section: 'admin', kind: 'screen',
    path: '/admin/users', ops: STANDARD_OPERATIONS },
  { id: 'roles', name: 'Role & Access', section: 'admin', kind: 'screen',
    path: '/admin/roles', ops: STANDARD_OPERATIONS },
  { id: 'ai-assistant', name: 'AI Assistant', section: 'reports', kind: 'screen',
    path: '/reports/ai-chat', requires: 'reports', ops: ['view'] },
  { id: 'approval-flows', name: 'Approval Flows', section: 'admin', kind: 'screen',
    path: '/admin/approval-flows', ops: STANDARD_OPERATIONS },
  { id: 'company-profile', name: 'Company Profile', section: 'admin', kind: 'screen',
    path: '/admin/company-profile', ops: STANDARD_OPERATIONS },

  // ── HR & Payroll ──
  { id: 'hr-masters', name: 'HR Masters', section: 'hr', kind: 'screen',
    path: '/hr/masters', ops: STANDARD_OPERATIONS },
  { id: 'hr-employees', name: 'Employees', section: 'hr', kind: 'screen',
    path: '/hr/employees',
    routes: ['/hr/employees', '/hr/employees/new', '/hr/employees/edit/:id', '/hr/employees/:id'],
    ops: STANDARD_OPERATIONS },
  { id: 'hr-attendance', name: 'Attendance', section: 'hr', kind: 'screen',
    path: '/hr/attendance/calendar',
    // bulk and entry are redirects to import now, and stay listed so the guard still
    // covers the paths people have bookmarked.
    routes: ['/hr/attendance/calendar', '/hr/attendance/bulk', '/hr/attendance/entry',
             '/hr/attendance/import', '/hr/attendance/reports', '/hr/attendance/miss-punch',
             '/hr/attendance/gate-pass', '/hr/attendance/strength'],
    ops: [...STANDARD_OPERATIONS, 'approve', 'reject', 'lock'] },
  { id: 'hr-leave', name: 'Leave Management', section: 'hr', kind: 'screen',
    path: '/hr/leaves', routes: ['/hr/leaves', '/hr/leaves/balances'],
    ops: [...STANDARD_OPERATIONS, 'approve', 'reject'] },
  // pay marks an approved run paid.
  { id: 'hr-payroll', name: 'Payroll', section: 'hr', kind: 'screen',
    path: '/hr/payroll',
    routes: ['/hr/payroll', '/hr/payroll/new', '/hr/payroll/slip/:id', '/hr/payroll/:id'],
    ops: [...STANDARD_OPERATIONS, 'approve', 'cancel', 'pay'] },
  // approve is the write-off: closing or cancelling a loan, waiving an advance.
  { id: 'hr-loans', name: 'Loans & Advances', section: 'hr', kind: 'screen',
    path: '/hr/loans', routes: ['/hr/loans', '/hr/loans/:id', '/hr/advances'],
    ops: [...STANDARD_OPERATIONS, 'approve'],
    opLabels: { approve: 'Write off' } },
  { id: 'hr-bonus', name: 'Bonus', section: 'hr', kind: 'screen',
    path: '/hr/bonus', routes: ['/hr/bonus', '/hr/bonus/new', '/hr/bonus/:id'],
    ops: [...STANDARD_OPERATIONS, 'approve', 'cancel', 'pay'] },
  { id: 'hr-statutory', name: 'Statutory', section: 'hr', kind: 'screen',
    path: '/hr/statutory/pt',
    routes: ['/hr/statutory/pt', '/hr/statutory/pt/:id', '/hr/statutory/el', '/hr/statutory/el/:id',
             '/hr/statutory/pf', '/hr/statutory/esi'],
    ops: [...STANDARD_OPERATIONS, 'approve', 'pay'],
    description: 'Approve and Pay act on EL encashment runs.' },
  // pay settles an approved settlement, paying it out.
  { id: 'hr-fnf', name: 'F&F Settlement', section: 'hr', kind: 'screen',
    path: '/hr/fnf', routes: ['/hr/fnf', '/hr/fnf/new', '/hr/fnf/edit/:id', '/hr/fnf/:id'],
    ops: [...STANDARD_OPERATIONS, 'approve', 'pay'],
    opLabels: { pay: 'Settle' } },

  // Setup is separate from the register on purpose: a category's code becomes
  // part of every asset ID printed under it, so inventing categories is a
  // different job from adding assets.
  // Read-only, so view is its only operation. Separate from the register
  // because seeing the shape of the estate is not the same right as opening
  // every machine's purchase cost.
  { id: 'asset-dashboard', name: 'Asset Dashboard', section: 'assets', kind: 'dashboard',
    path: '/assets/dashboard', ops: ['view'],
    description: 'Read-only indicators, pending queues and recent movements.' },
  { id: 'assets', name: 'Asset Register', section: 'assets', kind: 'screen',
    path: '/assets',
    routes: ['/assets', '/assets/new', '/assets/:id', '/assets/:id/edit', '/assets/code/:code'],
    ops: STANDARD_OPERATIONS },
  { id: 'asset-setup', name: 'Asset Setup', section: 'assets', kind: 'screen',
    path: '/assets/setup', routes: ['/assets/setup'],
    ops: STANDARD_OPERATIONS,
    description: 'Categories, their extra fields, and the section and line levels of a location.' },
  // Raising a move and approving one are different jobs, and the approval is
  // what makes the movement history worth anything. dispatch and receive are
  // the two ends of the journey.
  { id: 'asset-transfers', name: 'Asset Transfers', section: 'assets', kind: 'screen',
    path: '/assets/transfers',
    routes: ['/assets/transfers', '/assets/transfers/new', '/assets/transfers/:id', '/assets/transfers/:id/edit'],
    ops: ['view', 'add', 'update', 'approve', 'reject', 'cancel', 'dispatch', 'receive'],
    description: 'Moving assets between units, departments, sections and lines.' },
  // Approval is Finance's call in the PRD, not the unit admin's - even though
  // the unit admin is the one who raises the request.
  { id: 'asset-disposals', name: 'Asset Disposals', section: 'assets', kind: 'screen',
    path: '/assets/disposals', routes: ['/assets/disposals'],
    ops: ['view', 'add', 'update', 'approve', 'reject', 'cancel'],
    description: 'Retiring assets. Approving a request is what marks an asset disposed.' },
  // HR reads this without any right over the register itself: they need the
  // exit-clearance list, not the asset master.
  { id: 'asset-assignments', name: 'Asset Assignments', section: 'assets', kind: 'screen',
    path: '/assets', routes: [],
    ops: ['view', 'add', 'update'],
    description: 'Issuing assets to employees and taking them back. Shown on the asset itself.' },
  // verify is one scan; lock is closing and reopening the run, which decides
  // whether anybody may still scan into it.
  // Read-only, and separate from the register: a report is a bulk read of the
  // whole estate including every machine's cost, which is a different right
  // from opening one asset.
  { id: 'asset-reports', name: 'Asset Reports', section: 'assets', kind: 'dashboard',
    path: '/assets/reports', ops: ['view'],
    description: 'The nine fixed asset reports, with Excel, PDF and print.' },
  { id: 'asset-verification', name: 'Asset Verification', section: 'assets', kind: 'screen',
    path: '/assets/verification',
    routes: ['/assets/verification', '/assets/verification/:id'],
    ops: ['view', 'add', 'verify', 'lock'],
    description: 'Physical checks that the assets recorded at a location are really there.' },
];

const SCREEN_BY_ID = SCREENS.reduce((acc, s) => { acc[s.id] = s; return acc; }, {});

// ─── DERIVED VIEWS ─────────────────────────────────────────────────────────────
// Everything below is generated from SCREENS. Do not hand-edit — change the
// registry instead.

/**
 * Legacy module registry, keyed by module id.
 *
 * Was a hand-written object literal keyed by UPPER_SNAKE names. Nothing outside
 * this file ever imported it by name; the only real uses are the
 * `Object.values(MODULES)` walks in buildPermissions and
 * normalizePermissionsForSave, which are unaffected by the key change.
 */
export const MODULES = Object.freeze(
  SCREENS.reduce((acc, s) => { acc[s.id] = s; return acc; }, {}),
);

// ─── Preview screens (data kept in the browser, not the API) ──────────────────

/** Ids of the screens flagged `preview` in SCREENS. */
export const PREVIEW_SCREEN_IDS = new Set(SCREENS.filter((s) => s.preview).map((s) => s.id));

const routePattern = (route) =>
  new RegExp(`^${route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:[^/]+/g, '[^/]+')}/?$`);
const PREVIEW_ROUTES = SCREENS.filter((s) => s.preview).flatMap((s) => (s.routes || [s.path]).map(routePattern));

/** True when `pathname` is one of a preview screen's routes. */
export const isPreviewPath = (pathname) => PREVIEW_ROUTES.some((re) => re.test(pathname));

// Every screen's routes, most specific first, so '/bom/cut-panel/:id' wins over a shorter match.
const SCREEN_ROUTES = SCREENS
  .flatMap((screen) => (screen.routes || [screen.path]).filter(Boolean).map((route) => ({ screen, route })))
  .sort((a, b) => b.route.length - a.route.length)
  .map(({ screen, route }) => ({ screen, pattern: routePattern(route) }));

/**
 * The SCREENS entry whose route matches `pathname` (e.g. '/orders/edit/42' → the 'orders' screen), or
 * null. The feedback widget uses it to say which module a bug report came from.
 */
export const findScreenByPath = (pathname) =>
  SCREEN_ROUTES.find(({ pattern }) => pattern.test(pathname))?.screen ?? null;

/** What a preview screen tells its users (PreviewBanner, the menu tag's tooltip). */
export const PREVIEW_MESSAGE =
  'Preview: data entered here is kept in this browser only and is not saved to the server.';

/** Grouped layout consumed by the permission matrix. */
export const PERMISSION_GROUPS = SECTIONS.map((section) => ({
  key: section.key,
  label: section.label,
  icon: section.icon,
  description: section.description,
  modules: SCREENS.filter((s) => s.section === section.key).map((s) => ({
    id: s.id,
    name: s.name,
    path: s.path,
    description: s.description,
    operations: s.ops,
    kind: s.kind,
    requires: s.requires,
    opLabels: s.opLabels,
  })),
}));

/** Sections with their screens attached — the matrix data source. */
export const getPermissionSections = () =>
  SECTIONS.map((section) => ({
    ...section,
    screens: SCREENS.filter((s) => s.section === section.key),
  }));

/**
 * Registry self-check, dev builds only.
 *
 * Every failure listed here is a drift class that actually happened while the
 * registry was four hand-synced lists: an operation the matrix offered but no
 * code read, an operation the code read but the matrix never rendered, a screen
 * filed under a section that did not exist, a dashboard row offering add/edit/
 * delete. Failing loudly at boot is cheaper than finding it in production.
 */
export const assertRegistryIntegrity = () => {
  const problems = [];
  const sectionKeys = new Set(SECTIONS.map((s) => s.key));
  const seen = new Set();

  SCREENS.forEach((s) => {
    if (seen.has(s.id)) problems.push(`duplicate screen id "${s.id}"`);
    seen.add(s.id);

    if (!sectionKeys.has(s.section)) problems.push(`"${s.id}" is in unknown section "${s.section}"`);
    if (!Array.isArray(s.ops) || s.ops.length === 0) problems.push(`"${s.id}" declares no operations`);
    if (new Set(s.ops).size !== s.ops.length) problems.push(`"${s.id}" repeats an operation`);

    if (s.kind === 'approval') {
      if (s.path) problems.push(`"${s.id}" is an approval bundle but declares a path`);
      if (!s.requires) problems.push(`"${s.id}" is an approval bundle but requires nothing`);
    } else if (!s.path) {
      problems.push(`"${s.id}" is a ${s.kind} but declares no path`);
    }

    // A dashboard is a read-only landing. Offering add/update/delete on one is
    // the exact complaint that started this work.
    if (s.kind === 'dashboard' && (s.ops.length !== 1 || s.ops[0] !== 'view')) {
      problems.push(`dashboard "${s.id}" must declare exactly ['view'], got [${s.ops}]`);
    }

    if (s.requires) {
      const parent = SCREEN_BY_ID[s.requires];
      if (!parent) problems.push(`"${s.id}" requires unknown screen "${s.requires}"`);
      else if (parent.kind === 'approval') problems.push(`"${s.id}" requires "${s.requires}", which is itself an approval bundle`);
    }
  });

  if (problems.length) {
    console.error(
      `[permissions] registry integrity: ${problems.length} problem(s)\n  - ${problems.join('\n  - ')}`,
    );
  }
  return problems;
};

if (import.meta.env?.DEV) assertRegistryIntegrity();

// ─── HELPER FUNCTIONS ──────────────────────────────────────────────────────────

export const getAllModules = () => Object.values(MODULES);
export const getAllOperations = () => Object.values(OPERATIONS);
export const getSidebarModules = () =>
  getAllModules().filter((m) => !['settings'].includes(m.id));

/**
 * Returns which operations apply to a given module ID.
 *
 * Was a 23-branch if-ladder that had to be kept in step with the matrix layout
 * by hand, and had drifted from it for three screens. Now a lookup into SCREENS.
 * The STANDARD_OPERATIONS fallback is deliberate: a legacy key still present in
 * a stored role must normalize rather than throw.
 */
export const getOperationsForModule = (moduleId) =>
  SCREEN_BY_ID[moduleId]?.ops ?? STANDARD_OPERATIONS;

// ─── EMPTY / ADMIN PERMISSION GENERATORS ───────────────────────────────────────

const buildPermissions = (defaultValue) => {
  const permissions = {};
  Object.values(MODULES).forEach((module) => {
    const ops = getOperationsForModule(module.id);
    permissions[module.id] = {
      access: defaultValue,
      operations: ops.reduce((acc, op) => {
        acc[op] = defaultValue;
        return acc;
      }, {}),
    };
  });
  return permissions;
};

export const getAdminPermissions = () => buildPermissions(true);
export const getEmptyPermissions = () => buildPermissions(false);

// ─── ROLE HELPERS ──────────────────────────────────────────────────────────────

export const isAdminRole = (role) => {
  if (!role) return false;
  try {
    const normalized = String(role).toLowerCase().replace(/[\s_-]+/g, '');
    return normalized === 'admin' || normalized === 'superadmin';
  } catch {
    return false;
  }
};

// ─── SESSION HELPERS ───────────────────────────────────────────────────────────
// Delegated to sessionStore for centralized, secure session management.
// This avoids direct sessionStorage access and ensures the token field
// is never persisted in browser storage.

import { getCachedUserDisplay, cacheUserDisplay } from '../services/auth/sessionStore';

export const getCurrentUser = () => getCachedUserDisplay();

export const setCurrentUser = (user) => cacheUserDisplay(user);

/**
 * Is the signed-in user a superuser?
 *
 * Reads `sys_roles.is_superuser` as the server reported it on /me/permissions — NOT
 * `isAdminRole()`, which matches the role NAME. The name match is what the menu and the
 * route guards still use, and it is kept for those, but it is not the server's boundary: a
 * role renamed away from "Admin" keeps the column and loses the string. Use this wherever
 * the client must agree with the server about who sees everything.
 */
export const isSuperuser = () => getCurrentUser()?.isSuperuser === true;

/** The signed-in user's role id, or null on a session cached before ids were surfaced. */
export const getCurrentRoleId = () => getCurrentUser()?.roleId ?? null;

/**
 * Get current user permissions.
 * Normalizes the token's permission object against known modules
 * so any module added later has a safe fallback.
 */
export const getCurrentUserPermissions = () => {
  const user = getCurrentUser();

  if (isAdminRole(user?.role)) {
    return getAdminPermissions();
  }

  const raw = user?.permissions;
  if (!raw || typeof raw !== 'object') return getEmptyPermissions();

  // Merge raw permissions with empty template so every key exists
  const empty = getEmptyPermissions();
  const merged = { ...empty };
  Object.keys(raw).forEach((moduleId) => {
    if (merged[moduleId]) {
      merged[moduleId] = {
        access: !!raw[moduleId]?.access,
        operations: {
          ...merged[moduleId].operations,
          ...(raw[moduleId]?.operations || {}),
        },
      };
    } else {
      merged[moduleId] = raw[moduleId];
    }
  });
  return merged;
};

// ─── PERMISSION CHECK FUNCTIONS ────────────────────────────────────────────────

export const hasModuleAccess = (moduleId) => {
  const permissions = getCurrentUserPermissions();
  if (!permissions || !permissions[moduleId]) return false;
  return permissions[moduleId].access === true;
};

export const hasPermission = (moduleId, operationId) => {
  const permissions = getCurrentUserPermissions();
  if (!permissions || !permissions[moduleId]) return false;
  if (!permissions[moduleId].access) return false;
  return permissions[moduleId].operations?.[operationId] === true;
};

export const hasOperationPermission = hasPermission;

export const hasAllPermissions = (checks) => {
  return checks.every(({ module, operation }) => hasPermission(module, operation));
};

export const hasAnyPermission = (checks) => {
  return checks.some(({ module, operation }) => hasPermission(module, operation));
};

// ─── ORDER ACTION HELPERS (linked to Orders access) ────────────────────────────

// Submit = user has add OR update access on orders (no separate permission needed)
export const canSubmitOrder = () =>
  hasPermission('orders', 'add') || hasPermission('orders', 'update');

export const canReferBackOrder = () =>
  hasModuleAccess('orders') && hasPermission('order-actions', 'refer_back');

export const canCancelOrder = () =>
  hasModuleAccess('orders') && hasPermission('order-actions', 'cancel');

export const canApproveOrderAction = () =>
  hasModuleAccess('orders') && hasPermission('order-actions', 'approve');

export const canRejectOrderAction = () =>
  hasModuleAccess('orders') && hasPermission('order-actions', 'reject');

export const canPerformOrderActions = () =>
  hasModuleAccess('orders') &&
  (canReferBackOrder() || canCancelOrder());

// ─── PO APPROVAL HELPERS (linked to PO access) ────────────────────────────────

export const canApprovePO = () =>
  hasModuleAccess('purchase-orders') && hasPermission('po-approval', 'approve');

export const canRejectPO = () =>
  hasModuleAccess('purchase-orders') && hasPermission('po-approval', 'reject');

export const canCancelPO = () =>
  hasModuleAccess('purchase-orders') && hasPermission('po-approval', 'cancel');

export const canReferBackPO = () =>
  hasModuleAccess('purchase-orders') && hasPermission('po-approval', 'refer_back');

export const canPerformApprovalActions = () =>
  hasModuleAccess('purchase-orders') &&
  (canApprovePO() || canRejectPO() || canCancelPO() || canReferBackPO());

// ─── GRN APPROVAL HELPERS (no approve/reject on GRN content; only on refer-back & reversal) ──

export const canRequestGRNReferBack = () =>
  hasModuleAccess('inventory');

export const canApproveGRNReferBack = () =>
  hasModuleAccess('inventory') && hasPermission('grn-approval', 'refer_back');

export const canRequestGRNReversal = () =>
  hasModuleAccess('inventory');

export const canApproveGRNReversal = () =>
  hasModuleAccess('inventory') && hasPermission('grn-reversal', 'approve');

// ─── QC APPROVAL HELPERS ────────────────────────────────────────────────────
// QC does not have a separate `qc-approval` sub-module (unlike PO / Orders /
// Costing). All approve/reject/refer-back actions are gated by the `approve`
// operation on the `inventory-qc` module itself, which is what the module
// registry at the top of this file declares for QC.

export const canApproveQC = () =>
  hasModuleAccess('inventory-qc') && hasPermission('inventory-qc', 'approve');

export const canRejectQC = () =>
  hasModuleAccess('inventory-qc') && hasPermission('inventory-qc', 'approve');

export const canRequestQCReferBack = () =>
  hasModuleAccess('inventory-qc') && hasPermission('inventory-qc', 'approve');

export const canApproveQCReferBack = () =>
  hasModuleAccess('inventory-qc') && hasPermission('inventory-qc', 'approve');

// ─── COSTING APPROVAL HELPERS (linked to Costing access) ────────────────────

export const canApproveCostSheet = () =>
  hasModuleAccess('costing') && hasPermission('costing-approval', 'approve');

export const canReviseCostSheet = () =>
  hasModuleAccess('costing') && hasPermission('costing-approval', 'revise');

// ─── PROCESS REQUIREMENT HELPERS (Cut Panel / Garment Process) ───────────────
// No approval step. Submit = add || update (as canSubmitOrder); status rules
// (Draft only, edited in place until a PO is placed…) live in utils/requirementStatus.js.

export const canSubmitRequirement = (moduleId) =>
  hasPermission(moduleId, 'add') || hasPermission(moduleId, 'update');

export const canCloseRequirement = (moduleId) => hasPermission(moduleId, 'cancel');

export const canSubmitGarmentProcessOverQty = () => hasPermission('garment-process', 'override');

// ─── FIRST ACCESSIBLE ROUTE ──────────────────────────────────────────────────

/**
 * Returns the first accessible route for the current user.
 * Used to redirect users who don't have dashboard permission.
 * Order matches the sidebar menu priority.
 */
export const getFirstAccessibleRoute = () => {
  // Derived from the registry, in section order. The hand-written table this
  // replaces listed 25 of the 64 screens, so a role holding only HR, inventory,
  // TNA, production-masters or approval-flows keys matched nothing and fell
  // through to '/' — the company dashboard it had no permission for. It also
  // carried a dead '/grn/list' entry for a module id that does not exist.
  for (const section of SECTIONS) {
    for (const screen of SCREENS) {
      if (screen.section !== section.key) continue;
      if (screen.kind === 'approval') continue; // no route of its own
      if (screen.path && hasModuleAccess(screen.id)) return screen.path;
    }
  }

  // Nothing at all is accessible. Profile is self-scoped and always reachable,
  // so it beats returning '/' and rendering a dashboard the user cannot hold.
  return '/profile';
};

// ─── PERMISSION VALIDATION ────────────────────────────────────────────────────

/**
 * Validate that at least one page permission is enabled for a role.
 * @returns {{ valid: boolean, message?: string }}
 */
export const validatePermissions = (permissions) => {
  if (!permissions || typeof permissions !== 'object') {
    return { valid: false, message: 'Permissions are required.' };
  }

  const hasAny = Object.values(permissions).some((mod) => mod.access === true);

  if (!hasAny) {
    return {
      valid: false,
      message: 'At least one page permission must be enabled for a role.',
    };
  }

  return { valid: true };
};

/**
 * Clear any screen whose `requires` parent has no access.
 *
 * The single enforcement point for dependencies. The rules used to live in three
 * places with three different memberships: the matrix UI honoured four pairs,
 * this normalizer enforced five, and the registry declared thirteen. The pair it
 * enforced but the UI did not - stickers needing a packing list - meant an admin
 * could tick Print, save successfully, reopen, and find it silently off.
 *
 * Returns a new object; the input is not mutated.
 */
export const applyDependencies = (permissions) => {
  const out = { ...permissions };
  SCREENS.forEach((screen) => {
    if (!screen.requires) return;
    if (out[screen.requires]?.access) return;
    out[screen.id] = {
      access: false,
      operations: screen.ops.reduce((acc, op) => { acc[op] = false; return acc; }, {}),
    };
  });
  return out;
};

/**
 * Why a screen cannot be granted right now, or null if it can.
 * Used by the matrix to disable a row and say what would unblock it.
 */
export const getBlockedReason = (screenId, permissions) => {
  const screen = SCREEN_BY_ID[screenId];
  if (!screen?.requires) return null;
  if (permissions?.[screen.requires]?.access) return null;
  return { requiresId: screen.requires, requiresName: SCREEN_BY_ID[screen.requires]?.name ?? screen.requires };
};

/**
 * Normalize permissions before saving to API.
 * Ensures only known modules with their applicable operations are saved, then
 * applies the registry's dependency rules.
 */
export const normalizePermissionsForSave = (permissions) => {
  const normalized = {};

  Object.values(MODULES).forEach((module) => {
    const modulePerms = permissions[module.id];
    const ops = getOperationsForModule(module.id);

    const operations = {};
    ops.forEach((op) => {
      operations[op] = !!(modulePerms?.operations?.[op]);
    });

    const access = Object.values(operations).some(Boolean);
    normalized[module.id] = { access, operations };
  });

  return applyDependencies(normalized);
};
