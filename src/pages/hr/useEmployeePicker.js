import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useServerPicker from '../../hooks/useServerPicker';
import { searchEmployees } from '../../services/hr/employeeService';
import { employeeOptions } from '../../utils/hrLabels';

// Rows the server sends for a typed name or number; typing more narrows them.
const MATCHES = 50;

/**
 * Active employees for an HR employee picker.
 *
 * The pickers used to load one capped page (500 employees, 1000 on New Loan) and filter it on the client, so an
 * employee past that page could not be chosen at all (U365). The picker now opens on that same first page and, as
 * the user types, adds what the server finds by name or employee number (useServerPicker).
 *
 * `unitId` and `departmentId` narrow the list, and a change of either asks again: the old unit's rows are not
 * offered while the new ones load. With `needsUnit` the list stays empty until a unit is chosen.
 *
 * Spread `selectProps` onto the Select (it sets onSelect, so an employee chosen after typing keeps its label once
 * the typed text clears). Call `pick(id)` from its onChange to keep that employee's list record in
 * `picked`, for details its label does not carry; the rows themselves change as the user types. `refresh()` asks
 * the server again.
 */
const useEmployeePicker = ({ unitId, departmentId, needsUnit = false, firstPage = 500 } = {}) => {
  const scope = useRef({ unitId, departmentId });
  const fetchRows = useCallback((search) => {
    const { unitId: unit, departmentId: department } = scope.current;
    if (needsUnit && !unit) return Promise.resolve([]);
    return searchEmployees({
      search, unitId: unit, departmentId: department, status: 'ACTIVE', size: search ? MATCHES : firstPage,
    }).then((page) => page?.content || []);
  }, [needsUnit, firstPage]);

  const { rows, loading, onSearch, onOpenChange, refresh } = useServerPicker(fetchRows);

  useEffect(() => {
    scope.current = { unitId, departmentId };
    refresh();
  }, [unitId, departmentId, refresh]);

  // Employees chosen in this picker stay among its options. One found by typing would otherwise leave
  // the list when the select clears the typed text, and the select would show the bare id.
  const [chosen, setChosen] = useState(() => new Map());
  const onSelect = useCallback((id) => {
    const row = rows.find((e) => e.id === id);
    if (row) setChosen((prev) => (prev.get(id) === row ? prev : new Map(prev).set(id, row)));
  }, [rows]);
  const offered = useMemo(() => {
    if (!chosen.size) return rows;
    const ids = new Set(rows.map((e) => e.id));
    return [...rows, ...[...chosen.values()].filter((e) => !ids.has(e.id))];
  }, [rows, chosen]);

  const [picked, setPicked] = useState(null);
  const pick = useCallback((id) => setPicked(offered.find((e) => e.id === id) ?? null), [offered]);

  const selectProps = useMemo(() => ({
    options: employeeOptions(offered),
    onSearch,
    onOpenChange,
    onSelect,
    notFoundContent: loading ? 'Loading employees…' : undefined,
  }), [offered, onSearch, onOpenChange, onSelect, loading]);

  return { selectProps, loading, picked, pick, refresh };
};

export default useEmployeePicker;
