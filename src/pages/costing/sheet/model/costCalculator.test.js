// Golden tests: the cost sheet's totals, whole garment and per size, as they compute today
// (2026-10-12). The server's CostingCalculator stays authoritative on save; this is what the
// sheet shows while it is edited.
//   npx vitest run src/pages/costing/sheet/model/costCalculator.test.js
import { describe, test, expect } from 'vitest';
import { computeTotals, lossWarning, profitToMeetTarget, rowSizes } from './costCalculator';

const sheet = (commercial = {}) => ({
  sections: {
    // The second fabric is used on L only; the second process on S and M only
    fabric: [{ netCost: 200, sizes: '' }, { netCost: 50, sizes: 'L' }],
    localTrim: [{ price: 30, sizes: '' }],
    importedTrim: [{ priceUsd: 0.5, sizes: '' }],
    manufacturing: [{ cost: 60, sizes: '' }, { cost: 10, sizes: 'S, M' }],
    overhead: [{ cost: 20, sizes: '' }],
  },
  commercial: {
    agentCommissionPct: 5, profitPct: 10, targetPrice: '', perSizeOverrides: {}, syncPercentages: true, ...commercial,
  },
});
const INR_QUOTED_IN_USD = { currency: 'INR', quoteCurrency: 'USD', costingType: 'FOB', actualRate: 84, sizes: ['S', 'M', 'L'] };

describe('the whole garment', () => {
  test('making = fabric + accessories (imported at the rate) + manufacturing + markup; overheads on top', () => {
    const t = computeTotals(sheet(), INR_QUOTED_IN_USD, 83.8);
    expect(t).toMatchObject({
      fabric: 250, local: 30, importedUsd: 0.5, accessories: 72, manufacturing: 70, markup: 20, making: 412,
      agentPct: 5, profitPct: 10, usdToCostingRate: 84, costingToQuoteRate: 84,
    });
    expect(t.charges).toBeCloseTo(61.8, 10);
    expect(t.total).toBeCloseTo(473.8, 10);
    // Quoted in USD: the final price is the total over the rate, and is its own USD figure
    expect(t.final).toBeCloseTo(473.8 / 84, 10);
    expect(t.usd).toBe(t.final);
  });

  test('CMT leaves the fabric out of the making price (the buyer supplies it) but still reports it', () => {
    const t = computeTotals(sheet(), { ...INR_QUOTED_IN_USD, costingType: 'CMT' }, 83.8);
    expect(t.fabric).toBe(250);
    expect(t.making).toBe(162);
  });

  test('the target (USD) is a reference: the profit stays as typed, and the target only fills it on request', () => {
    const t = computeTotals(sheet({ targetPrice: 6.5 }), INR_QUOTED_IN_USD, 83.8);
    expect(t.profitPct).toBe(10);
    expect(t.total).toBeCloseTo(473.8, 10);
    // $6.50 at 84 is Rs 546: (546 - 412 - 5% of 412) / 412 = 27.524...% -> 27.52
    const profit = profitToMeetTarget(t, 6.5);
    expect(profit).toBe(27.52);
    const met = computeTotals(sheet({ targetPrice: 6.5, profitPct: profit }), INR_QUOTED_IN_USD, 83.8);
    expect(met.usd).toBeCloseTo(6.5, 3);
  });

  test('no target, no USD price or nothing costed: the profit for a target cannot be worked out', () => {
    const t = computeTotals(sheet(), INR_QUOTED_IN_USD, 83.8);
    expect(profitToMeetTarget(t, '')).toBeNull();
    expect(profitToMeetTarget({ ...t, usd: 0 }, 5)).toBeNull();
    expect(profitToMeetTarget({ ...t, making: 0 }, 5)).toBeNull();
  });

  test('B.2 import fabric (USD) joins the fabric total at the exchange rate: $3.00 at 91 is Rs 273', () => {
    const s = sheet();
    s.sections.fabric = [{ netCost: 100, sizes: '' }];
    s.sections.importFabric = [{ netCost: 1.5, sizes: '' }, { netCost: 1.5, sizes: '' }];
    const t = computeTotals(s, { ...INR_QUOTED_IN_USD, actualRate: 91 }, 83.8);
    expect(t).toMatchObject({ localFabric: 100, importFabricUsd: 3, importFabric: 273, fabric: 373 });
    expect(t.making).toBe(373 + t.accessories + 70 + 20);
  });

  test('the Import Rate converts the import fabric and imported trims; the Actual Rate still makes the quote', () => {
    const s = sheet();
    s.sections.fabric = [{ netCost: 100, sizes: '' }];
    s.sections.importFabric = [{ netCost: 3, sizes: '' }];
    const t = computeTotals(s, { ...INR_QUOTED_IN_USD, actualRate: 84, importRate: 90 }, 83.8);
    expect(t).toMatchObject({ usdToCostingRate: 90, usdToCostingRateFrom: 'IMPORT', costingToQuoteRate: 84 });
    expect(t).toMatchObject({ importFabric: 270, fabric: 370, accessories: 30 + 0.5 * 90 });
    expect(t.final).toBeCloseTo(t.total / 84, 10);
  });

  test('a sheet without an Import Rate converts its imports at the Actual Rate, as it did; a USD sheet ignores one', () => {
    expect(computeTotals(sheet(), INR_QUOTED_IN_USD, 83.8)).toMatchObject({ usdToCostingRate: 84, usdToCostingRateFrom: 'ACTUAL' });
    expect(computeTotals(sheet(), { ...INR_QUOTED_IN_USD, importRate: '' }, 83.8).usdToCostingRate).toBe(84);
    const usd = computeTotals(sheet(), { currency: 'USD', quoteCurrency: 'USD', costingType: 'FOB', importRate: 90 }, 83.8);
    expect(usd).toMatchObject({ usdToCostingRate: 1, usdToCostingRateFrom: 'SAME', accessories: 30.5 });
  });

  test('a sheet with no import fabric keeps every total it had', () => {
    const before = computeTotals(sheet(), INR_QUOTED_IN_USD, 83.8);
    const s = sheet();
    s.sections.importFabric = [];
    const after = computeTotals(s, INR_QUOTED_IN_USD, 83.8);
    expect(after).toMatchObject({ fabric: before.fabric, making: before.making, total: before.total, usd: before.usd });
    expect(after.importFabricUsd).toBe(0);
  });

  test('quoting in the costing currency: no conversion, and the USD figure uses the stored USD rate', () => {
    const t = computeTotals(sheet(), { currency: 'INR', quoteCurrency: 'INR', costingType: 'FOB', actualRate: 84 }, 83.8);
    expect(t.costingToQuoteRate).toBe(1);
    expect(t.final).toBeCloseTo(473.8, 10);
    expect(t.usd).toBeCloseTo(473.8 / 83.8, 10);
    expect(computeTotals(sheet(), { currency: 'INR', quoteCurrency: 'INR', actualRate: 84 }, 0).usd).toBe(0);
  });

  test('a USD sheet takes imported items one for one; a missing rate counts as 1', () => {
    const t = computeTotals(sheet(), { currency: 'USD', quoteCurrency: 'USD', costingType: 'FOB' }, 83.8);
    expect(t.usdToCostingRate).toBe(1);
    expect(t.accessories).toBe(30.5);
    expect(t.final).toBe(t.total);
  });
});

describe('per size', () => {
  test('a row with no sizes counts in every size; the sizes run in the sheet\'s order', () => {
    const t = computeTotals(sheet(), INR_QUOTED_IN_USD, 83.8);
    expect(t.sizeKeys).toEqual(['S', 'M', 'L']);
    expect(t.perSize.map((s) => [s.size, s.fabric, s.manufacturing, s.making])).toEqual([
      ['S', 200, 70, 362], ['M', 200, 70, 362], ['L', 250, 60, 402],
    ]);
    expect(t.perSize[2].total).toBeCloseTo(402 * 1.15, 10);
    expect(t.perSize[2]).toMatchObject({ agentPct: 5, profitPct: 10, targetPrice: '' });
  });

  test('synced percentages ignore the size overrides; unsynced, an override wins and the rest inherit', () => {
    const overrides = { L: { profitPct: 15, targetPrice: 600 } };
    const synced = computeTotals(sheet({ perSizeOverrides: overrides }), INR_QUOTED_IN_USD, 83.8);
    expect(synced.perSize[2]).toMatchObject({ profitPct: 10, targetPrice: 600 });
    const own = computeTotals(sheet({ perSizeOverrides: overrides, syncPercentages: false }), INR_QUOTED_IN_USD, 83.8);
    expect(own.perSize[2]).toMatchObject({ agentPct: 5, profitPct: 15, targetPrice: 600 });
    expect(own.perSize[2].total).toBeCloseTo(402 * 1.2, 10);
    expect(own.perSize[0].profitPct).toBe(10);
  });

  test('no per-size view until rows name at least two sizes; sizes off the sheet\'s list go last', () => {
    const one = sheet();
    one.sections.fabric = [{ netCost: 200, sizes: 'M' }];
    one.sections.manufacturing = [{ cost: 60, sizes: '' }];
    expect(computeTotals(one, INR_QUOTED_IN_USD, 83.8).perSize).toEqual([]);
    one.sections.overhead = [{ cost: 20, sizes: 'XXL,S' }];
    expect(computeTotals(one, INR_QUOTED_IN_USD, 83.8).sizeKeys).toEqual(['S', 'M', 'XXL']);
  });

  test('rowSizes splits on commas and drops blanks', () => {
    expect(rowSizes({ sizes: ' S, M ,,L ' })).toEqual(['S', 'M', 'L']);
    expect(rowSizes({})).toEqual([]);
  });
});

describe('a costing at a loss', () => {
  test('a negative profit or a final price below the target is a loss; a profitable sheet is not', () => {
    expect(lossWarning(computeTotals(sheet(), INR_QUOTED_IN_USD, 83.8), '')).toBeNull();
    expect(lossWarning(computeTotals(sheet(), INR_QUOTED_IN_USD, 83.8), 5)).toBeNull();
    const negative = computeTotals(sheet({ profitPct: -4 }), INR_QUOTED_IN_USD, 83.8);
    expect(negative.profitPct).toBe(-4);
    expect(negative.total).toBeCloseTo(412 * 1.01, 10);
    expect(lossWarning(negative, '')).toBe('This costing is at a loss: profit is -4%.');
    const below = computeTotals(sheet(), INR_QUOTED_IN_USD, 83.8);
    expect(lossWarning(below, 6)).toBe('This costing is at a loss: the final price $5.64 is below the target $6.00.');
  });

  test('a size below its own target is named', () => {
    const t = computeTotals(sheet({ perSizeOverrides: { L: { targetPrice: 7 } } }), INR_QUOTED_IN_USD, 83.8);
    expect(lossWarning(t, '')).toBe('This costing is at a loss: size L final price $5.50 is below its target $7.00.');
  });
});
