/**
 * The notification bell's filters (NotificationCenter).
 *
 * - All and Unread read the newest rows.
 * - Approvals and Export ask the server for their category (GET /notifications?category=), so a morning's
 *   Export Docs reminders, one row per shipment or packing list, cannot push the approvals out of the newest rows.
 *   Approvals keeps its rule: the requests, not the approved, rejected and referred-back outcomes its category
 *   also holds.
 * - Export, the Export Docs category, is offered to the users its notifications reach: those who can open
 *   shipments, packing lists or invoices (the server's NotificationPermissionMapping). "Export Docs" does not fit
 *   the panel's four equal tabs.
 */
import { hasPermission } from '../utils/permissions';
import { EXPDOC_MODULE } from '../utils/expDocConstants';

export const FILTER = {
  ALL: 'All',
  UNREAD: 'Unread',
  APPROVALS: 'Approvals',
  EXPORT_DOCS: 'Export',
};

/** The server's NotificationCategory a filter asks for. */
const CATEGORY = {
  [FILTER.APPROVALS]: 'APPROVALS',
  [FILTER.EXPORT_DOCS]: 'EXPORT_DOCS',
};

const EXPORT_DOCS_SCREENS = [EXPDOC_MODULE.SHIPMENTS, EXPDOC_MODULE.PACKING_LIST, EXPDOC_MODULE.INVOICE];

/** The filters offered to the signed-in user, in order. */
export const notificationFilters = () => [
  FILTER.ALL,
  FILTER.UNREAD,
  FILTER.APPROVALS,
  ...(EXPORT_DOCS_SCREENS.some((key) => hasPermission(key, 'view')) ? [FILTER.EXPORT_DOCS] : []),
];

/** The category a filter asks the server for, or null for the newest rows of every category. */
export const categoryOf = (filter) => CATEGORY[filter] ?? null;

/** The rows a filter shows, of those it loaded. */
export const filterRows = (rows, filter) => {
  if (filter === FILTER.UNREAD) return rows.filter((n) => !n.isRead);
  if (filter === FILTER.APPROVALS) return rows.filter((n) => n.type?.includes('REQUEST'));
  return rows;
};
