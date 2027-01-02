import { describe, expect, it } from 'vitest';
import { judgeParameter, validateFabricQC } from './qcValidation';
import { FABRIC_QC_PARAMETERS, QC_PARAM_DIRECTION } from './inventoryConstants';

const { MIN, MAX, RANGE } = QC_PARAM_DIRECTION;

describe('judgeParameter — a QC parameter judged by its direction (the API’s FabricQcParameterRules)', () => {
  it('MAX: shrinkage within the limit either way passes, beyond it fails', () => {
    expect(judgeParameter(MAX, 5, 2)).toBe('Pass');
    expect(judgeParameter(MAX, 5, -2)).toBe('Pass');
    expect(judgeParameter(MAX, 5, 5)).toBe('Pass');
    expect(judgeParameter(MAX, 5, 6)).toBe('Fail');
    expect(judgeParameter(MAX, 5, -6)).toBe('Fail');
  });

  it('MIN: tensile strength and width at or above the standard pass, below it fail', () => {
    expect(judgeParameter(MIN, 200, 220)).toBe('Pass');
    expect(judgeParameter(MIN, 200, 200)).toBe('Pass');
    expect(judgeParameter(MIN, 200, 190)).toBe('Fail');
    expect(judgeParameter(MIN, 67, 68)).toBe('Pass');
    expect(judgeParameter(MIN, 67, 66)).toBe('Fail');
  });

  it('RANGE: GSM within ±5% of the standard passes, boundary included', () => {
    expect(judgeParameter(RANGE, 180, 171)).toBe('Pass');
    expect(judgeParameter(RANGE, 180, 189)).toBe('Pass');
    expect(judgeParameter(RANGE, 180, 170.9)).toBe('Fail');
    expect(judgeParameter(RANGE, 180, 189.1)).toBe('Fail');
  });

  it('judges nothing without a standard, a reading or a known direction', () => {
    expect(judgeParameter(MIN, null, 10)).toBeNull();
    expect(judgeParameter(MIN, 10, '')).toBeNull();
    expect(judgeParameter(undefined, 10, 10)).toBeNull();
  });

  it('accepts the numbers as strings, as an input may hold them', () => {
    expect(judgeParameter(MAX, '5', '-2')).toBe('Pass');
  });

  it('every numeric fabric parameter has a direction, no rating has one', () => {
    FABRIC_QC_PARAMETERS.forEach((def) => {
      if (def.type === 'number') expect(Object.values(QC_PARAM_DIRECTION)).toContain(def.direction);
      else expect(def.direction).toBeUndefined();
    });
  });
});

describe('validateFabricQC — parameter readings on submit', () => {
  const header = { grnId: 1, poLineItemId: 2, inspectionDate: '2026-01-10', inspector: 'R. Meenakshi' };
  const allParams = (overrides) => FABRIC_QC_PARAMETERS.map((def) => ({
    key: def.key,
    actual: def.type === 'rating' ? 4 : 10,
    ...(overrides[def.key] || {}),
  }));
  const paramErrors = (overrides) => validateFabricQC({ ...header, parameters: allParams(overrides) }, true)
    .filter((e) => e.startsWith('Parameter'));

  it('a negative shrinkage (growth) is a reading, not an error', () => {
    expect(paramErrors({ shrinkageLength: { actual: -2 }, shrinkageWidth: { actual: -1.5 } })).toEqual([]);
  });

  it('any other negative reading is refused', () => {
    expect(paramErrors({ tensileStrength: { actual: -1 } }))
      .toEqual(['Parameter "Tensile Strength": cannot be negative']);
  });
});
