import { useState, useEffect, useCallback } from 'react';
import { getAttendanceReports } from '../../../services/hr/attendanceService';

/**
 * The months a unit already has a file for.
 *
 * <p>Its own hook so the screen stays under the line limit, and because the panel wants refreshing
 * from two places - when the unit changes, and when a file has just been read.</p>
 */
export const useAttendanceReports = (unitId) => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!unitId) { setReports([]); return; }
    setLoading(true);
    try {
      setReports(await getAttendanceReports(unitId));
    } catch {
      // axiosInstance already toasts; an archive that will not load must not break the screen.
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, [unitId]);

  useEffect(() => { refresh(); }, [refresh]);

  return { reports, loading, refresh };
};
