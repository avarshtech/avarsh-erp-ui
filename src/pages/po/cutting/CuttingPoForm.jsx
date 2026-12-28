import { useState, useEffect, useCallback, useRef } from 'react';
import { App, Card, Form, Tabs, Col, Input, InputNumber, Button, Typography, Space, Spin, Alert } from 'antd';
import dayjs from 'dayjs';
import { useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import { ActionButton } from '../../../components/buttons';
import { FormSelect, FormDatePicker, FormSection } from '../../../components/form';
import { numericInputProps } from '../../../utils/inputHelpers';
import useBusyAction from '../../../hooks/useBusyAction';
import useFormValuesWhenReady from '../../../hooks/useFormValuesWhenReady';
import { toastUnlessHandled, errorText } from '../../../utils/apiError';
import { listPath } from '../../../utils/listMemory';
import SizeColorMatrix from '../SizeColorMatrix';
import ProcessingUnitSelector from '../components/ProcessingUnitSelector';
import ConsumptionComparisonPanel from '../components/ConsumptionComparisonPanel';
import { fabricCadsOf, withStoredCads } from '../components/fabricCads';
import MaterialStockPanel from '../components/MaterialStockPanel';
import MarkerUploadCard from '../components/MarkerUploadCard';
import PpSampleGate from '../components/PpSampleGate';
import ReferBackNotice from '../components/ReferBackNotice';
import {
  PO_TYPE, PO_ACTION, isPpApproved, computeVariancePercent, computePlannedQty, VARIANCE_THRESHOLD, allowanceNote,
  orderPlannedTotal, isOverAuthorized,
} from '../../../utils/productionConstants';
import {
  getConfirmedOrders, getOrderForPo, getConsumptionComparison, getStockByBom, getPpApprovalStatus, setPpApprovalStatus,
} from '../../../services/po/production/productionLookupService';
import {
  getCuttingPo, createCuttingPo, updateCuttingPo, changeCuttingPoStatus, getCuttingPoCoverage,
} from '../../../services/po/production/cuttingPoService';
import { getOrderAllocations } from '../../../services/orders/orderAllocationService';
import { downloadStoredFile } from '../../../services/core/fileService';
import { loadMarkerFile, syncMarkerFile } from './markerFile';
import { useBranch } from '../../../context/BranchContext';
import { formatCount } from '../../../utils/formatters';

const { Text } = Typography;
const LIST = '/purchase-orders/cutting-po/list';
const sum = (arr, f) => arr.reduce((s, i) => s + (i[f] || 0), 0);
// The CAD figures a stock read sends: the main fabric's (the first row's) and each line's own (U127)
const cadOpts = (cons) => ({ cadPerPc: cons[0]?.cadPerPc, fabricCads: fabricCadsOf(cons) });


const CuttingPoForm = () => {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const { message, modal, notification } = App.useApp();
  const [form] = Form.useForm();

  const { isMultiBranch, effectiveBranchId } = useBranch();
  const [orders, setOrders] = useState([]);
  const [order, setOrder] = useState(null);
  // The order's branch split; a cutting PO is raised against one row of it
  const [allocations, setAllocations] = useState([]);
  const [items, setItems] = useState([]);
  const [consumption, setConsumption] = useState([]);
  const [stock, setStock] = useState([]);
  // The stock panel spins while its latest read is out, rather than reading 'No stock data' (U184)
  const [stockLoading, setStockLoading] = useState(false);
  const [ppStatus, setPpStatus] = useState(null);
  const [coverage, setCoverage] = useState(null);
  const [allowanceWarn, setAllowanceWarn] = useState(null);
  const [hasShortage, setHasShortage] = useState(false);
  const [bulkRate, setBulkRate] = useState(null);
  const [booting, setBooting] = useState(isEdit);
  // The CAD marker in file storage (U150): the stored file, a newly picked one waiting for Save, or a removal
  const [marker, setMarker] = useState({ stored: null, staged: null, removed: false });
  // An edit shows the form only once the PO has loaded; its values go in after the form mounts
  const setLoadedValues = useFormValuesWhenReady(form, !booting);
  // The PO in hand — the one being edited, or the one a first save created — for its refer-back notice, and so
  // that a retry after a failed submit updates it instead of creating another (U143)
  const [saved, setSaved] = useState(null);
  // 'draft' | 'submit' | null — each header button spins only for its own action
  const { setBusy, busyProps } = useBusyAction();

  useEffect(() => { getConfirmedOrders().then(setOrders); }, []);

  // Each order pick and each stock fetch is numbered: an answer for an older one is dropped, so the PO is
  // never built from an order the select no longer shows (U155)
  const orderRequest = useRef(0);
  const stockRequest = useRef(0);

  // The server's figures as they come: Allocated is what other POs have reserved, so Available
  // and the shortage include them (U128). branchId: the branch the PO is made at, once known (U148).
  // opts.rows: the PO's size-colour rows, so each colour's fabric line is figured on that colour's pieces (B3);
  // the consumption totals take each row's pieces from the same answer, keeping any CAD figure typed in.
  const loadStock = useCallback((o, opts) => {
    const mine = ++stockRequest.current;
    setStockLoading(true);
    return getStockByBom(o, 'fabric', opts)
      .then((rows) => {
        if (mine !== stockRequest.current) return;
        setStock(rows);
        const pieces = new Map(rows.map((r) => [r.key, r.plannedQty]));
        setConsumption((cons) => cons.map((r) => (pieces.get(r.key) != null ? { ...r, plannedQty: pieces.get(r.key) } : r)));
      })
      .catch(() => { /* the interceptor has said why; the panel keeps its rows */ })
      .finally(() => { if (mine === stockRequest.current) setStockLoading(false); });
  }, []);

  // plannedQty: the PO's total when editing; a fresh order's own planned rows otherwise. rows: the size-colour
  // rows those are (the PO's, or the order's for a fresh pick). A colour's fabric line is figured on the pieces of
  // its colour, any other on the total, in both the consumption totals and the stock requirement (B3).
  // branchId: the edited PO's own, or the one a fresh pick starts with. storedCads: the edited PO's own CAD figure per
  // fabric line (U127), shown again on its rows. Resolves to null when a later pick took over.
  const hydrateFromOrder = useCallback(async (orderId, cadPerPc, plannedQty, branchId, poRows, storedCads) => {
    const mine = ++orderRequest.current;
    const [o, pp, alloc] = await Promise.all([
      getOrderForPo(orderId), getPpApprovalStatus(orderId),
      getOrderAllocations(orderId).catch(() => null),
    ]);
    if (mine !== orderRequest.current) return null;
    const rows = poRows || o.items || [];
    const total = plannedQty ?? sum(rows, 'plannedQty');
    const cons = withStoredCads(await getConsumptionComparison(o, cadPerPc, total, rows, storedCads), storedCads);
    if (mine !== orderRequest.current) return null;
    setOrder(o); setConsumption(cons); setPpStatus(pp);
    setAllocations(alloc?.rows || []);
    await loadStock(o, { ...cadOpts(cons), plannedQty: total, branchId, rows });
    return o;
  }, [loadStock]);

  // Edit: load existing PO
  useEffect(() => {
    if (!isEdit) return;
    getCuttingPo(id).then(async (po) => {
      if (!po) { message.error('Cutting PO not found'); return navigate(listPath(LIST)); }
      setSaved(po);
      const o = await hydrateFromOrder(po.orderId, po.cadConsumptionPerPc, po.totalPlannedQty, po.branchId, po.items || [],
        po.fabricCads);
      if (!o) return;
      setItems(po.items || []);
      getCuttingPoCoverage(po.orderId, id).then(setCoverage).catch(() => { /* the interceptor has said why */ });
      // The field and Save carry the PO's own allowance (its rows were planned with it), not the order's
      // default as it is today (U144)
      if (po.allowancePercent != null) setOrder((cur) => ({ ...cur, allowancePercent: po.allowancePercent }));
      if (po.allowancePercent != null && o.allowancePercent !== po.allowancePercent) {
        setAllowanceWarn({ stored: po.allowancePercent, live: o.allowancePercent });
      }
      setLoadedValues({
        orderId: po.orderId, plannedCutDate: po.plannedCutDate ? dayjs(po.plannedCutDate) : null,
        plannedDeliveryDate: po.plannedDeliveryDate ? dayjs(po.plannedDeliveryDate) : null,
        orderAllocationId: po.orderAllocationId, branchId: po.branchId,
        processingUnitType: po.processingUnitType, processingUnitId: po.processingUnitId, processingUnitName: po.processingUnitName,
        markerFileUrl: po.markerFileUrl, markerEfficiency: po.markerEfficiency, remarks: po.remarks,
      });
      loadMarkerFile(po.id).then((stored) => setMarker((m) => ({ ...m, stored })));
    }).catch((e) => {
      // The PO or its order could not be read, so there is nothing to edit: back to the list (U183)
      toastUnlessHandled(message, e, 'Could not load the Cutting PO');
      navigate(listPath(LIST));
    }).finally(() => setBooting(false));
  }, [id, isEdit]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleOrderSelect = async (orderId) => {
    // A fresh pick of the order clears the allocation; a single-branch company
    // has no picker, so its branch is the only one there is.
    const branchId = isMultiBranch ? undefined : effectiveBranchId;
    const o = await hydrateFromOrder(orderId, undefined, undefined, branchId);
    if (!o) return; // a later pick took over
    setItems((o.items || []).map((i) => ({ ...i, ratePerPiece: 0 })));
    setAllowanceWarn(null);
    form.setFieldsValue({ orderAllocationId: undefined, branchId, processingUnitId: undefined, processingUnitName: '' });
    const mine = orderRequest.current;
    getCuttingPoCoverage(orderId).then((c) => { if (mine === orderRequest.current) setCoverage(c); });
  };

  // The allocation fixes the branch the PO is made at, so the fabric stock is read again for it (U148)
  const handleAllocationSelect = (allocationId) => {
    const row = allocations.find((a) => a.id === allocationId);
    form.setFieldsValue({ branchId: row?.branchId, processingUnitId: undefined, processingUnitName: '' });
    if (order) loadStock(order, { ...cadOpts(consumption), plannedQty: sum(items, 'plannedQty'), branchId: row?.branchId, rows: items });
  };

  const thisPoQty = sum(items, 'plannedQty');
  // Like with like: planned quantities (with allowance) against the order's quantity planned at this PO's allowance (U146)
  const overAuth = isOverAuthorized(coverage, thisPoQty, orderPlannedTotal(order?.items, order?.allowancePercent));
  const redVariance = consumption.some((r) => Math.abs(computeVariancePercent(r.cadPerPc, r.bomPerPc)) > VARIANCE_THRESHOLD.YELLOW);

  const confirmWarnings = () => {
    const reasons = [];
    if (hasShortage) reasons.push('fabric shortage');
    if (overAuth) reasons.push('quantity over the order qty with allowance');
    if (redVariance) reasons.push('consumption variance > 5%');
    if (!reasons.length) return Promise.resolve(true);
    return new Promise((res) => modal.confirm({
      title: 'Submit despite warnings?',
      content: `This PO has: ${reasons.join(', ')}. Submit for approval anyway?`,
      okText: 'Submit anyway', cancelText: 'Review',
      onOk: () => res(true), onCancel: () => res(false),
    }));
  };

  const refreshStock = (rows) => {
    setConsumption(rows);
    if (order) loadStock(order, { ...cadOpts(rows), plannedQty: sum(items, 'plannedQty'), branchId: form.getFieldValue('branchId'), rows: items });
  };

  // Editing Planned Qty re-derives the BOM-based requirement (per-garment from BOM × the pieces each line is cut
  // for) in the consumption totals and the fabric stock panel: the server says each row's pieces (B3).
  const onItemsChange = (newItems) => {
    setItems(newItems);
    const total = sum(newItems, 'plannedQty');
    if (order) loadStock(order, { ...cadOpts(consumption), plannedQty: total, branchId: form.getFieldValue('branchId'), rows: newItems });
  };

  // Allowance % is editable on the PO (decision ②) — default comes from the
  // order's BOM items; changing it recomputes every row's planned qty, and with it
  // the consumption totals and the fabric requirement.
  const applyAllowance = (pct) => {
    const val = pct == null ? 0 : pct;
    setOrder((o) => ({ ...o, allowancePercent: val }));
    onItemsChange(items.map((i) => ({
      ...i, allowancePercent: val,
      plannedQty: computePlannedQty(i.orderQty, val),
    })));
  };

  const applyBulkRate = () => {
    if (bulkRate == null) return message.warning('Enter a rate to apply');
    setItems(items.map((i) => ({ ...i, ratePerPiece: bulkRate })));
  };

  const buildPayload = (values) => ({
    orderId: order.id, orderNo: order.orderNo, styleId: order.styleId, styleNo: order.styleNo,
    buyer: order.buyer, bomId: order.bomId, bomNo: order.bomNo,
    processingUnitType: values.processingUnitType, processingUnitId: values.processingUnitId, processingUnitName: values.processingUnitName,
    orderAllocationId: values.orderAllocationId ?? null, branchId: values.branchId ?? null,
    plannedCutDate: values.plannedCutDate?.format('YYYY-MM-DD'), plannedDeliveryDate: values.plannedDeliveryDate?.format('YYYY-MM-DD'),
    totalOrderQty: sum(items, 'orderQty'), allowancePercent: order.allowancePercent, totalPlannedQty: sum(items, 'plannedQty'),
    bomConsumptionPerPc: consumption[0]?.bomPerPc, cadConsumptionPerPc: consumption[0]?.cadPerPc,
    // Each fabric line's own CAD figure (U127); always a list, so a figure cleared on screen is cleared on the PO
    fabricCads: fabricCadsOf(consumption),
    markerFileUrl: values.markerFileUrl, markerEfficiency: values.markerEfficiency,
    items, remarks: values.remarks,
  });

  const save = async (submit) => {
    let values;
    try { values = await form.validateFields(); }
    catch { return message.warning('Please complete the required fields in General'); }
    // The PO is built from the order on screen; until the picked one has loaded, that is still the previous one
    if (String(order?.id) !== String(values.orderId)) return message.warning('The selected order is still loading — try again in a moment');
    if (!items.length || items.some((i) => !i.ratePerPiece || i.ratePerPiece <= 0)) {
      return message.warning('Enter a rate/price for every size-color row before saving');
    }
    if (submit && !(await confirmWarnings())) return;
    setBusy(submit ? 'submit' : 'draft');
    try {
      const payload = buildPayload(values);
      // Create or update from the PO in hand, sending the version it was read at (U142)
      const record = saved?.id
        ? await updateCuttingPo(saved.id, { ...payload, version: saved.version })
        : await createCuttingPo(payload);
      setSaved(record);
      // The marker file goes into storage against the saved PO; a failure leaves the PO saved and says so
      let markerWarned = false;
      if (marker.staged || marker.removed) {
        const synced = await syncMarkerFile({ poId: record.id, ...marker });
        if (synced.error) {
          markerWarned = true;
          message.warning(`${record.cuttingPoNo} saved, but the CAD marker file was not ${marker.staged ? 'uploaded' : 'removed'}: `
            + `${errorText(synced.error, 'the file service did not answer')}. Edit the PO to try again.`, 8);
        } else {
          setMarker({ stored: synced.stored, staged: null, removed: false });
        }
      }
      // Submitted by its own command, with the version the save answered
      if (submit) await changeCuttingPoStatus(record.id, PO_ACTION.SUBMIT, { version: record.version });
      // The marker warning already says the PO was saved; a submit is still news
      if (submit || !markerWarned) message.success(`${record.cuttingPoNo} ${submit ? 'submitted' : 'saved'}`);
      if (record.warnings?.length) {
        // The buyer has an approved-unit list and this unit is not on it: warn, never block
        notification.warning({ title: 'Buyer approval', description: record.warnings.join(' '), duration: 10 });
      }
      navigate(listPath(LIST));
    } catch (e) {
      toastUnlessHandled(message, e, 'Save failed');
    } finally { setBusy(null); }
  };

  const downloadMarker = () => downloadStoredFile(marker.stored)
    .catch((e) => toastUnlessHandled(message, e, 'Could not download the CAD marker'));

  if (booting) return <div style={{ textAlign: 'center', padding: 80 }}><Spin /></div>;
  const ppApproved = isPpApproved(ppStatus);
  // Saved once (an edit, or a create whose submit then failed): the PO stays on its order
  const persisted = isEdit || Boolean(saved?.id);

  const tabs = [
    { key: 'general', label: 'General', children: (
      <>
        <ReferBackNotice record={saved} />
        {ppStatus && (
          <PpSampleGate
            status={ppStatus}
            onMarkApproved={order ? async () => {
              const next = await setPpApprovalStatus(order.id, 'COMPLETED');
              setPpStatus(next);
              message.success('PP Sample marked approved for this order');
            } : undefined}
          />
        )}
        <FormSection title="Order & Style" columns={2}>
          <Form.Item name="orderId" label="Confirmed Order" rules={[{ required: true, message: 'Select an order' }]}>
            <FormSelect placeholder="Select a confirmed order" disabled={persisted} onChange={handleOrderSelect}
              options={orders.map((o) => ({ value: o.id, label: `${o.orderNo} · ${o.styleNo} · ${o.buyer}` }))} />
          </Form.Item>
          <Form.Item label="Planned Cut Date" name="plannedCutDate" rules={[{ required: true, message: 'Select cut date' }]}>
            <FormDatePicker />
          </Form.Item>
        </FormSection>
        {order && (
          <Space size="large" wrap style={{ margin: '8px 0 16px' }}>
            <Text type="secondary">Style: <Text strong>{order.styleNo}</Text></Text>
            <Text type="secondary">Buyer: <Text strong>{order.buyer}</Text></Text>
            <Text type="secondary">BOM: <Text strong>{order.bomNo}</Text></Text>
            <Text type="secondary">
              Allowance:{' '}
              <InputNumber size="small" name="allowancePercent" aria-label="Allowance %" min={0} max={50} value={order.allowancePercent}
                onChange={applyAllowance} style={{ width: 80 }} suffix="%" {...numericInputProps} />
            </Text>
          </Space>
        )}
        {allowanceWarn && (
          <Alert type="info" showIcon style={{ marginBottom: 16 }} title={allowanceNote(allowanceWarn)} />
        )}
        <FormSection title="Processing Unit">
          {/* Which branch's share of the order this PO cuts; the unit list below follows it */}
          {isMultiBranch && (
            <Col xs={24} md={12}>
              <Form.Item name="orderAllocationId" label="Branch Allocation" rules={[{ required: true, message: 'Select the branch allocation this PO is raised against' }]}>
                <FormSelect placeholder={order ? 'Select branch allocation' : 'Select an order first'} disabled={!order} onChange={handleAllocationSelect}
                  options={allocations.map((a) => ({ value: a.id, label: `${a.branchName}${a.unitName ? ` / ${a.unitName}` : ''} · ${formatCount(a.qty)} pcs` }))} />
              </Form.Item>
            </Col>
          )}
          <Form.Item name="branchId" hidden><Input /></Form.Item>
          {/* Always registered: an edit must send the allocation back, or the link would be lost */}
          {!isMultiBranch && <Form.Item name="orderAllocationId" hidden><Input /></Form.Item>}
          <Col span={24}><ProcessingUnitSelector poType={PO_TYPE.CUTTING} /></Col>
        </FormSection>
        <FormSection title="Other" columns={1}>
          <Form.Item name="remarks" label="Remarks"><Input.TextArea rows={2} maxLength={300} /></Form.Item>
        </FormSection>
      </>
    ) },
    { key: 'matrix', label: 'Size-Color Matrix', disabled: !order, children: (
      <>
        <Space style={{ marginBottom: 12 }} wrap>
          <Text type="secondary">Set same rate for all rows:</Text>
          <InputNumber name="bulkRate" aria-label="Rate per piece for all rows" min={0} precision={2} value={bulkRate} onChange={setBulkRate} placeholder="Rate / Pc" style={{ width: 140 }} {...numericInputProps} />
          <Button onClick={applyBulkRate}>Apply to all</Button>
        </Space>
        <SizeColorMatrix items={items} onChange={onItemsChange} editable allowanceEditable={false} plannedQtyEditable />
      </>
    ) },
    // Rendered before it is opened, so the marker fields are registered and an edit sends them back
    // (U130: saving without opening the tab wiped the marker efficiency and file).
    { key: 'consumption', label: 'Consumption & Marker', disabled: !order, forceRender: true, children: (
      <>
        <Card size="small" style={{ marginBottom: 16 }}>
          <MarkerUploadCard
            onPick={(file) => setMarker((m) => ({ ...m, staged: file, removed: false }))}
            onClear={() => setMarker((m) => ({ ...m, staged: null, removed: true }))}
            onDownload={marker.stored && !marker.staged && !marker.removed ? downloadMarker : undefined}
          />
        </Card>
        <ConsumptionComparisonPanel rows={consumption} mode="editable" onChange={refreshStock} />
      </>
    ) },
    { key: 'stock', label: 'Fabric Stock', disabled: !order, children: (
      <MaterialStockPanel rows={stock} materialType="fabric" loading={stockLoading} onShortageChange={setHasShortage} />
    ) },
  ];

  return (
    <div className="animate-fade-in-up">
      <PageHeader title={isEdit ? 'Edit Cutting PO' : 'New Cutting PO'} backPath={LIST}>
        <ActionButton action="save" variant="draft" text="Save Draft" {...busyProps('draft', !order)} onClick={() => save(false)} />
        <ActionButton action="send" text="Save & Submit" {...busyProps('submit', !order || !ppApproved)}
          tooltip={!ppApproved ? 'PP Sample not yet approved for this order' : undefined} onClick={() => save(true)} />
      </PageHeader>
      <Card><Form form={form} layout="vertical"><Tabs items={tabs} /></Form></Card>
    </div>
  );
};

export default CuttingPoForm;
