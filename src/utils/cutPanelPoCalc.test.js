import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { validateCpp } from './cutPanelPoCalc';

const RULE = 'The expected delivery date cannot be before the PO date.';
const doc = (requiredDeliveryDate) => ({
  poDate: '2026-10-12', requiredDeliveryDate, process: { name: 'Panel Printing', label: 'Panel Printing' }, vendor: { id: 1 },
  paymentTerms: '30 days', returnTo: 'CUTTING', returnUnitName: 'Unit 1', lines: [], overrides: [],
});
const blockingOf = (d) => validateCpp(d, {}, { today: dayjs('2026-10-14') }).blocking;

describe('validateCpp: expected delivery date against the PO date', () => {
  it('blocks a delivery date before the PO date', () => {
    expect(blockingOf(doc('2026-10-05'))).toContain(RULE);
  });

  it('accepts the PO date itself and any later date', () => {
    expect(blockingOf(doc('2026-10-12'))).not.toContain(RULE);
    expect(blockingOf(doc('2026-11-01'))).not.toContain(RULE);
  });
});
