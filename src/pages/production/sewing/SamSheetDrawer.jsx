import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  App, Drawer, Form, Button, Space, Input, InputNumber, DatePicker, Table,
} from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { FormSelect } from '../../../components/form';
import useSewingMasters from '../../../hooks/useSewingMasters';
import { saveStyleSam } from '../../../services/production/sewingService';
import { toastUnlessHandled } from '../../../utils/apiError';
import { DATE_INPUT_FORMATS } from '../../../utils/uiConstants';

let rowSeq = 0;
const blankRow = () => ({ key: `new-${++rowSeq}`, id: null, operationId: null, machineTypeId: null, sam: null });
const round3 = (n) => Math.round(n * 1000) / 1000;

/**
 * PRD 5.2 — the SAM sheet of a style: each operation and the standard minutes it takes. Hourly production and
 * the sewing plan load from it ("Load from SAM Sheet"). A style has one sheet; a saved sheet keeps its style.
 */
const SamSheetDrawer = ({ open, sheet, styleOptions, onClose, onSaved }) => {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const { operationOptions, machineOptions, options } = useSewingMasters();
  const sourceOptions = options('SAM_SOURCE');

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue(sheet
      ? {
        styleNo: sheet.styleNo, source: sheet.source, approvedBy: sheet.approvedBy,
        approvedOn: sheet.approvedOn ? dayjs(sheet.approvedOn) : null, remarks: sheet.remarks,
      }
      : { approvedOn: null });
  }, [open, sheet, form]);

  // The rows start from the sheet when the drawer opens; the open drawer edits its own copy.
  const [openedFor, setOpenedFor] = useState(null);
  const openKey = open ? (sheet?.id ?? 'new') : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    setRows(openKey == null ? [] : (sheet?.operations || []).map((o) => ({ ...o, key: `op-${o.id}` })).concat(sheet ? [] : [blankRow()]));
  }

  const setRow = useCallback((key, changes) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...changes } : r)));
  }, []);

  const totalSam = useMemo(() => round3(rows.reduce((s, r) => s + (Number(r.sam) || 0), 0)), [rows]);

  const handleSave = async () => {
    let values;
    try { values = await form.validateFields(); } catch { return; }
    const filled = rows.filter((r) => r.operationId || r.sam != null);
    if (!filled.length) return message.warning('Add at least one operation with its SAM');
    if (filled.some((r) => !r.operationId || !(Number(r.sam) > 0))) {
      return message.warning('Every operation row needs an operation and a SAM above zero');
    }
    setSaving(true);
    try {
      const saved = await saveStyleSam({
        id: sheet?.id,
        version: sheet?.version,
        ...values,
        approvedOn: values.approvedOn ? values.approvedOn.format('YYYY-MM-DD') : null,
        operations: filled.map(({ id, operationId, machineTypeId, sam }) => ({ id, operationId, machineTypeId, sam })),
      });
      message.success(`SAM sheet for ${saved.styleNo} saved — ${saved.totalSam} min per garment`);
      onSaved();
    } catch (e) {
      toastUnlessHandled(message, e, 'Failed to save the SAM sheet');
    } finally { setSaving(false); }
  };

  const columns = [
    {
      title: 'Operation', dataIndex: 'operationId', width: 220,
      render: (v, r) => (
        <FormSelect size="small" style={{ width: 200 }} placeholder="Operation" aria-label="Operation" value={v}
          options={operationOptions} onChange={(val) => setRow(r.key, { operationId: val })} />
      ),
    },
    {
      title: 'Machine', dataIndex: 'machineTypeId', width: 180,
      render: (v, r) => (
        <FormSelect size="small" style={{ width: 160 }} placeholder="Operation default" aria-label="Machine" value={v}
          options={machineOptions} onChange={(val) => setRow(r.key, { machineTypeId: val ?? null })} />
      ),
    },
    {
      title: 'SAM (min)', dataIndex: 'sam', width: 110,
      render: (v, r) => (
        <InputNumber size="small" min={0} step={0.01} precision={3} style={{ width: 95 }} aria-label="SAM" value={v}
          onChange={(val) => setRow(r.key, { sam: val })} />
      ),
    },
    {
      title: '', key: 'remove', width: 50, align: 'center',
      render: (_, r) => (
        <Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label="Remove operation"
          onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))} />
      ),
    },
  ];

  return (
    <Drawer
      title={sheet ? `SAM Sheet — ${sheet.styleNo}` : 'New SAM Sheet'}
      size={720}
      open={open}
      onClose={onClose}
      destroyOnHidden
      footer={(
        <Space style={{ float: 'right' }}>
          <span style={{ color: 'var(--text-secondary)' }}>Garment SAM: <strong>{totalSam}</strong> min</span>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" loading={saving} onClick={handleSave}>Save</Button>
        </Space>
      )}
    >
      <Form form={form} layout="vertical">
        <Space size="middle" style={{ width: '100%' }} wrap>
          <Form.Item name="styleNo" label="Style" rules={[{ required: true, message: 'Select the style' }]} style={{ minWidth: 220 }}>
            <FormSelect placeholder="Style on a sewing order" disabled={Boolean(sheet)} options={styleOptions}
              notFoundContent="Every style on a sewing order already has a SAM sheet" />
          </Form.Item>
          <Form.Item name="source" label="Source" style={{ minWidth: 180 }}>
            <FormSelect placeholder="Time study, estimate…" options={sourceOptions} />
          </Form.Item>
        </Space>
        <Space size="middle" style={{ width: '100%' }} wrap>
          <Form.Item name="approvedBy" label="Approved By" style={{ minWidth: 220 }}>
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item name="approvedOn" label="Approved On">
            <DatePicker format={DATE_INPUT_FORMATS} />
          </Form.Item>
        </Space>
        <Form.Item name="remarks" label="Remarks">
          <Input.TextArea rows={2} maxLength={500} />
        </Form.Item>
      </Form>
      <Table rowKey="key" size="small" columns={columns} dataSource={rows} pagination={false}
        locale={{ emptyText: 'No operations yet' }} />
      <Button type="dashed" icon={<PlusOutlined />} block style={{ marginTop: 8 }}
        onClick={() => setRows((prev) => [...prev, blankRow()])}>
        Add Operation
      </Button>
    </Drawer>
  );
};

export default SamSheetDrawer;
