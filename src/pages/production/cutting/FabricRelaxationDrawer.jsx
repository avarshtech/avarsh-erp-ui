import { useCallback, useEffect, useMemo, useState } from 'react';
import { App, Drawer, Form, Button, Space, DatePicker, InputNumber, Alert, Tag } from 'antd';
import dayjs from 'dayjs';
import { FormSelect } from '../../../components/form';
import useCuttingMasters from '../../../hooks/useCuttingMasters';
import useServerPicker from '../../../hooks/useServerPicker';
import {
  saveRelaxation, listReceipts, listRelaxations, PICKER_SIZE,
} from '../../../services/production/cuttingService';
import { toastUnlessHandled } from '../../../utils/apiError';

/**
 * What a save did to the Cut PO's release: a completed cycle with its post-relaxation shrinkage and
 * its minimum hours passed releases it for marker planning on the spot (the server reports it).
 */
const savedMessage = (saved, isNew) => {
  const po = saved.cuttingPoNo || 'the Cut PO';
  if (saved.status === 'REPORT_GENERATED') {
    return { released: true, text: `${saved.relaxationNo} completed — ${po} is released for marker planning` };
  }
  if (saved.status !== 'COMPLETED') return { released: true, text: isNew ? 'Relaxation started' : `${saved.relaxationNo} saved` };
  if (saved.shrinkagePostPct == null) {
    return { released: false, text: `${saved.relaxationNo} completed — enter the post-relaxation shrinkage to release ${po} for marker planning` };
  }
  return {
    released: false,
    text: `${saved.relaxationNo} completed — ${po} is released once its ${saved.minRelaxHours}h minimum has passed (${saved.remainingHours}h to go)`,
  };
};

/**
 * FR-02 drawer - start, complete or edit a relaxation; warns when ended before
 * the fabric-type minimum. The fabric type is chosen here: a receipt names its
 * BOM fabric, and the type sets the minimum hours. Opened read-only it is the
 * record of what was done, which is what the lay audit is signed against.
 */
const receiptLabel = (r) => `${r.receiptNo}${r.fabricName ? ` · ${r.fabricName}` : ''} (${r.receivedRollCount} rolls)`;
const fetchReceipts = (search) => listReceipts({ search, size: PICKER_SIZE });

const FabricRelaxationDrawer = ({ open, record, readOnly = false, onClose, onSaved }) => {
  const { message } = App.useApp();
  const picker = useServerPicker(fetchReceipts);
  const { fabricTypes, fabricTypeByName } = useCuttingMasters();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const fabricType = Form.useWatch('fabricType', form);
  const startTime = Form.useWatch('startTime', form);
  const endTime = Form.useWatch('endTime', form);

  useEffect(() => {
    if (!open) return;
    if (record) {
      form.setFieldsValue({
        receiptId: record.receiptId, fabricType: record.fabricType,
        startTime: record.startTime ? dayjs(record.startTime) : null,
        endTime: record.endTime ? dayjs(record.endTime) : null,
        shrinkagePrePct: record.shrinkagePrePct, shrinkagePostPct: record.shrinkagePostPct,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({ startTime: dayjs() });
    }
  }, [open, record, form]);

  const minHrs = fabricType ? fabricTypeByName(fabricType)?.minRelaxHours ?? null : null;
  const durationMins = startTime && endTime ? endTime.diff(startTime, 'minute') : null;
  const endedEarly = durationMins != null && minHrs != null && durationMins < minHrs * 60;

  const durationBadge = useMemo(() => {
    if (durationMins == null) return null;
    return (
      <Tag color={endedEarly ? 'red' : 'green'} style={{ fontSize: 14, padding: '4px 12px' }}>
        Duration: {Math.floor(durationMins / 60)}h {String(durationMins % 60).padStart(2, '0')}m
      </Tag>
    );
  }, [durationMins, endedEarly]);

  // An open record shows its own receipt; a new cycle picks from the receipts the server finds.
  const receiptOptions = useMemo(() => (record
    ? [{ value: record.receiptId, label: record.receipt ? receiptLabel(record.receipt) : record.receiptNo }]
    : picker.rows.map((r) => ({ value: r.id, label: receiptLabel(r) }))), [record, picker.rows]);

  // One relaxation per fabric receipt: a receipt that already has one is refused as soon as it is picked.
  const pickReceipt = useCallback(async (receiptId) => {
    form.setFieldValue('fabricType', picker.rows.find((r) => r.id === receiptId)?.fabricType);
    if (!receiptId) return;
    try {
      const [taken] = await listRelaxations({ receiptId, size: 1 });
      if (taken && form.getFieldValue('receiptId') === receiptId) {
        form.setFieldsValue({ receiptId: undefined, fabricType: undefined });
        message.warning(`${taken.receiptNo || 'This receipt'} already has relaxation ${taken.relaxationNo}`);
      }
    } catch {
      // The save refuses a second cycle on the receipt all the same.
    }
  }, [form, picker.rows, message]);

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      const saved = await saveRelaxation({
        id: record?.id,
        version: record?.version,
        receiptId: values.receiptId,
        fabricType: values.fabricType,
        relaxationDate: record?.relaxationDate || dayjs().format('YYYY-MM-DD'),
        startTime: values.startTime.format('YYYY-MM-DDTHH:mm:ss'),
        endTime: values.endTime ? values.endTime.format('YYYY-MM-DDTHH:mm:ss') : null,
        shrinkagePrePct: values.shrinkagePrePct ?? null,
        shrinkagePostPct: values.shrinkagePostPct ?? null,
      });
      const { text, released } = savedMessage(saved, !record);
      if (released) message.success(text);
      else message.info(text);
      picker.refresh(); // the receipt just started is no longer free
      onSaved();
    } catch (e) {
      if (e?.errorFields) return;
      toastUnlessHandled(message, e, 'Failed to save relaxation');
    } finally { setSaving(false); }
  };

  return (
    <Drawer
      title={record
        ? `${readOnly ? 'Relaxation' : record.endTime ? 'Edit Relaxation' : 'Complete Relaxation'} — ${record.relaxationNo}`
        : 'Start Fabric Relaxation'}
      size={620}
      open={open}
      onClose={onClose}
      destroyOnHidden
      footer={(
        <Space style={{ float: 'right' }}>
          <Button onClick={onClose}>{readOnly ? 'Close' : 'Cancel'}</Button>
          {!readOnly && <Button type="primary" loading={saving} onClick={handleSave}>Save</Button>}
        </Space>
      )}
    >
      <Form form={form} layout="vertical" disabled={readOnly}>
        <Form.Item name="receiptId" label="Fabric Receipt #" rules={[{ required: true, message: 'Select receipt' }]}>
          <FormSelect placeholder="Select confirmed receipt" disabled={Boolean(record)}
            notFoundContent={picker.loading ? 'Loading receipts…' : 'No fabric receipt matches'}
            options={receiptOptions}
            onSearch={picker.onSearch} onOpenChange={picker.onOpenChange}
            onChange={pickReceipt} />
        </Form.Item>
        <Form.Item name="fabricType" label="Fabric Type" rules={[{ required: true, message: 'Select fabric type' }]}
          extra={minHrs ? `Minimum relaxation for this fabric: ${minHrs} hours` : undefined}>
          <FormSelect placeholder="Select fabric type"
            options={fabricTypes.map((f) => ({ value: f.name, label: `${f.name} (${f.category})` }))} />
        </Form.Item>
        <Space size="large" align="center" wrap>
          <Form.Item name="startTime" label="Start Date & Time" rules={[{ required: true, message: 'Start time required' }]}>
            <DatePicker showTime={{ format: 'HH:mm' }} format="DD-MMM-YYYY HH:mm" />
          </Form.Item>
          <Form.Item name="endTime" label="End Date & Time">
            <DatePicker showTime={{ format: 'HH:mm' }} format="DD-MMM-YYYY HH:mm" />
          </Form.Item>
          {durationBadge}
        </Space>
        {endedEarly && (
          <Alert type="warning" showIcon style={{ marginBottom: 16 }}
            title={`Ending early — ${fabricType} needs at least ${minHrs} hours of relaxation`}
            description="You can still save, but early release risks shrinkage after cutting. Note the reason in the report." />
        )}
        <Space size="large">
          <Form.Item name="shrinkagePrePct" label="Shrinkage % (pre)">
            <InputNumber min={0} max={20} step={0.1} style={{ width: 140 }} />
          </Form.Item>
          <Form.Item name="shrinkagePostPct" label="Shrinkage % (post)" tooltip="Used to auto-adjust lay length in the Lay Audit">
            <InputNumber min={0} max={20} step={0.1} style={{ width: 140 }} />
          </Form.Item>
        </Space>
      </Form>
    </Drawer>
  );
};

export default FabricRelaxationDrawer;
