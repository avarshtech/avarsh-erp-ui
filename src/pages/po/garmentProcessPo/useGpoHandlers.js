import { useCallback, useRef, useState } from 'react';
import { App } from 'antd';
import { lastRates } from '../../../services/po/garmentProcessPo/garmentProcessPoService';
import { getCachedOrganisation, fetchAndCacheOrganisation } from '../../../services/admin/organisationService';
import { vendorSnapshot } from '../../../utils/jobWorkPoLines';
import { printJobWorkPo } from '../../../utils/jobWorkPoPrint';

/**
 * Vendor and print handlers of the Garment Process PO. Choosing a vendor on a
 * draft re-applies its tax basis (IGST tick), its payment terms when they name a master
 * entry, and its last rates on lines without one — the change is audited on save (§13).
 * The vendor is set at once; its last rates follow and fill only the rates still empty on
 * the lines as they are then, and a later pick's answer wins over an earlier one's.
 * The approver's sign-off on a warned vendor is the Approval panel's (useGpoSignOff).
 */
const useGpoHandlers = ({ doc, dispatch, masters, value }) => {
  const { message } = App.useApp();
  const ratesRequest = useRef(0);

  const pickVendor = useCallback(async (v) => {
    const fromVendor = !masters.paymentTerms.length || masters.paymentTerms.some((t) => t.name === v.paymentTerms);
    dispatch({ type: 'PATCH', patch: { vendor: vendorSnapshot(v), paymentTerms: (fromVendor && v.paymentTerms) || doc.paymentTerms || null } });
    const mine = ++ratesRequest.current;
    if (!doc.lines[0]?.processLabel) return;
    try {
      const { byKey } = await lastRates({ vendor: v, lines: doc.lines });
      if (mine === ratesRequest.current) dispatch({ type: 'LAST_RATES', byKey });
    } catch {
      // The interceptor has said why; the rates stay as they are.
    }
  }, [doc, dispatch, masters.paymentTerms]);

  // `printing` spins Print while the organisation (letterhead) is fetched on first use
  const [printing, setPrinting] = useState(false);
  const print = useCallback(async () => {
    setPrinting(true);
    try {
      const org = getCachedOrganisation() || (await fetchAndCacheOrganisation()) || {};
      if (!printJobWorkPo(doc, value, org)) message.warning('Allow pop-ups to print the PO.');
    } finally {
      setPrinting(false);
    }
  }, [doc, value, message]);

  return { pickVendor, print, printing };
};

export default useGpoHandlers;
