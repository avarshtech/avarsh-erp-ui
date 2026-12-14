// Golden tests: the BOM quantity helpers as they behave today (2026-10-12).
//   npx vitest run src/utils/bomConstants.test.js
import { describe, test, expect } from 'vitest';
import {
  ALLOWANCE_POPUP_PROCESS_TYPES, BOM_STATUS, CONSUMPTION_MODE, EDITABLE_STATUSES, PROCESS_TYPES,
  buildOrderQtyGrid, calcLinePurchaseQty, calcMatrixTotal, calcPurchaseQty, calcPurchaseWidth,
  pickOrderColor, pruneProcessAllowances, allowanceDialogRows, savedProcessNames, resolveLineProcesses, toLineConsumptionUnit,
  purchaseTotalsByUom, formatPurchaseTotals, savedLinePurchase,
  calcTrimsTotal, calcVariantBreakdown, getStatusLabel, variantWidthInches, variantPurchaseWidths,
} from './bomConstants';

describe('status helpers', () => {
  test('labels a known status, spaces out an unknown one, and is blank for none', () => {
    expect(getStatusLabel(BOM_STATUS.DRAFT)).toBe('Draft');
    expect(getStatusLabel(BOM_STATUS.CREATED)).toBe('Created');
    expect(getStatusLabel('PARTLY_ORDERED')).toBe('PARTLY ORDERED');
    expect(getStatusLabel(null)).toBe('');
  });

  test('both statuses are editable; dyeing and printing open the allowance dialog', () => {
    expect(EDITABLE_STATUSES).toEqual(['DRAFT', 'CREATED']);
    expect(ALLOWANCE_POPUP_PROCESS_TYPES).toEqual([PROCESS_TYPES.FABRIC_DYEING, PROCESS_TYPES.FABRIC_PRINTING]);
  });
});

describe('calcPurchaseQty (BR-07): base plus process loss plus rejection, both on the base', () => {
  test('adds each allowance as a share of the base, not compounded', () => {
    expect(calcPurchaseQty(1000, 5, 3)).toBe(1080);
    expect(calcPurchaseQty('200', '10', '2.5')).toBe(225);
  });

  test('allowances default to none; a missing base is zero', () => {
    expect(calcPurchaseQty(250)).toBe(250);
    expect(calcPurchaseQty(null, 5, 5)).toBe(0);
    expect(calcPurchaseQty('abc', 5, 5)).toBe(0);
  });

  test('a percentage that is not a number gives NaN (only the base is guarded; the form sends numbers)', () => {
    expect(calcPurchaseQty(100, 'abc')).toBeNaN();
  });
});

describe('calcLinePurchaseQty: one BOM line, in its consumption UOM', () => {
  const allowances = [
    { processLossPercent: 2, rejectionPercent: 3, shipmentAllowancePercent: 1 },
    { processLossPercent: 1, rejectionPercent: 0, shipmentAllowancePercent: 2 },
  ];

  test('no quantity yet is null; no allowances returns the quantity untouched', () => {
    expect(calcLinePurchaseQty({ processAllowances: allowances }, 0)).toBeNull();
    expect(calcLinePurchaseQty({ processAllowances: allowances }, null)).toBeNull();
    expect(calcLinePurchaseQty({ processAllowances: [] }, 500)).toBe(500);
    expect(calcLinePurchaseQty(undefined, 500)).toBe(500);
  });

  test('simple mode sums every process: loss on the base, rejection and shipment together', () => {
    // loss 3%, rejection 3% + shipment 3% => 1000 + 30 + 60
    expect(calcLinePurchaseQty({ processAllowances: allowances }, 1000)).toBe(1090);
    expect(calcLinePurchaseQty({ consumptionMode: CONSUMPTION_MODE.SIMPLE, processAllowances: allowances }, 1000)).toBe(1090);
  });

  describe('matrix modes work size by size from the consumption matrix and the order grid', () => {
    const consumptionMatrix = { Navy: { S: 1.5, M: 2 }, Black: { S: 1 } };
    const orderQtyGrid = { Navy: { S: 100, M: 50 }, Black: { S: 20, M: 10 } };
    const perSize = [{
      processLossPercent: 10, rejectionPercent: 2, shipmentAllowancePercent: 3,
      sizeAllowances: { M: { rejectionPercent: 5 } },
    }];

    test('a size without its own allowance takes the flat one; a size with one overrides it field by field', () => {
      // S: 1.5 x 100 + 1 x 20 = 170, loss 10% + flat 2% + 3% => 195.5
      // M: 2 x 50 = 100, loss 10% + its own 5% rejection + the flat 3% shipment => 118
      const line = { consumptionMode: CONSUMPTION_MODE.SIZE_WISE, consumptionMatrix, processAllowances: perSize };
      expect(calcLinePurchaseQty(line, 270, orderQtyGrid, ['S', 'M'])).toBeCloseTo(313.5, 10);
    });

    test('process loss is the process\'s own: one figure added to every size, as in simple mode (U035)', () => {
      const line = { consumptionMode: CONSUMPTION_MODE.VARIANT_PER_SIZE, consumptionMatrix, processAllowances: perSize };
      expect(calcLinePurchaseQty(line, 270, orderQtyGrid, ['S', 'M'])).toBeCloseTo(313.5, 10);
      // Without the loss the line is the rejection and shipment alone: 178.5 + 108
      const noLoss = [{ ...perSize[0], processLossPercent: 0 }];
      expect(calcLinePurchaseQty({ ...line, processAllowances: noLoss }, 270, orderQtyGrid, ['S', 'M'])).toBeCloseTo(286.5, 10);
      // Two processes' losses add up, as their rejections do
      const twoLosses = [...perSize, { processLossPercent: 5, rejectionPercent: 0, shipmentAllowancePercent: 0 }];
      expect(calcLinePurchaseQty({ ...line, processAllowances: twoLosses }, 270, orderQtyGrid, ['S', 'M'])).toBeCloseTo(327, 10);
    });

    test('the finding\'s example: 1,000 kg with 8% loss, 2% rejection and 1% shipment orders 1,110 kg in every mode', () => {
      const dyeing = [{ processLossPercent: 8, rejectionPercent: 2, shipmentAllowancePercent: 1 }];
      const matrix = { Navy: { S: 2, M: 3 } };
      const grid = { Navy: { S: 200, M: 200 } };
      const sizeWise = { consumptionMode: CONSUMPTION_MODE.SIZE_WISE, consumptionMatrix: matrix, processAllowances: dyeing };
      expect(calcLinePurchaseQty(sizeWise, 1000, grid, ['S', 'M'])).toBeCloseTo(1110, 10);
      expect(calcLinePurchaseQty({ processAllowances: dyeing }, 1000)).toBeCloseTo(1110, 10);
    });

    test('the quantity passed in only has to be non-zero: the matrix decides the figure', () => {
      const line = { consumptionMode: CONSUMPTION_MODE.SIZE_WISE, consumptionMatrix, processAllowances: perSize };
      expect(calcLinePurchaseQty(line, 1, orderQtyGrid, ['S', 'M'])).toBeCloseTo(313.5, 10);
      // Sizes not walked count for nothing
      expect(calcLinePurchaseQty(line, 1, orderQtyGrid, ['S'])).toBeCloseTo(195.5, 10);
      expect(calcLinePurchaseQty(line, 1, orderQtyGrid)).toBe(0);
    });

    test('a matrix-mode line without a matrix falls back to the simple sum', () => {
      const line = { consumptionMode: CONSUMPTION_MODE.SIZE_WISE, processAllowances: allowances };
      expect(calcLinePurchaseQty(line, 1000, orderQtyGrid, ['S', 'M'])).toBe(1090);
    });
  });
});

describe('width and trims', () => {
  test('calcPurchaseWidth (BR-08) adds the shrinkage in inches', () => {
    expect(calcPurchaseWidth(58, 2)).toBe(60);
    expect(calcPurchaseWidth('56.5', '1.5')).toBe(58);
    expect(calcPurchaseWidth(58)).toBe(58);
    expect(calcPurchaseWidth(null, null)).toBe(0);
  });

  test('variantWidthInches reads W or Width in any case; null when the variant has none', () => {
    expect(variantWidthInches({ color: 'White', gsm: 160, width: '72 inch' })).toBe(72);
    expect(variantWidthInches({ Width: '58"' })).toBe(58);
    expect(variantWidthInches({ W: 60.5 })).toBe(60.5);
    expect(variantWidthInches({ color: 'White' })).toBeNull();
    expect(variantWidthInches({ width: '' })).toBeNull();
    expect(variantWidthInches(null)).toBeNull();
  });

  test('variantPurchaseWidths: each Variant-per-size variant gets its own finished width plus the shrinkage', () => {
    const variants = [
      { id: 1, attributes: { color: 'Navy Blue', width: '72 inch' } },
      { id: 2, attributes: { color: 'White', width: '58 inch' } },
      { id: 3, attributes: { color: 'Red' } },
    ];
    const mapping = { M: 2, L: 1, S: 1, XL: 2, XXL: 3 };
    expect(variantPurchaseWidths(['S', 'M', 'L', 'XL', 'XXL', 'XS'], mapping, variants, 0.75)).toEqual([
      { variantId: 1, sizes: ['S', 'L'], width: 72, purchaseWidth: 72.75 },
      { variantId: 2, sizes: ['M', 'XL'], width: 58, purchaseWidth: 58.75 },
      { variantId: 3, sizes: ['XXL'], width: null, purchaseWidth: null },
    ]);
    expect(variantPurchaseWidths(['S'], null, variants, 1)).toEqual([]);
  });

  test('calcTrimsTotal is consumption per garment times the order quantity', () => {
    expect(calcTrimsTotal(2, 1200)).toBe(2400);
    expect(calcTrimsTotal('0.5', '300')).toBe(150);
    expect(calcTrimsTotal(undefined, 10)).toBe(0);
  });
});

describe('buildOrderQtyGrid', () => {
  const summary = [
    { buyerPoNo: 'PO-1', colors: [{ name: 'Navy', quantities: { S: 10, M: 20 } }, { name: 'Black', quantities: { S: 5 } }] },
    { buyerPoNo: 'PO-2', colors: [{ name: 'Navy', quantities: { S: 1, L: '4', XL: 'n/a' } }] },
    { buyerPoNo: 'PO-3' },
  ];

  test('sums colour by size across every buyer PO; a quantity that is not a number counts as zero', () => {
    expect(buildOrderQtyGrid(summary)).toEqual({ Navy: { S: 11, M: 20, L: 4, XL: 0 }, Black: { S: 5 } });
  });

  test('one buyer PO when named; an unknown PO gives an empty grid', () => {
    expect(buildOrderQtyGrid(summary, 'PO-2')).toEqual({ Navy: { S: 1, L: 4, XL: 0 } });
    expect(buildOrderQtyGrid(summary, 'PO-X')).toEqual({});
  });
});

describe('calcMatrixTotal', () => {
  const grid = { Navy: { S: 100, M: 50 }, Black: { S: 20 } };

  test('sums consumption x ordered quantity over every cell', () => {
    expect(calcMatrixTotal({ Navy: { S: 1.5, M: 2 }, Black: { S: '1' } }, grid)).toBe(270);
  });

  test('a colour or size the order does not carry adds nothing; a missing input is zero', () => {
    expect(calcMatrixTotal({ Red: { S: 3 }, Navy: { XL: 4 } }, grid)).toBe(0);
    expect(calcMatrixTotal(null, grid)).toBe(0);
    expect(calcMatrixTotal({ Navy: { S: 1 } }, null)).toBe(0);
  });
});

describe('calcVariantBreakdown (no screen calls it today; the API\'s BomVariantBreakdown is what ships)', () => {
  const matrix = { Navy: { S: 1, M: 2 }, Black: { S: 1, M: 1 } };
  const grid = { Navy: { S: 100, M: 100 }, Black: { S: 50, M: 50 } };
  const mapping = { S: 11, M: 12 };

  test('nothing to split without a matrix, a grid or a mapping', () => {
    expect(calcVariantBreakdown(null, grid, mapping, [])).toEqual([]);
    expect(calcVariantBreakdown(matrix, null, mapping, [])).toEqual([]);
    expect(calcVariantBreakdown(matrix, grid, null, [])).toEqual([]);
  });

  test('one share per mapped size: its requirement across colours plus its allowance', () => {
    const process = [{ rejectionPercent: 2, shipmentAllowancePercent: 1, sizeAllowances: { M: { rejectionPercent: 4, shipmentAllowancePercent: 2 } } }];
    expect(calcVariantBreakdown(matrix, grid, mapping, process)).toEqual([
      { variantId: 11, size: 'S', totalReq: 150, allowancePercent: 3, purchaseQty: 154.5 },
      { variantId: 12, size: 'M', totalReq: 250, allowancePercent: 6, purchaseQty: 265 },
    ]);
  });

  test('KNOWN DIVERGENCE: only the first process\'s flat allowance reaches a size', () => {
    // The API's BomVariantBreakdown.allowancePerSize adds every process's flat allowance to each
    // size it does not name, which would make S 3% + 3% = 6% here. This function stops at the first
    // process because a size already in its map skips the flat fallback. Pinned as it is, since no
    // screen calls it; it must be fixed before anything does.
    const twoFlat = [
      { rejectionPercent: 2, shipmentAllowancePercent: 1 },
      { rejectionPercent: 3, shipmentAllowancePercent: 0 },
    ];
    const [s] = calcVariantBreakdown(matrix, grid, { S: 11 }, twoFlat);
    expect(s).toEqual({ variantId: 11, size: 'S', totalReq: 150, allowancePercent: 3, purchaseQty: 154.5 });
  });
});

describe('pickOrderColor (fabric base quantity)', () => {
  const colors = [{ name: 'Off White', qty: 1200 }, { name: 'White', qty: 800 }];

  test('prefers the exact colour over a partial one listed first', () => {
    expect(pickOrderColor(colors, 'White')).toEqual({ name: 'White', qty: 800 });
    expect(pickOrderColor(colors, ' off white ')).toEqual({ name: 'Off White', qty: 1200 });
  });

  test('accepts a partial match only when it is the only one', () => {
    expect(pickOrderColor([{ name: 'Mars Red', qty: 5 }], '18-1655 TCX / Mars Red')).toEqual({ name: 'Mars Red', qty: 5 });
    expect(pickOrderColor([{ name: 'Grey Melange', qty: 5 }, { name: 'Dark Grey Melange', qty: 6 }], 'Grey')).toBeNull();
  });

  test('returns null for no colour or no match', () => {
    expect(pickOrderColor(colors, '')).toBeNull();
    expect(pickOrderColor(colors, 'Navy')).toBeNull();
  });
});

describe('pruneProcessAllowances', () => {
  test('drops the allowances of removed processes', () => {
    const allowances = [{ processId: 1, processLossPercent: 8 }, { processId: 2, processLossPercent: 5 }];
    expect(pruneProcessAllowances(allowances, [1])).toEqual([{ processId: 1, processLossPercent: 8 }]);
    expect(pruneProcessAllowances(undefined, [1])).toEqual([]);
  });

  test('a removed process no longer adds to the purchase quantity', () => {
    const line = { processAllowances: [
      { processId: 1, processLossPercent: 8, rejectionPercent: 2, shipmentAllowancePercent: 1 },
      { processId: 2, processLossPercent: 5, rejectionPercent: 2, shipmentAllowancePercent: 0 },
    ] };
    expect(calcLinePurchaseQty(line, 100)).toBeCloseTo(118);
    const pruned = { processAllowances: pruneProcessAllowances(line.processAllowances, [1]) };
    expect(calcLinePurchaseQty(pruned, 100)).toBeCloseTo(111);
  });
});

describe('allowanceDialogRows', () => {
  const dyeing = { id: 1, processName: 'Dyeing', defaultProcessLossPercent: 8, defaultRejectionPercent: 2, defaultShipmentAllowancePercent: 1, defaultShrinkageInches: 0 };
  const compacting = { id: 2, processName: 'Compacting', defaultProcessLossPercent: 1, defaultRejectionPercent: 0 };

  test('keeps the saved values (per-size too) of processes already on the line', () => {
    const saved = [{ processId: 1, processLossPercent: 8, rejectionPercent: 3, shipmentAllowancePercent: 1, shrinkageInches: 0, sizeAllowances: { S: { rejectionPercent: 4 } } }];
    const rows = allowanceDialogRows([dyeing, compacting], saved);
    expect(rows[0]).toMatchObject({ id: 1, defaultRejectionPercent: 3, sizeAllowances: { S: { rejectionPercent: 4 } } });
    expect(rows[1]).toMatchObject({ id: 2, defaultProcessLossPercent: 1, defaultRejectionPercent: 0, defaultShipmentAllowancePercent: 0, sizeAllowances: {} });
  });
});

describe('savedProcessNames and resolveLineProcesses', () => {
  const active = [{ id: 1, processName: 'Dyeing', defaultProcessLossPercent: 8 }];

  test('reads names from stored processes, falling back to the allowances', () => {
    const names = savedProcessNames(
      [{ id: 1, processName: 'Dyeing' }, { id: 17 }, 5],
      [{ processId: 17, processName: 'Enzyme Wash' }, { processId: 5 }],
    );
    expect(names).toEqual({ 1: 'Dyeing', 17: 'Enzyme Wash' });
    expect(savedProcessNames(undefined, undefined)).toEqual({});
  });

  test('a retired process keeps its loaded name and its saved allowance in the dialog', () => {
    const procs = resolveLineProcesses([1, 17, 99], active, { 17: 'Enzyme Wash' });
    expect(procs).toEqual([active[0], { id: 17, processName: 'Enzyme Wash' }, { id: 99, processName: '99' }]);
    const saved = [{ processId: 17, processLossPercent: 4, rejectionPercent: 2, shipmentAllowancePercent: 1 }];
    const rows = allowanceDialogRows(procs, saved);
    expect(rows[1]).toMatchObject({ id: 17, processName: 'Enzyme Wash', defaultProcessLossPercent: 4, defaultRejectionPercent: 2 });
  });
});

describe('toLineConsumptionUnit', () => {
  test('converts a mass or a length into the line unit', () => {
    expect(toLineConsumptionUnit(0.245, 'kgs', 'gms')).toEqual({ value: 245, converted: true });
    expect(toLineConsumptionUnit(1.2, 'm', 'cm')).toEqual({ value: 120, converted: true });
  });

  test('keeps the value when the units match, or when either is unknown', () => {
    expect(toLineConsumptionUnit(0.245, 'kg', 'KG')).toEqual({ value: 0.245, converted: true });
    expect(toLineConsumptionUnit(0.245, undefined, 'gms')).toEqual({ value: 0.245, converted: true });
  });

  test('flags units of different kinds, returning the value as-is', () => {
    expect(toLineConsumptionUnit(0.245, 'kg', 'm')).toEqual({ value: 0.245, converted: false });
  });
});

describe('purchase totals per unit', () => {
  test('sums each unit separately instead of adding metres to pieces', () => {
    const totals = purchaseTotalsByUom([
      { qty: 1000, uom: 'm' }, { qty: 6180, uom: 'PCS' }, { qty: 250, uom: 'M' }, { qty: 0, uom: 'kg' }, { qty: null, uom: 'kg' },
    ]);
    expect(totals).toEqual([{ uom: 'M', qty: 1250 }, { uom: 'PCS', qty: 6180 }]);
    expect(formatPurchaseTotals(totals)).toBe('1,250 M · 6,180 PCS');
  });

  test('formats decimals and a missing unit, and is blank for nothing', () => {
    expect(formatPurchaseTotals([{ uom: 'KG', qty: 123456.789 }, { uom: '', qty: 2 }])).toBe('1,23,456.79 KG · 2');
    expect(formatPurchaseTotals(purchaseTotalsByUom([]))).toBe('');
  });

  test('a saved line counts in its purchase unit, or its consumption unit before conversions', () => {
    expect(savedLinePurchase({ purchaseQty: 1200, uom: 'GMS', purchaseQtyPrimary: 1.2, purchaseUom: 'KG' })).toEqual({ qty: 1.2, uom: 'KG' });
    expect(savedLinePurchase({ purchaseQty: 500, uom: 'PCS', purchaseQtyPrimary: null })).toEqual({ qty: 500, uom: 'PCS' });
  });
});
