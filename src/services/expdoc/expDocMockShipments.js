/**
 * What the browser still derives for a shipment. The shipment itself is the API's
 * (/export-docs/shipments, through expDocService), and so are its document counts
 * (`packingListCount`, `invoiceCount` on the record) and its document set
 * (/export-docs/shipments/{id}/documents) since Export Docs Phase 6. What stays is the
 * decoration the screens and the template preview read.
 */
import { clone } from './expDocMockCommon';

/**
 * Derived, read-only decoration, never persisted. Exported because the invoice header
 * prints the consignee and notify blocks and must not re-derive them.
 */
export const decorate = (shipment) => {
  if (!shipment) return shipment;
  const out = clone(shipment);
  out.consignee = shipment.consignee || null;
  out.notify = shipment.notify || null;
  out.orderNos = (shipment.orders || []).map((o) => o.orderNo).filter(Boolean);
  out.containerCount = (shipment.containerNos || []).length;
  return out;
};
