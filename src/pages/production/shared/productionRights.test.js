// Cutting and Sewing offer a write action only where the server would allow it (U263).
//   npx vitest run src/pages/production/shared/productionRights.test.js
import { describe, test, expect, vi } from 'vitest';

const granted = { current: {} };
vi.mock('../../../utils/permissions', () => ({
  hasPermission: (moduleId, op) => granted.current[moduleId]?.includes(op) ?? false,
}));

const { CUTTING, SEWING, can, canSave } = await import('./productionRights');

describe('production rights', () => {
  test('a right the user holds is true, any other false', () => {
    granted.current = { [CUTTING]: ['view', 'add'] };
    expect(can(CUTTING, 'add')).toBe(true);
    expect(can(CUTTING, 'update')).toBe(false);
    expect(can(SEWING, 'add')).toBe(false);
  });

  test('a new record is saved with add, a saved one with update', () => {
    granted.current = { [SEWING]: ['view', 'update'] };
    expect(canSave(SEWING, true)).toBe(false);
    expect(canSave(SEWING, false)).toBe(true);
    granted.current = { [SEWING]: ['view', 'add'] };
    expect(canSave(SEWING, true)).toBe(true);
    expect(canSave(SEWING, false)).toBe(false);
  });
});
