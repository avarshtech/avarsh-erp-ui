import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { App } from 'antd';
import { toastUnlessHandled } from '../../../utils/apiError';
import useRequirementSiblings from './useRequirementSiblings';

/**
 * Why a load failed: 'missing' when the server answered that this requirement cannot be had (not found, no access,
 * a malformed link), where trying again cannot help; 'failed' otherwise (no answer, a timeout, a server error), and
 * always for a new requirement, which has nothing to be missing.
 */
export const loadFailureOf = (id, e) => {
  const status = e?.response?.status;
  const retryable = !status || status >= 500 || status === 408 || status === 429;
  return id && !retryable ? 'missing' : 'failed';
};

/**
 * Loads a requirement (or starts a new one) with its order context, the eligible orders and the order's other
 * requirements (CPR WRN-07, GPR OP-2). `config` (reducer, initialState, newDoc, api, noun) must be a module-level constant.
 */
const useRequirementDocument = (id, { reducer, initialState, newDoc, api, noun }) => {
  const { message } = App.useApp();
  const [state, dispatch] = useReducer(reducer, initialState);
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [loadFailure, setLoadFailure] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const siblings = useRequirementSiblings(api.forOrder, state.doc?.orderId, state.doc?.id);

  // A new requirement moves onto its own URL with the saved document in state: reloading would flash the skeleton.
  const heldId = useRef(null);
  useEffect(() => { heldId.current = state.doc?.id ?? null; });

  useEffect(() => {
    if (id && String(id) === String(heldId.current)) return undefined;
    let alive = true;
    (async () => {
      setLoading(true);
      setLoadFailure(null);
      try {
        const [list, doc] = await Promise.all([api.eligibleOrders(), id ? api.get(id) : newDoc(null)]);
        const order = doc.orderId ? await api.orderContext(doc.orderId) : null;
        if (!alive) return;
        setOrders(list);
        dispatch({ type: 'LOADED', doc, order });
      } catch (e) {
        toastUnlessHandled(message, e, `Could not load the ${noun}`);
        if (alive) {
          dispatch({ type: 'LOAD_FAILED' }); // never leave the previous document on screen
          setLoadFailure(loadFailureOf(id, e));
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [id, message, api, newDoc, noun, attempt]);

  /** Loads again after a failure that a retry may cure (loadFailure 'failed'). */
  const retryLoad = useCallback(() => setAttempt((n) => n + 1), []);

  /** Re-reads the saved requirement in place (Cancel edit, a refused revision) — no skeleton. */
  const reload = useCallback(() => api.get(id)
    .then(async (doc) => dispatch({ type: 'LOADED', doc, order: doc.orderId ? await api.orderContext(doc.orderId) : null }))
    .catch((e) => toastUnlessHandled(message, e, `Could not reload the ${noun}`)), [id, api, message, noun]);

  // The order picked last wins: picking A then B before A's details arrive must not end on A.
  const [orderLoading, setOrderLoading] = useState(false);
  const orderRequest = useRef(0);
  const selectOrder = useCallback(async (nextOrderId) => {
    const mine = ++orderRequest.current;
    setOrderLoading(true);
    try {
      const order = await api.orderContext(nextOrderId);
      if (mine === orderRequest.current) dispatch({ type: 'ORDER_SELECTED', order });
    } catch (e) {
      if (mine === orderRequest.current) toastUnlessHandled(message, e, 'Could not load the order');
    } finally {
      if (mine === orderRequest.current) setOrderLoading(false);
    }
  }, [api, message]);

  return { ...state, dispatch, loading, loadFailure, retryLoad, orders, siblings, selectOrder, orderLoading, reload };
};

export default useRequirementDocument;
