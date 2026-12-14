import { useCallback, useMemo, useState } from 'react';
import useServerPicker from '../../../hooks/useServerPicker';
import { searchEmployees } from '../../../services/hr/employeeService';

/** Employees the picker offers when it opens; typing asks the server for the rest. */
const PICKER_SIZE = 50;

const fetchInspectors = (search) => searchEmployees({ status: 'ACTIVE', search, size: PICKER_SIZE })
  .then((page) => page?.content || []);

const optionOf = (e) => ({ value: e.id, label: `${e.fullName} (${e.employeeNo})` });

/**
 * The Inspector select of the measurement and end-line (TOPSE) reports. It used to offer the first 200 active
 * employees only, so with more on the payroll the inspector could be missing, and one beyond them showed as a bare
 * id when a report was edited. Now the server is searched as the user types (useServerPicker), and the inspector in
 * hand is always an option: the one picked here, or the saved one by the name the report carries (`savedName`).
 *
 * Spread `onSearch` and `onOpenChange` onto the select, and call `remember(value)` from its onChange.
 */
const useInspectorPicker = (value, savedName) => {
  const picker = useServerPicker(fetchInspectors);
  const [picked, setPicked] = useState(null);
  const rowOptions = useMemo(() => picker.rows.map(optionOf), [picker.rows]);

  const options = useMemo(() => {
    if (value == null || rowOptions.some((o) => o.value === value)) return rowOptions;
    const label = picked?.value === value ? picked.label : savedName;
    return [{ value, label: label || String(value) }, ...rowOptions];
  }, [value, rowOptions, picked, savedName]);

  const remember = useCallback((next) => {
    setPicked(rowOptions.find((o) => o.value === next) ?? null);
  }, [rowOptions]);

  return {
    options, loading: picker.loading, onSearch: picker.onSearch, onOpenChange: picker.onOpenChange, remember,
  };
};

export default useInspectorPicker;
