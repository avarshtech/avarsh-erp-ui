/**
 * The View button that opens a row from the keyboard (U253).
 *   npx vitest run src/pages/inventory/rowViewButton.test.js
 */
import { describe, test, expect, vi } from 'vitest';
import rowViewButtonProps from './rowViewButton';

const record = { id: 7, batchNumber: 'OSB/25-26/0007' };
const nameOf = (r) => r.batchNumber;

describe('rowViewButtonProps', () => {
  test('names the button after the record', () => {
    expect(rowViewButtonProps(record, () => {}, nameOf)['aria-label']).toBe('View OSB/25-26/0007');
  });

  test('a record without a name still gets a label', () => {
    expect(rowViewButtonProps(record, () => {}, () => undefined)['aria-label']).toBe('View');
  });

  test('opens the record and keeps the click from reaching the row', () => {
    const onView = vi.fn();
    const event = { stopPropagation: vi.fn() };
    rowViewButtonProps(record, onView, nameOf).onClick(event);
    expect(event.stopPropagation).toHaveBeenCalledTimes(1);
    expect(onView).toHaveBeenCalledWith(record);
  });
});
