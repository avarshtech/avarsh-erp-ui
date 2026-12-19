import { useEffect, useState } from 'react';
import { getPoBomScope } from '../../../services/po/purchaseOrderService';
import { toBomScope } from '../poBomScope';

/**
 * The BOM scope of the orders a PO names: what its lines may buy (see poBomScope.js).
 * status: 'none' (no order named), 'loading', 'ready' or 'error'; scope is set only when 'ready'.
 */
export default function usePoBomScope(orderIds) {
  const key = [...new Set((orderIds || []).filter((id) => id != null))].sort((a, b) => a - b).join(',');
  const [state, setState] = useState({ key: '', status: 'none', scope: null });

  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    getPoBomScope(key.split(',').map(Number), { signal: controller.signal })
      .then((data) => setState({ key, status: 'ready', scope: toBomScope(data) }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, status: 'error', scope: null });
      });
    return () => controller.abort();
  }, [key]);

  if (!key) return { status: 'none', scope: null };
  return state.key === key ? state : { status: 'loading', scope: null };
}
