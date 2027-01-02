import { describe, it, expect } from 'vitest';
import {
  pendingComponents, unchosenComponents, sectionCategory, isBlankLine, linesOf, shortNames,
} from './bomTemplate';

const MAIN = { code: 'F01', section: 'FABRIC', seq: 1, name: 'Main Fabric' };
const LINING = { code: 'F03', section: 'FABRIC', seq: 3, name: 'Lining' };
const LABEL = { code: 'T01', section: 'TRIMS', seq: 1, name: 'Main Label' };
const TEMPLATE = [MAIN, LINING, LABEL];

describe('BOM template rules', () => {
  it('pending = Available with no item; Not available, an item, and + Add Line lines do not count', () => {
    const chosen = { F01: true, F03: false, T01: true };
    expect(pendingComponents(TEMPLATE, chosen, []).map((c) => c.code)).toEqual(['F01', 'T01']);
    expect(pendingComponents(TEMPLATE, chosen, [{ templateComponent: 'F01', itemId: 4 }]).map((c) => c.code))
      .toEqual(['T01']);
    expect(pendingComponents(TEMPLATE, chosen, [{ templateComponent: 'F01', itemId: null }]).map((c) => c.code))
      .toEqual(['F01', 'T01']);
    expect(pendingComponents(TEMPLATE, chosen, [{ itemId: 9 }]).map((c) => c.code)).toEqual(['F01', 'T01']);
    expect(pendingComponents(TEMPLATE, null, [])).toEqual([]);
  });

  it('unchosen = neither Available nor Not available', () => {
    expect(unchosenComponents(TEMPLATE, { F01: true, F03: false }).map((c) => c.code)).toEqual(['T01']);
    expect(unchosenComponents(TEMPLATE, {}).length).toBe(3);
    expect(unchosenComponents(TEMPLATE, null)).toEqual([]);
  });

  it('a component line starts in its section\'s category', () => {
    const meta = [{ id: 1, name: 'Accessories' }, { id: 2, name: 'Fabric' }, { id: 3, name: 'Trims' }];
    expect(sectionCategory(meta, 'FABRIC').id).toBe(2);
    expect(sectionCategory(meta, 'TRIMS').id).toBe(3);
    expect(sectionCategory([], 'TRIMS')).toBeNull();
  });

  it('a blank line is one nobody touched; lines are linked by component code', () => {
    expect(isBlankLine({ key: 'a', categoryId: null, itemId: null })).toBe(true);
    expect(isBlankLine({ key: 'a', categoryId: 2 })).toBe(false);
    expect(isBlankLine({ key: 'a', id: 5 })).toBe(false);
    expect(isBlankLine({ key: 'a', templateComponent: 'F01' })).toBe(false);
    expect(linesOf([{ templateComponent: 'F01' }, { templateComponent: 'T01' }, {}], 'F01')).toHaveLength(1);
  });

  it('long name lists are cut short', () => {
    expect(shortNames(TEMPLATE)).toBe('Main Fabric, Lining, Main Label');
    expect(shortNames(TEMPLATE, 2)).toBe('Main Fabric, Lining and 1 more');
  });
});
