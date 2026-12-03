/**
 * Which tabs of the Export Docs Reports screen a user sees. Every tab needs the screen's own right
 * (export-packing-list view, the route's gate); a tab that declares `needs` also needs that right,
 * as its endpoint does: the invoice register, which shows invoice money, needs export-invoice view
 * (Export Docs Phase 6, owner decision Q2).
 *
 * Pure: the screen hands in its permission check (`can(module, operation)`).
 */

/** The reports this user may open, in the screen's order. */
export const reportsFor = (reports, can) => reports.filter((r) => !r.needs || can(r.needs.module, r.needs.operation));

/** The report shown: the one picked while the user may open it, else the first one they may. */
export const reportShown = (reports, key) => reports.find((r) => r.key === key) || reports[0];
