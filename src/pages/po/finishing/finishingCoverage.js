import { PROD_PO_STATUS } from '../../../utils/productionConstants';

/** A Finishing PO that still covers its processes: a Cancelled or Rejected one does not (U153), as in the wizard. */
export const isLiveFinishingPo = (po) => po?.status !== PROD_PO_STATUS.CANCELLED && po?.status !== PROD_PO_STATUS.REJECTED;

/** The live Finishing POs of an order that cover one process. */
export const coveringPos = (fpos, processKey) => (fpos || [])
  .filter((f) => isLiveFinishingPo(f) && (f.processes || []).some((p) => p.processName === processKey));

/** The orders of a page of Finishing POs, in the page's order, each with that page's POs of it. */
export const ordersOfPage = (rows) => {
  const map = new Map();
  (rows || []).forEach((fpo) => {
    if (!map.has(fpo.orderId)) {
      map.set(fpo.orderId, { orderId: fpo.orderId, orderNo: fpo.orderNo, styleNo: fpo.styleNo, buyer: fpo.buyer, fpos: [] });
    }
    map.get(fpo.orderId).fpos.push(fpo);
  });
  return [...map.values()];
};
