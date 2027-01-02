import { useEffect, useRef, useState } from 'react';
import { App } from 'antd';
import { useSearchParams } from 'react-router-dom';
import useServerList from '../../../hooks/useServerList';
import { useBranch } from '../../../context/BranchContext';
import { toastUnlessHandled } from '../../../utils/apiError';
import { getConfirmedOrders } from '../../../services/po/production/productionLookupService';

/**
 * A production PO list (Cutting PO, Work Order, Finishing PO): paged, filtered and searched on the server with
 * a stale-response guard (useServerList, U154); page, search and filters live in the URL, so a PO opened, edited
 * or saved returns to the list as it was left (U177).
 *
 * - `fetchPage`, `initialFilters`, `filterTypes`: useServerList's (module constants).
 * - `getById`, `notFoundText`, `onOpen`: the ?viewId=X deep link (My Approvals) opens that PO once; the
 *   parameter then leaves the address and the list's own parameters stay.
 *
 * Returns the list and the orders production POs are raised against (for the Buyer filter's choices).
 */
const useProductionPoList = ({ fetchPage, initialFilters, filterTypes, errorText, getById, notFoundText, onOpen }) => {
  const { message } = App.useApp();
  const list = useServerList(fetchPage, initialFilters, errorText, { urlState: true, filterTypes });
  const { load, goToFirstPage } = list;
  const onFirstPage = list.pagination.current === 1;

  // The header's branch switch (X-Branch-Id, not a query value) starts the list again from page 1
  const { activeBranchId } = useBranch();
  const lastBranch = useRef(activeBranchId);
  useEffect(() => {
    if (lastBranch.current === activeBranchId) return;
    lastBranch.current = activeBranchId;
    if (onFirstPage) load();
    else goToFirstPage();
  }, [activeBranchId, onFirstPage, load, goToFirstPage]);

  const [searchParams, setSearchParams] = useSearchParams();
  const [viewId] = useState(() => searchParams.get('viewId'));
  useEffect(() => {
    if (!viewId) return;
    getById(viewId)
      .then((po) => po && onOpen(po))
      .catch((e) => toastUnlessHandled(message, e, notFoundText));
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('viewId');
      return next;
    }, { replace: true });
  }, [viewId]); // eslint-disable-line react-hooks/exhaustive-deps -- once, for the address the list opened on

  const [orders, setOrders] = useState([]);
  useEffect(() => {
    let alive = true;
    getConfirmedOrders().then((o) => { if (alive) setOrders(o || []); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  return { list, orders };
};

export default useProductionPoList;
