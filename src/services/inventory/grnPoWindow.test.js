/**
 * The delivery date a GRN's invoice and challan dates are held to (UI audit U218): the later of the PO's
 * revised and original delivery dates, as the API's GRNService.receiptWindowEnd allows. The API is
 * replaced by a stub, so this needs no browser and no backend.
 *   npx vitest run src/services/inventory/grnPoWindow.test.js
 */
import { describe, test, expect, vi } from 'vitest';
import { validateFabricGRN } from '../../utils/grnValidation';

let pos = [];
vi.mock('../core/axiosInstance', () => ({
  default: { get: vi.fn(async () => ({ data: pos })) },
}));

const { getPurchaseOrdersForGRN } = await import('./inventoryService');

const windowEnd = async (po) => {
  pos = [{ id: 1, poDate: '2026-10-01', lineItems: [], ...po }];
  const [adapted] = await getPurchaseOrdersForGRN();
  return adapted.expectedDeliveryDate;
};

describe('GRN date window of a PO', () => {
  test('a revision that moves the delivery out widens the window to the revised date', async () => {
    expect(await windowEnd({ deliveryDate: '2026-10-05', revisedDeliveryDate: '2026-10-28' })).toBe('2026-10-28');
  });

  test('a revision that pulls the delivery in keeps the original date, as the API does', async () => {
    expect(await windowEnd({ deliveryDate: '2026-10-20', revisedDeliveryDate: '2026-10-10' })).toBe('2026-10-20');
  });

  test('a PO with no revision keeps its delivery date', async () => {
    expect(await windowEnd({ deliveryDate: '2026-10-05' })).toBe('2026-10-05');
    expect(await windowEnd({ deliveryDate: '2026-10-05', revisedDeliveryDate: null })).toBe('2026-10-05');
  });

  test('a revised date alone is the window', async () => {
    expect(await windowEnd({ revisedDeliveryDate: '2026-10-28' })).toBe('2026-10-28');
  });

  test('the range check takes a date up to the revised delivery date and refuses one after it', async () => {
    pos = [{ id: 1, poDate: '2026-10-01', deliveryDate: '2026-10-05', revisedDeliveryDate: '2026-10-28', lineItems: [] }];
    const [po] = await getPurchaseOrdersForGRN();
    const rangeErrors = (date) => validateFabricGRN({ invoiceDate: date, deliveryChallanDate: date }, false, { po })
      .filter((e) => /PO date range/.test(e));
    expect(rangeErrors('2026-10-20')).toEqual([]);
    expect(rangeErrors('2026-10-28')).toEqual([]);
    expect(rangeErrors('2026-10-29')).toHaveLength(2);
  });
});
