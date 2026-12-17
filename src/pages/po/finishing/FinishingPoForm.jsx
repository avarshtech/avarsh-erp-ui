import { useState, useEffect, useMemo } from 'react';
import { App, Card, Form, Tabs, Space, Tag, Typography, Input, Descriptions, Spin } from 'antd';
import dayjs from 'dayjs';
import { useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import { ActionButton } from '../../../components/buttons';
import { FormDatePicker, FormInputNumber, FormSelect, FormSection } from '../../../components/form';
import useBusyAction from '../../../hooks/useBusyAction';
import { toastUnlessHandled } from '../../../utils/apiError';
import { listPath } from '../../../utils/listMemory';
import SizeColorMatrix from '../SizeColorMatrix';
import MaterialStockPanel from '../components/MaterialStockPanel';
import ReferBackNotice from '../components/ReferBackNotice';
import { FINISHING_PROCESS, getProcessLabel, PO_ACTION, isPpApproved } from '../../../utils/productionConstants';
import {
  getFinishingPo, updateFinishingPo, changeFinishingPoStatus,
} from '../../../services/po/production/finishingPoService';
import {
  getStockByBom, getPpApprovalStatus, getProcessingUnits,
} from '../../../services/po/production/productionLookupService';

const { Text } = Typography;
const LIST = '/purchase-orders/finishing-po/list';

const FinishingPoForm = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const [form] = Form.useForm();

  const [po, setPo] = useState(null);
  const [items, setItems] = useState([]);
  const [stock, setStock] = useState([]);
  const [ppStatus, setPpStatus] = useState(null);
  const [units, setUnits] = useState([]);
  const [hasShortage, setHasShortage] = useState(false);
  const [booting, setBooting] = useState(true);
  // The form renders only once the PO has loaded, so its values go in as initialValues: setting them on the
  // instance while the spinner shows warns that it is not connected to any Form
  const [initialValues, setInitialValues] = useState(null);
  // 'draft' | 'submit' | null — each header button spins only for its own action
  const { setBusy, busyProps } = useBusyAction();

  useEffect(() => {
    // A late answer for another PO (the route moved on) is dropped (U155)
    let alive = true;
    getFinishingPo(id).then(async (record) => {
      if (!alive) return undefined;
      if (!record) { message.error('Finishing PO not found'); return navigate(listPath(LIST)); }
      setPo(record);
      // The PO's own values go in before the lookups below: one of them failing must not leave the form
      // empty, or the next Save would clear the rate, dates and remarks (U183)
      setInitialValues({
        plannedStartDate: record.plannedStartDate ? dayjs(record.plannedStartDate) : null,
        plannedEndDate: record.plannedEndDate ? dayjs(record.plannedEndDate) : null,
        processingUnitId: record.processingUnitId,
        vendorRate: record.vendorRate, vendorDeliveryDate: record.vendorDeliveryDate ? dayjs(record.vendorDeliveryDate) : null,
        remarks: record.remarks,
      });
      // Only the units of the branch this PO is made at (it follows its work order)
      getProcessingUnits('UNIT', record.branchId).then((list) => { if (alive) setUnits(list); }).catch(() => {});
      setItems(record.items || []);
      // Each lookup on its own: the interceptor says why one failed, and the form stays usable without it
      const pp = await getPpApprovalStatus(record.orderId).catch(() => null);
      if (!alive) return undefined;
      setPpStatus(pp);
      if ((record.processes || []).some((p) => p.processName === FINISHING_PROCESS.PACKING)) {
        const rows = await getStockByBom(record, 'packing', { plannedQty: record.totalPlannedQty, branchId: record.branchId }).catch(() => null);
        if (!alive) return undefined;
        if (rows) setStock(rows);
      }
      return undefined;
    }).catch((e) => {
      // The PO itself could not be read, so there is nothing to edit: back to the list (U183)
      if (!alive) return;
      toastUnlessHandled(message, e, 'Could not load the Finishing PO');
      navigate(listPath(LIST));
    }).finally(() => { if (alive) setBooting(false); });
    return () => { alive = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The PO's one Rate/Pc on every matrix row (its items carry no rate of their own), so the row
  // costs and the total are the PO's value (U131). The server keeps no per-row rate.
  const vendorRate = Form.useWatch('vendorRate', form);
  const matrixItems = useMemo(() => items.map((i) => ({ ...i, ratePerPiece: Number(vendorRate) || 0 })), [items, vendorRate]);

  // Editing Planned Qty re-derives the BOM-based packing requirement.
  const onItemsChange = (newItems) => {
    setItems(newItems);
    const total = newItems.reduce((s, i) => s + (i.plannedQty || 0), 0);
    if (po && (po.processes || []).some((p) => p.processName === FINISHING_PROCESS.PACKING)) {
      getStockByBom(po, 'packing', { plannedQty: total, branchId: po.branchId })
        .then(setStock)
        .catch(() => { /* the interceptor has said why; the panel keeps its rows */ });
    }
  };

  const save = async (submit) => {
    const v = await form.validateFields();
    if (submit && !(v.vendorRate > 0)) {
      return message.warning(`Enter the Rate / Pc${po.isOutsourced ? ' on the Vendor tab' : ''} before submitting`);
    }
    if (submit && hasShortage && !(await new Promise((res) => modal.confirm({
      title: 'Submit despite packing-material shortage?',
      content: 'One or more packing materials are short for this PO. Submit for approval anyway?',
      okText: 'Submit anyway', cancelText: 'Review', onOk: () => res(true), onCancel: () => res(false),
    })))) return;
    setBusy(submit ? 'submit' : 'draft');
    try {
      const payload = {
        ...po,
        plannedStartDate: v.plannedStartDate?.format('YYYY-MM-DD'), plannedEndDate: v.plannedEndDate?.format('YYYY-MM-DD'),
        processingUnitId: po.isOutsourced ? po.processingUnitId : v.processingUnitId,
        processingUnitName: po.isOutsourced ? po.vendorName : (units.find((u) => u.id === v.processingUnitId)?.name || po.processingUnitName),
        vendorRate: v.vendorRate, vendorDeliveryDate: v.vendorDeliveryDate?.format('YYYY-MM-DD'), remarks: v.remarks,
        items, totalPlannedQty: items.reduce((s, i) => s + (i.plannedQty || 0), 0),
      };
      const saved = await updateFinishingPo(id, payload);
      // A retry after a failed submit sends the version this save answered (U142)
      setPo((p) => ({ ...p, version: saved.version }));
      // Submitted by its own command, with the version the save answered
      if (submit) await changeFinishingPoStatus(saved.id, PO_ACTION.SUBMIT, { version: saved.version });
      message.success(`${saved.finishingPoNo} ${submit ? 'submitted' : 'saved'}`);
      navigate(listPath(LIST));
    } catch (e) {
      toastUnlessHandled(message, e, 'Save failed');
    } finally { setBusy(null); }
  };

  if (booting || !po) return <div style={{ textAlign: 'center', padding: 80 }}><Spin /></div>;
  const hasPacking = (po.processes || []).some((p) => p.processName === FINISHING_PROCESS.PACKING);
  const ppApproved = isPpApproved(ppStatus);

  const tabs = [
    { key: 'general', label: 'General', children: (
      <>
        <ReferBackNotice record={po} />
        <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }} style={{ marginBottom: 16 }}>
          <Descriptions.Item label="Order">{po.orderNo}</Descriptions.Item>
          <Descriptions.Item label="Style">{po.styleNo}</Descriptions.Item>
          <Descriptions.Item label="Work Order">{po.workOrderNo}</Descriptions.Item>
          <Descriptions.Item label="Processing">{po.isOutsourced ? po.vendorName : 'In-house'}</Descriptions.Item>
          <Descriptions.Item label="Processes" span={2}>
            <Space wrap>{(po.processes || []).map((p) => <Tag key={p.processName} color="blue">{getProcessLabel(p.processName)}</Tag>)}</Space>
          </Descriptions.Item>
        </Descriptions>
        {!po.isOutsourced && (
          <FormSection title="Processing Unit" columns={2}>
            <Form.Item name="processingUnitId" label="In-house Unit">
              <FormSelect placeholder="Select finishing unit" options={units.map((u) => ({ value: u.id, label: u.name }))} />
            </Form.Item>
            {/* In-house work is paid per piece as well; a vendor's rate sits on the Vendor tab */}
            <Form.Item name="vendorRate" label="Rate / Pc" required>
              <FormInputNumber variant="currency" currency="INR" />
            </Form.Item>
          </FormSection>
        )}
        <FormSection title="Schedule" columns={2}>
          <Form.Item name="plannedStartDate" label="Planned Start" rules={[{ required: true, message: 'Required' }]}><FormDatePicker /></Form.Item>
          <Form.Item name="plannedEndDate" label="Planned End" rules={[{ required: true, message: 'Required' }]}>
            <FormDatePicker disabledDate={(d) => { const s = form.getFieldValue('plannedStartDate'); return d && s && d.isBefore(s, 'day'); }} />
          </Form.Item>
        </FormSection>
        <FormSection title="Other" columns={1}>
          <Form.Item name="remarks" label="Remarks"><Input.TextArea rows={2} maxLength={300} /></Form.Item>
        </FormSection>
      </>
    ) },
    { key: 'matrix', label: 'Size-Color Matrix', children: (
      <SizeColorMatrix items={matrixItems} onChange={onItemsChange} editable={false} allowanceEditable={false} plannedQtyEditable />
    ) },
    ...(hasPacking ? [{ key: 'packing', label: 'Packing Stock', children: (
      <MaterialStockPanel rows={stock} materialType="packing" onShortageChange={setHasShortage} />
    ) }] : []),
    // forceRender: an unopened tab is not mounted, and an unmounted field is left out of
    // validateFields — saving would then send no rate and wipe the one the wizard captured
    ...(po.isOutsourced ? [{ key: 'vendor', label: 'Vendor', forceRender: true, children: (
      <FormSection title={`Vendor — ${po.vendorName}`} columns={2}>
        <Form.Item name="vendorRate" label="Rate / Pc" required><FormInputNumber variant="currency" currency="INR" /></Form.Item>
        <Form.Item name="vendorDeliveryDate" label="Vendor Delivery Date"><FormDatePicker /></Form.Item>
      </FormSection>
    ) }] : []),
  ];

  return (
    <div className="animate-fade-in-up">
      <PageHeader title={`Edit ${po.finishingPoNo}`} backPath={LIST}>
        <ActionButton action="save" variant="draft" text="Save Draft" {...busyProps('draft')} onClick={() => save(false)} />
        <ActionButton action="send" text="Save & Submit" {...busyProps('submit', !ppApproved)}
          tooltip={!ppApproved ? 'PP Sample not yet approved for this order' : undefined} onClick={() => save(true)} />
      </PageHeader>
      <Card><Form form={form} layout="vertical" initialValues={initialValues}><Tabs items={tabs} /></Form></Card>
    </div>
  );
};

export default FinishingPoForm;
