// Node-only: the notification bell's filters (NotificationCenter), against stubbed permissions.
//   npx vitest run src/components/notificationFilters.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const perms = vi.hoisted(() => ({ granted: new Set() }));

vi.mock('../utils/permissions.js', () => ({
  hasPermission: (key, op) => perms.granted.has(`${key}:${op}`),
}));

const {
  FILTER, notificationFilters, categoryOf, filterRows,
} = await import('./notificationFilters.js');

beforeEach(() => {
  perms.granted = new Set();
});

describe('the filters offered', () => {
  test('without an Export Docs screen: All, Unread and Approvals, as before', () => {
    expect(notificationFilters()).toEqual(['All', 'Unread', 'Approvals']);
  });

  test.each(['export-shipments', 'export-packing-list', 'export-invoice'])(
    'Export, last, to a user who can open %s: the Export Docs notifications reach them',
    (key) => {
      perms.granted = new Set([`${key}:view`]);
      expect(notificationFilters()).toEqual(['All', 'Unread', 'Approvals', 'Export']);
    },
  );

  test('not to a user of the stickers or templates screens alone, whom none of them reaches', () => {
    perms.granted = new Set(['export-stickers:view', 'export-templates:view', 'export-shipments:add']);
    expect(notificationFilters()).not.toContain('Export');
  });
});

describe('what a filter asks the server for', () => {
  test('Approvals and Export ask for their category; All and Unread read the newest rows', () => {
    expect(categoryOf(FILTER.APPROVALS)).toBe('APPROVALS');
    expect(categoryOf(FILTER.EXPORT_DOCS)).toBe('EXPORT_DOCS');
    expect(categoryOf(FILTER.ALL)).toBeNull();
    expect(categoryOf(FILTER.UNREAD)).toBeNull();
  });
});

describe('the rows a filter shows', () => {
  const rows = [
    { id: 1, type: 'PO_APPROVAL_REQUEST', isRead: false },
    { id: 2, type: 'APPROVAL_COMPLETED', isRead: true },
    { id: 3, type: 'EXPORT_ETD_REMINDER', isRead: false },
    { id: 4, type: 'ORDER_CANCEL_REQUEST', isRead: true },
  ];

  test('Unread: the unread ones', () => {
    expect(filterRows(rows, FILTER.UNREAD).map((n) => n.id)).toEqual([1, 3]);
  });

  test('Approvals: the requests, not the outcomes its category also holds', () => {
    expect(filterRows(rows, FILTER.APPROVALS).map((n) => n.id)).toEqual([1, 4]);
  });

  test('All and Export: every row loaded', () => {
    expect(filterRows(rows, FILTER.ALL)).toEqual(rows);
    expect(filterRows(rows, FILTER.EXPORT_DOCS)).toEqual(rows);
  });
});
