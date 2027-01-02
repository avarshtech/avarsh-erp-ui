import { searchOrders } from '../../services/orders/orderService';

/**
 * A buyer is deactivated only when none of its orders is still open or in progress (owner decision on
 * review U290): a completed or cancelled order does not hold it back.
 */
export const CLOSED_ORDER_STATUSES = ['COMPLETED', 'CANCELLED'];

/** The buyer's orders that are neither completed nor cancelled, from a list of orders. */
export const openOrdersOf = (orders, buyerId) => (Array.isArray(orders) ? orders : [])
  .filter((o) => o && Number(o.buyerId) === Number(buyerId) && !CLOSED_ORDER_STATUSES.includes(o.status));

/**
 * The buyer's open orders the caller can see. The order search matches the buyer's name as text, so the
 * rows are kept to this buyer by id. It covers the caller's working branch only; the API's own check on
 * deactivation covers every branch. Quiet: the caller decides what a failed look-up means.
 */
export const findOpenOrders = async (buyer) => {
  const { content } = await searchOrders(
    { search: buyer.name, size: 500, sort: 'id', direction: 'desc' },
    { silent: true },
  );
  return openOrdersOf(content, buyer.id);
};

/** "SG/26-27/1001, SG/26-27/1002 and 3 more" */
export const describeOrders = (orders, shown = 3) => {
  const nos = orders.map((o) => o.orderNo || `#${o.id}`);
  if (nos.length <= shown) return nos.join(', ');
  return `${nos.slice(0, shown).join(', ')} and ${nos.length - shown} more`;
};
