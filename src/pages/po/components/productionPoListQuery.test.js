import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { buyerOptions, productionPoQuery } from './productionPoListQuery';

describe('productionPoQuery (a production PO list page as the server search)', () => {
  it('sends a 0-based page, the filters by their server names and the date range as days', () => {
    expect(productionPoQuery({
      page: 3, size: 25, search: 'ORD/0003', status: 'DRAFT', unitType: 'VENDOR', buyer: 'Next PLC',
      dateRange: [dayjs('2026-06-01'), dayjs('2026-06-30')],
    })).toEqual({
      page: 2, size: 25, search: 'ORD/0003', status: 'DRAFT', processingUnitType: 'VENDOR', buyer: 'Next PLC',
      process: undefined, vendorId: undefined, dateFrom: '2026-06-01', dateTo: '2026-06-30',
    });
  });

  it('sends the Finishing filters and leaves the view mode and empty filters out', () => {
    const q = productionPoQuery({ page: 1, size: 10, process: 'IRONING', vendor: 101, view: 'byOrder', dateRange: null });
    expect(q).toMatchObject({ page: 0, size: 10, process: 'IRONING', vendorId: 101 });
    expect(q).not.toHaveProperty('view');
    expect(q.search).toBeUndefined();
    expect(q.dateFrom).toBeUndefined();
  });
});

describe('buyerOptions', () => {
  it('joins the orders\', the rows\' and the chosen buyer once each, by name', () => {
    expect(buyerOptions([{ buyer: 'Next PLC' }, { buyer: 'Asda' }], [{ buyer: 'Next PLC' }, { buyer: null }], 'Zara'))
      .toEqual([
        { value: 'Asda', label: 'Asda' }, { value: 'Next PLC', label: 'Next PLC' }, { value: 'Zara', label: 'Zara' },
      ]);
  });

  it('copes with nothing loaded yet', () => {
    expect(buyerOptions(undefined, undefined, undefined)).toEqual([]);
  });
});
