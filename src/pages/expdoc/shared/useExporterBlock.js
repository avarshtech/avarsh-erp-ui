import { useState, useEffect } from 'react';
import { getExporterProfileExtra } from '../../../services/expdoc/expDocService';
import { readExportSettings } from '../../../services/expdoc/exportSettingsApi';
import { getCachedOrganisation, fetchAndCacheOrganisation } from '../../../services/admin/organisationService';
import { composeExporter } from './exporterBlock';

/**
 * The exporter block that every printed document in this module carries.
 *
 * It is a printable address, not just a name: Company Profile supplies the address, the IEC,
 * SWIFT, PAN and GST state code, and the export settings the references Company Profile has
 * no columns for (AD code, LUT, REX, AEPC), when set. See composeExporter.
 *
 * Shared by the packing list and the stickers so the same header cannot drift
 * between two documents describing the same shipment.
 */

/** Returns null until resolved; then always an object, with `block: ''` on failure. */
const useExporterBlock = () => {
  const [exporter, setExporter] = useState(null);

  useEffect(() => {
    let alive = true;
    const extra = getExporterProfileExtra();
    // The cached organisation resolves without a request; wrapping it in a promise
    // anyway keeps one code path and one place where state is set.
    const cached = getCachedOrganisation();
    Promise.all([
      Promise.resolve(cached || fetchAndCacheOrganisation()).catch(() => null),
      // Never throws: unreadable settings print the references blank
      readExportSettings(),
    ]).then(([org, settings]) => { if (alive) setExporter(composeExporter(org, extra, settings)); });
    return () => { alive = false; };
  }, []);

  return exporter;
};

export default useExporterBlock;
