import { useState, useEffect, useCallback, useRef } from 'react';
import { App, Card, Form, Tabs, Col, Input, InputNumber, Button, Tag, Space, Typography, Spin, Alert } from 'antd';
import dayjs from 'dayjs';
import { useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import { ActionButton } from '../../../components/buttons';
import { FormSelect, FormDatePicker, FormInputNumber, FormSection } from '../../../components/form';
import { numericInputProps } from '../../../utils/inputHelpers';
import useBusyAction from '../../../hooks/useBusyAction';
import useFormValuesWhenReady from '../../../hooks/useFormValuesWhenReady';
import { toastUnlessHandled } from '../../../utils/apiError';
import { listPath } from '../../../utils/listMemory';
import SizeColorMatrix from '../SizeColorMatrix';
import ProcessingUnitSelector from '../components/ProcessingUnitSelector';
import MaterialStockPanel from '../components/MaterialStockPanel';
import PpSampleGate from '../components/PpSampleGate';
import ReferBackNotice from '../components/ReferBackNotice';
import OrderCoveragePanel from '../components/OrderCoveragePanel';
import {
  PROCESSING_UNIT_TYPE, PO_TYPE, PO_ACTION, computeVariancePercent, isPpApproved, allowanceNote,
  orderPlannedTotal, isOverAuthorized,
} from '../../../utils/productionConstants';
import {
  getConfirmedOrders, getOrderForPo, getStockByBom,
  getPpApprovalStatus, setPpApprovalStatus, getSewingLines,
} from '../../../services/po/production/productionLookupService';
import { getApprovedCuttingPos } from '../../../services/po/production/cuttingPoService';
import { CAD_WASTAGE_BASIS_OPTIONS } from '../../../utils/workOrderDocConstants';
import {
  getWorkOrder, createWorkOrder, updateWorkOrder, changeWorkOrderStatus, getWorkOrderCoverage,
  getWorkOrderJobWorkGaps,
} from '../../../services/po/production/workOrderService';

const { Text } = Typography;
const LIST = '/purchase-orders/work-order/list';
const sum = (arr, f) => arr.reduce((s, i) => s + (i[f] || 0), 0);
const JOB_WORK_PO = { CUT_PANEL: 'Cut Panel PO', GARMENT: 'Garment Process PO' };
const JOB_WORK_GAP_TIP = 'Raise the Cut Panel / Garment Process POs for this order first';


const WorkOrderForm = () => {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const [form] = Form.useForm();
  const unitType = Form.useWatch('processingUnitType', form);
  const cadBasis = Form.useWatch('cadWastageBasis', form);

  const [orders, setOrders] = useState([]);
  const [order, setOrder] = useState(null);
  const [cuttingPos, setCuttingPos] = useState([]);
  const [cuttingPo, setCuttingPo] = useState(null);
  const [items, setItems] = useState([]);
  const [stock, setStock] = useState([]);
  // The stock panel spins while its latest read is out, rather than reading 'No stock data' (U184)
  const [stockLoading, setStockLoading] = useState(false);
  const [ppStatus, setPpStatus] = useState(null);
  const [lines, setLines] = useState([]);
  const [coverage, setCoverage] = useState(null);
  // Cut Panel / Garment processes of the order with no PO raised yet: the Work Order waits for them
  const [jobWorkGaps, setJobWorkGaps] = useState([]);
  const [allowanceWarn, setAllowanceWarn] = useState(null);
  const [hasShortage, setHasShortage] = useState(false);
  const [bulkRate, setBulkRate] = useState(null);
  const [booting, setBooting] = useState(isEdit);
  // An edit shows the form only once the PO has loaded; its values go in after the form mounts
  const setLoadedValues = useFormValuesWhenReady(form, !booting);
  // The work order in hand — the one being edited, or the one a first save created — for its refer-back notice,
  // and so that a retry after a failed submit updates it instead of creating another (U143)
  const [saved, setSaved] = useState(null);
  // 'draft' | 'submit' | null — each header button spins only for its own action
  const { setBusy, busyProps } = useBusyAction();

  useEffect(() => { getConfirmedOrders().then(setOrders); }, []);

  // The Sewing Line choices are the chosen in-house unit's sewing lines from the production-line master;
  // a vendor's lines are not in the master (U151)
  const unitId = Form.useWatch('processingUnitId', form);
  const vendorUnit = unitType === PROCESSING_UNIT_TYPE.VENDOR;
  useEffect(() => {
    let alive = true;
    getSewingLines(vendorUnit ? null : unitId)
      .then((list) => { if (alive) setLines(list); })
      .catch(() => { if (alive) setLines([]); });
    return () => { alive = false; };
  }, [vendorUnit, unitId]);

  // Each order pick and each stock fetch is numbered: an answer for an older one is dropped, so the work order is
  // never built from an order (or its cutting POs) the select no longer shows (U155)
  const orderRequest = useRef(0);
  const stockRequest = useRef(0);

  // The server's reservation-aware figures, unchanged (U128); branchId: where the work order is made, once known (U148)
  const loadStock = useCallback((o, opts) => {
    const mine = ++stockRequest.current;
    setStockLoading(true);
    return getStockByBom(o, 'trim', opts)
      .then((rows) => { if (mine === stockRequest.current) setStock(rows); })
      .catch(() => { /* the interceptor has said why; the panel keeps its rows */ })
      .finally(() => { if (mine === stockRequest.current) setStockLoading(false); });
  }, []);

  // branchId: the edited Work Order's own; a new one's is its cutting PO's, not known yet.
  // Resolves to null when a later pick took over.
  const hydrateOrder = useCallback(async (orderId, branchId) => {
    const mine = ++orderRequest.current;
    const [o, pp, cps] = await Promise.all([getOrderForPo(orderId), getPpApprovalStatus(orderId), getApprovedCuttingPos(orderId)]);
    if (mine !== orderRequest.current) return null;
    setOrder(o); setPpStatus(pp); setCuttingPos(cps);
    await loadStock(o, { branchId });
    return o;
  }, [loadStock]);

  // Consumption is settled on the cutting PO; a work order inherits it and does not
  // review it again, so there is no consumption screen here.
  const applyCuttingPo = useCallback((cp, o) => {
    setCuttingPo(cp);
    setItems((cp.items || o.items || []).map((i) => ({ ...i, ratePerPiece: 0 })));
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    getWorkOrder(id).then(async (wo) => {
      if (!wo) { message.error('Work Order not found'); return navigate(listPath(LIST)); }
      setSaved(wo);
      const o = await hydrateOrder(wo.orderId, wo.branchId);
      if (!o) return;
      // The interceptor says why either read failed; the form stays usable without them
      getWorkOrderCoverage(wo.orderId, id).then(setCoverage).catch(() => {});
      getWorkOrderJobWorkGaps(wo.orderId).then(setJobWorkGaps).catch(() => {});
      if (o && wo.allowancePercent != null && o.allowancePercent !== wo.allowancePercent) {
        setAllowanceWarn({ stored: wo.allowancePercent, live: o.allowancePercent });
      }
      const cp = (await getApprovedCuttingPos(wo.orderId)).find((c) => c.id === wo.cuttingPoId) || {
        id: wo.cuttingPoId, cuttingPoNo: wo.cuttingPoNo, branchId: wo.branchId, items: wo.items,
        bomConsumptionPerPc: wo.bomConsumptionPerPc, cadConsumptionPerPc: wo.cadConsumptionPerPc,
      };
      setCuttingPo(cp);
      setItems(wo.items || []);
      setLoadedValues({
        orderId: wo.orderId, cuttingPoId: wo.cuttingPoId, branchId: wo.branchId,
        plannedStartDate: wo.plannedStartDate ? dayjs(wo.plannedStartDate) : null,
        plannedEndDate: wo.plannedEndDate ? dayjs(wo.plannedEndDate) : null,
        plannedDeliveryDate: wo.plannedDeliveryDate ? dayjs(wo.plannedDeliveryDate) : null,
        processingUnitType: wo.processingUnitType, processingUnitId: wo.processingUnitId, processingUnitName: wo.processingUnitName,
        sewingLineId: wo.sewingLineId, samMinutes: wo.samMinutes, targetDailyOutput: wo.targetDailyOutput, remarks: wo.remarks,
        cadWastageBasis: wo.cadWastageBasis, cadWastagePct: wo.cadWastagePct,
      });
    }).catch((e) => {
      // The work order, its order or its cutting POs could not be read: nothing to edit, so back to the list (U183)
      toastUnlessHandled(message, e, 'Could not load the Work Order');
      navigate(listPath(LIST));
    }).finally(() => setBooting(false));
  }, [id, isEdit]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleOrderSelect = async (orderId) => {
    form.setFieldValue('cuttingPoId', undefined); setCuttingPo(null); setItems([]);
    setAllowanceWarn(null);
    setJobWorkGaps([]);
    const o = await hydrateOrder(orderId, null);
    if (!o) return; // a later pick took over
    // the order's delivery date (its earliest line dispatch date) is the default; still editable
    form.setFieldValue('plannedDeliveryDate', o?.deliveryDate ? dayjs(o.deliveryDate) : null);
    const mine = orderRequest.current;
    getWorkOrderCoverage(orderId).then((c) => { if (mine === orderRequest.current) setCoverage(c); });
    getWorkOrderJobWorkGaps(orderId).then((g) => { if (mine === orderRequest.current) setJobWorkGaps(g); });
  };

  const handleCuttingPoSelect = async (cpId) => {
    const cp = cuttingPos.find((c) => c.id === cpId);
    if (cp && order) applyCuttingPo(cp, order);
    // Made where the cutting was: the unit picker narrows to that branch's units, and the trim
    // stock is read again for that branch and the cutting PO's quantities (U148)
    form.setFieldsValue({ branchId: cp?.branchId, processingUnitId: undefined, processingUnitName: '', sewingLineId: undefined });
    if (cp && order) loadStock(order, { plannedQty: sum(cp.items || order.items || [], 'plannedQty'), branchId: cp.branchId });
  };

  const applyBulkRate = () => {
    if (bulkRate == null) return message.warning('Enter a rate to apply');
    setItems(items.map((i) => ({ ...i, ratePerPiece: bulkRate })));
  };

  // Editing Planned Qty re-derives the BOM-based requirement in the trim stock panel
  // (requirement per garment = BOM consumption).
  const onItemsChange = (newItems) => {
    setItems(newItems);
    const total = sum(newItems, 'plannedQty');
    if (order) loadStock(order, { plannedQty: total, branchId: form.getFieldValue('branchId') });
  };

  const thisPoQty = sum(items, 'plannedQty');
  // The work order's quantities are its cutting PO's, planned with that PO's allowance, not the order's
  // default as it is today (U144)
  const allowancePercent = saved?.allowancePercent ?? cuttingPo?.allowancePercent ?? order?.allowancePercent;
  // Like with like: planned quantities (with allowance) against the order's quantity planned at that allowance (U146)
  const plannedTotal = orderPlannedTotal(order?.items, allowancePercent);
  const overAuth = isOverAuthorized(coverage, thisPoQty, plannedTotal);

  const confirmWarnings = () => {
    const reasons = [];
    if (hasShortage) reasons.push('trim/accessory shortage');
    if (overAuth) reasons.push('quantity over the order qty with allowance');
    if (!reasons.length) return Promise.resolve(true);
    return new Promise((res) => modal.confirm({
      title: 'Submit despite warnings?',
      content: `This Work Order has: ${reasons.join(', ')}. Submit for approval anyway?`,
      okText: 'Submit anyway', cancelText: 'Review',
      onOk: () => res(true), onCancel: () => res(false),
    }));
  };

  const buildPayload = (values) => ({
    orderId: order.id, orderNo: order.orderNo, styleId: order.styleId, styleNo: order.styleNo,
    buyer: order.buyer, bomId: order.bomId, bomNo: order.bomNo,
    cuttingPoId: cuttingPo?.id, cuttingPoNo: cuttingPo?.cuttingPoNo, branchId: cuttingPo?.branchId ?? values.branchId ?? null,
    processingUnitType: values.processingUnitType, processingUnitId: values.processingUnitId, processingUnitName: values.processingUnitName,
    sewingLineId: values.sewingLineId, samMinutes: values.samMinutes, targetDailyOutput: values.targetDailyOutput,
    plannedStartDate: values.plannedStartDate?.format('YYYY-MM-DD'), plannedEndDate: values.plannedEndDate?.format('YYYY-MM-DD'),
    plannedDeliveryDate: values.plannedDeliveryDate?.format('YYYY-MM-DD'),
    totalOrderQty: sum(items, 'orderQty'), allowancePercent, totalPlannedQty: sum(items, 'plannedQty'),
    // Carried over from the cutting PO for the record; the work order does not revisit them.
    bomConsumptionPerPc: cuttingPo?.bomConsumptionPerPc, cadConsumptionPerPc: cuttingPo?.cadConsumptionPerPc,
    consumptionVariance: +computeVariancePercent(cuttingPo?.cadConsumptionPerPc, cuttingPo?.bomConsumptionPerPc).toFixed(2),
    garmentProcesses: order.garmentProcesses || [],
    consumptionOverrideNote: null, items, remarks: values.remarks,
    // Whether the CAD marker consumption already includes wastage (Work Order Print VAL-12)
    cadWastageBasis: values.cadWastageBasis ?? null,
    cadWastagePct: values.cadWastageBasis === 'INCLUDED' ? values.cadWastagePct : null,
  });

  const save = async (submit) => {
    let values;
    try { values = await form.validateFields(); }
    catch { return message.warning('Please complete the required fields in General'); }
    // The work order is built from the order on screen; until the picked one has loaded, that is still the previous one
    if (String(order?.id) !== String(values.orderId)) return message.warning('The selected order is still loading — try again in a moment');
    if (!cuttingPo) return message.warning('Select an approved Cutting PO');
    if (!items.length || items.some((i) => !i.ratePerPiece || i.ratePerPiece <= 0)) {
      return message.warning('Enter a rate/price for every size-color row before saving');
    }
    if (submit && !(await confirmWarnings())) return;
    setBusy(submit ? 'submit' : 'draft');
    try {
      const payload = buildPayload(values);
      // Create or update from the work order in hand, sending the version it was read at (U142)
      const record = saved?.id
        ? await updateWorkOrder(saved.id, { ...payload, version: saved.version })
        : await createWorkOrder(payload);
      setSaved(record);
      // Submitted by its own command, with the version the save answered
      if (submit) await changeWorkOrderStatus(record.id, PO_ACTION.SUBMIT, { version: record.version });
      message.success(`${record.workOrderNo} ${submit ? 'submitted' : 'saved'}`);
      navigate(listPath(LIST));
    } catch (e) {
      toastUnlessHandled(message, e, 'Save failed');
    } finally { setBusy(null); }
  };

  if (booting) return <div style={{ textAlign: 'center', padding: 80 }}><Spin /></div>;
  const ppApproved = isPpApproved(ppStatus);
  const blockedByJobWork = jobWorkGaps.length > 0;
  // Saved once (an edit, or a create whose submit then failed): the work order stays on its order and cutting PO
  const persisted = isEdit || Boolean(saved?.id);
  const isVendor = unitType === PROCESSING_UNIT_TYPE.VENDOR;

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
        <FormSection title="Order & Cutting PO" columns={2}>
          <Form.Item name="orderId" label="Confirmed Order" rules={[{ required: true, message: 'Select an order' }]}>
            <FormSelect placeholder="Select order" disabled={persisted} onChange={handleOrderSelect}
              options={orders.map((o) => ({ value: o.id, label: `${o.orderNo} · ${o.styleNo} · ${o.buyer}` }))} />
          </Form.Item>
          <Form.Item name="cuttingPoId" label="Approved Cutting PO" rules={[{ required: true, message: 'Select a Cutting PO' }]}>
            <FormSelect placeholder="Select approved cutting PO" disabled={persisted || !order} onChange={handleCuttingPoSelect}
              options={cuttingPos.map((c) => ({ value: c.id, label: c.cuttingPoNo }))} />
          </Form.Item>
          {/* The cutting PO's branch; the unit picker narrows to it. Never chosen here. */}
          <Form.Item name="branchId" hidden><Input /></Form.Item>
        </FormSection>
        {order?.garmentProcesses?.length > 0 && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            title="This garment requires additional process(es)"
            description={
              <Space wrap style={{ marginTop: 4 }}>
                {order.garmentProcesses.map((p) => <Tag key={p} color="purple">{p}</Tag>)}
                <Text type="secondary">— plan sewing output & hand-off accordingly.</Text>
              </Space>
            }
          />
        )}
        {jobWorkGaps.length > 0 && (
          <Alert type="error" showIcon style={{ marginBottom: 16 }}
            title="Raise the job-work POs for this order before its Work Order"
            description={(
              <Space wrap style={{ marginTop: 4 }}>
                {jobWorkGaps.map((g) => (
                  <Tag key={`${g.kind}-${g.requirementId}-${g.processName}`} color={g.kind === 'GARMENT' ? 'purple' : 'geekblue'}>
                    {JOB_WORK_PO[g.kind]} · {g.processName} ({g.requirementNo})
                  </Tag>
                ))}
              </Space>
            )} />
        )}
        {allowanceWarn && (
          <Alert type="info" showIcon style={{ marginBottom: 16 }} title={allowanceNote(allowanceWarn)} />
        )}
        {coverage && (
          <OrderCoveragePanel orderQty={coverage.orderQty} plannedQty={plannedTotal ?? undefined}
            authorizedQty={coverage.authorizedQty} thisPoQty={thisPoQty} poNumbers={coverage.poNumbers} />
        )}
        <FormSection title="Schedule" columns={3}>
          <Form.Item name="plannedStartDate" label="Planned Start" rules={[{ required: true, message: 'Required' }]}><FormDatePicker /></Form.Item>
          <Form.Item name="plannedEndDate" label="Planned End" rules={[{ required: true, message: 'Required' }]}>
            <FormDatePicker disabledDate={(d) => { const s = form.getFieldValue('plannedStartDate'); return d && s && d.isBefore(s, 'day'); }} />
          </Form.Item>
        </FormSection>
        <FormSection title="Processing Unit">
          <Col span={24}><ProcessingUnitSelector poType={PO_TYPE.WORK_ORDER} /></Col>
        </FormSection>
        <FormSection title={`Sewing Details${isVendor ? ' (optional for vendor)' : ''}`} columns={3}>
          <Form.Item name="sewingLineId" label="Sewing Line"><FormSelect placeholder="Select line" options={lines} allowClear /></Form.Item>
          <Form.Item name="samMinutes" label="SAM (mins)"><FormInputNumber /></Form.Item>
          <Form.Item name="targetDailyOutput" label="Target / Day"><FormInputNumber variant="quantity" uom="pcs" /></Form.Item>
        </FormSection>
        <FormSection title="CAD Marker Wastage" columns={2}>
          <Form.Item name="cadWastageBasis" label="CAD consumption wastage">
            <FormSelect allowClear placeholder="Not recorded" options={CAD_WASTAGE_BASIS_OPTIONS} />
          </Form.Item>
          {cadBasis === 'INCLUDED' && (
            <Form.Item name="cadWastagePct" label="Wastage included (%)" rules={[{ required: true, message: 'Required' }]}>
              <FormInputNumber variant="percentage" min={0.01} max={100} />
            </Form.Item>
          )}
        </FormSection>
        <FormSection title="Other" columns={1}>
          <Form.Item name="remarks" label="Remarks"><Input.TextArea rows={1} maxLength={300} /></Form.Item>
        </FormSection>
      </>
    ) },
    { key: 'matrix', label: 'Size-Color Matrix', disabled: !cuttingPo, children: (
      <>
        <Space style={{ marginBottom: 12 }} wrap>
          <Text type="secondary">Set same rate for all rows:</Text>
          <InputNumber name="bulkRate" aria-label="Rate per piece for all rows" min={0} precision={2} value={bulkRate} onChange={setBulkRate} placeholder="Rate / Pc" style={{ width: 140 }} {...numericInputProps} />
          <Button onClick={applyBulkRate}>Apply to all</Button>
        </Space>
        <SizeColorMatrix items={items} onChange={onItemsChange} editable allowanceEditable={false} plannedQtyEditable />
      </>
    ) },
    { key: 'stock', label: 'Trim Stock', disabled: !order, children: (
      <MaterialStockPanel rows={stock} materialType="trim" loading={stockLoading} onShortageChange={setHasShortage} />
    ) },
  ];

  return (
    <div className="animate-fade-in-up">
      <PageHeader title={isEdit ? 'Edit Work Order' : 'New Work Order'} backPath={LIST}>
        {/* A new Work Order waits for its job-work POs; a saved draft can still be saved, not submitted */}
        <ActionButton action="save" variant="draft" text="Save Draft" {...busyProps('draft', !cuttingPo || (!persisted && blockedByJobWork))}
          tooltip={!persisted && blockedByJobWork ? JOB_WORK_GAP_TIP : undefined} onClick={() => save(false)} />
        <ActionButton action="send" text="Save & Submit" {...busyProps('submit', !cuttingPo || !ppApproved || blockedByJobWork)}
          tooltip={blockedByJobWork ? JOB_WORK_GAP_TIP : (!ppApproved ? 'PP Sample not yet approved for this order' : undefined)}
          onClick={() => save(true)} />
      </PageHeader>
      <Card>
        {/* A line belongs to one unit: picking another unit (or a vendor) clears it */}
        <Form form={form} layout="vertical" onValuesChange={(changed) => {
          if ('processingUnitId' in changed || 'processingUnitType' in changed) form.setFieldValue('sewingLineId', undefined);
        }}>
          <Tabs items={tabs} />
        </Form>
      </Card>
    </div>
  );
};

export default WorkOrderForm;
