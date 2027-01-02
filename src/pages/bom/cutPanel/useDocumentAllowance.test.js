import { describe, it, expect } from 'vitest';
import { followedAllowance } from './useDocumentAllowance';

// A draft save re-takes the order's allowance; the inputs seeded from the old one follow it (U069).
describe('followedAllowance', () => {
  it('follows the document when the input still shows the allowance it was seeded with', () => {
    expect(followedAllowance(5, 5, 7)).toBe(7);
  });

  it('keeps an allowance the user typed', () => {
    expect(followedAllowance(8, 5, 7)).toBe(8);
  });

  it('follows from no allowance too', () => {
    expect(followedAllowance(null, null, 7)).toBe(7);
  });
});
