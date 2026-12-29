/**
 * The cutting dashboard's Fabric Utilization tile (U272): the floor's figure when the dashboard sends it, today's
 * one-Cut-PO figure when it does not.
 *   npx vitest run src/pages/production/cutting/fabricUtilizationTile.test.js
 */
import { describe, test, expect } from 'vitest';
import { fabricUtilizationTile, hasFloorUtilization } from './fabricUtilizationTile';

const LEGACY = { cutPoNo: 'CPO-2026-0007', pct: 91.2 };

describe('fabricUtilizationTile', () => {
  test("the floor's figure, its unit and how many Cut POs it covers; the one Cut PO's is not used", () => {
    const dash = { fabricUtilizationPct: 87.4, fabricUtilizationUom: 'kg', fabricUtilizationCutPos: 4 };
    expect(fabricUtilizationTile(dash, LEGACY)).toEqual({
      title: 'Fabric Utilization (kg) · across 4 Cut POs', value: '87.4%',
    });
  });

  test('one Cut PO reads in the singular', () => {
    const dash = { fabricUtilizationPct: 80, fabricUtilizationUom: 'mtr', fabricUtilizationCutPos: 1 };
    expect(fabricUtilizationTile(dash).title).toBe('Fabric Utilization (mtr) · across 1 Cut PO');
  });

  test('nothing opened yet (null): the empty tile, not the one Cut PO', () => {
    const dash = { fabricUtilizationPct: null, fabricUtilizationUom: null, fabricUtilizationCutPos: 0 };
    expect(fabricUtilizationTile(dash, LEGACY)).toEqual({ title: 'Fabric Utilization', value: '—' });
  });

  test("today's API (no such field): the Cut PO the room works on, as before", () => {
    const dash = { todayOutput: 120, reCutPct: 1.5 };
    expect(fabricUtilizationTile(dash, LEGACY)).toEqual({ title: 'Fabric Utilization · CPO-2026-0007', value: '91.2%' });
    expect(fabricUtilizationTile(dash, { cutPoNo: 'CPO-2026-0007', pct: null }).value).toBe('—');
    expect(fabricUtilizationTile(dash, {})).toEqual({ title: 'Fabric Utilization', value: '—' });
  });
});

describe('hasFloorUtilization', () => {
  test('the field present, even null, is the new API; absent, or no answer yet, is not', () => {
    expect(hasFloorUtilization({ fabricUtilizationPct: null })).toBe(true);
    expect(hasFloorUtilization({ fabricUtilizationPct: 12.5 })).toBe(true);
    expect(hasFloorUtilization({ todayOutput: 1 })).toBe(false);
    expect(hasFloorUtilization(null)).toBe(false);
  });
});
