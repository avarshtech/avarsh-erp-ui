import { describe, test, expect, vi } from 'vitest';
import { importReviewColumns, hoursBetween } from './importReviewColumns';
import { keyOf } from './attendanceRows';

/**
 * A row is addressed by itself, never by where it sits on the page.
 *
 * Ant Design hands `render` the index within the page being drawn, while the screen holds every
 * row of the scope in one list. On page two the two disagreed: the amber flag was read off the
 * wrong row, and an edit was applied to the wrong row - a punch corrected on page two changed
 * another employee's day without saying so. These pin the row-keyed behaviour.
 */
const row = (employeeId, attendanceDate, extra = {}) => ({
  employeeId, attendanceDate, status: 'PRESENT', ...extra,
});

const columnBy = (columns, key) => columns.find((c) => c.key === key);

describe('the rows are addressed by employee and date', () => {
  const first = row(1, '2026-11-02');
  const second = row(2, '2026-11-02');

  test('the flag follows the row, whatever index the page gives it', () => {
    const issuesByKey = new Map([[keyOf(second), [{ message: 'In at 09:40' }]]]);
    const columns = importReviewColumns({ editable: true, onEdit: vi.fn(), leaveTypes: [], issuesByKey, scope: 'FILE' });
    const flag = columnBy(columns, 'flag');

    // The flagged row drawn as the first of its page, as page two would draw it
    expect(flag.render(null, second, 0)).not.toBeNull();
    // and an unflagged row at the index the flagged one holds in the full list
    expect(flag.render(null, first, 1)).toBeNull();
  });

  test('an edit names the row it was typed into, not its position', () => {
    const onEdit = vi.fn();
    const columns = importReviewColumns({
      editable: true, onEdit, leaveTypes: [], issuesByKey: new Map(), scope: 'FILE',
    });

    columnBy(columns, 'remarks').render('', second, 0).props.onChange({ target: { value: 'Late' } });

    expect(onEdit).toHaveBeenCalledWith(second, { remarks: 'Late' });
  });

  test('clearing a status clears what it cannot carry, on that row', () => {
    const onEdit = vi.fn();
    const half = row(3, '2026-11-04', { status: 'HALF_DAY', halfDaySession: 'SECOND_HALF', leaveTypeId: 9 });
    const columns = importReviewColumns({
      editable: true, onEdit, leaveTypes: [], issuesByKey: new Map(), scope: 'FILE',
    });

    columnBy(columns, 'status').render('HALF_DAY', half, 0).props.onChange('PRESENT');

    expect(onEdit).toHaveBeenCalledWith(half, {
      status: 'PRESENT', halfDaySession: null, leaveTypeId: null, leaveTypeName: null,
    });
  });
});

describe('hours between two punches', () => {
  test('an ordinary day', () => {
    expect(hoursBetween('09:00', '18:00')).toBe(9);
  });

  test('a shift that crosses midnight is not negative', () => {
    expect(hoursBetween('22:00', '06:00')).toBe(8);
  });

  test('one punch alone gives nothing', () => {
    expect(hoursBetween('09:00', null)).toBeNull();
  });
});
