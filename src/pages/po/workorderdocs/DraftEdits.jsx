import { useCallback, useMemo, useState } from 'react';
import { App, Button, Empty, Form, Input, InputNumber, Modal, Space, Spin, Table, Tag } from 'antd';
import FileThumb from './FileThumb';
import {
  chooseWoDocImage, getWoDocImageOptions, overrideWoDocConsumption,
} from '../../../services/po/production/workOrderDocService';
import { toastUnlessHandled } from '../../../utils/apiError';
import { formatAmount, formatCount } from '../../../utils/formatters';

/** The override dialog; mounted per line so its form starts from that line's figures. */
const OverrideModal = ({ line, override, revisionId, onClose, onChanged }) => {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);

  const save = async (clear) => {
    const v = clear ? { value: null, reason: override?.reason || 'Override removed' } : await form.validateFields();
    setBusy(true);
    try {
      onChanged(await overrideWoDocConsumption(revisionId, line.lineRef, v.value, v.reason));
      message.success(clear ? 'Override removed' : 'Consumption overridden');
      onClose();
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not change the consumption');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Override consumption: ${line.fabricName}`} open onCancel={onClose} footer={(
      <Space>
        {override && <Button danger loading={busy} onClick={() => save(true)}>Remove override</Button>}
        <Button onClick={onClose}>Cancel</Button>
        <Button type="primary" loading={busy} onClick={() => save(false)}>Save</Button>
      </Space>
    )}>
      <Form form={form} layout="vertical" initialValues={{ value: override?.value ?? line.consumption, reason: override?.reason }}>
        <Form.Item name="value" label={`Consumption per piece (${line.uom || ''})`} rules={[{ required: true, message: 'Enter the consumption' }]}>
          <InputNumber min={0.0001} max={999} step={0.0001} precision={4} style={{ width: 180 }} />
        </Form.Item>
        <Form.Item name="reason" label="Reason" rules={[{ required: true, whitespace: true, min: 3, message: 'Say why the CAD figure is overridden' }]}>
          <Input.TextArea rows={2} maxLength={500} />
        </Form.Item>
      </Form>
    </Modal>
  );
};

/**
 * WOP-CUT-04: a fabric line's consumption overridden on the draft with a reason (needs `override`). The draft is
 * built again with it; clearing returns to the CAD or BOM figure.
 */
export const ConsumptionOverrides = ({ revision, editable, onChanged }) => {
  const [line, setLine] = useState(null);
  const overrides = revision?.consumptionOverrides || {};
  const rows = revision?.snapshot?.cutting || [];

  const columns = useMemo(() => [
    { title: 'Fabric', key: 'fabric', render: (_, r) => `${r.fabricName}${r.variantName ? `, ${r.variantName}` : ''}` },
    { title: 'Role', dataIndex: 'role', width: 150 },
    { title: 'Consumption', key: 'cons', width: 150, align: 'right', render: (_, r) => `${r.consumption ?? '-'} ${r.uom || ''}` },
    { title: 'Source', dataIndex: 'consumptionSource', width: 170,
      render: (s, r) => (r.overrideReason ? <Tag color="purple" title={r.overrideReason}>{s}</Tag> : s) },
    { title: 'CAD', dataIndex: 'cadConsumption', width: 90, align: 'right' },
    // The pieces the line is figured on: its colour's on a colour's fabric line, else every piece (A001)
    { title: 'Cutting Qty', dataIndex: 'cuttingQty', width: 110, align: 'right',
      render: (v) => (v == null ? '-' : formatCount(v)) },
    { title: 'Total', dataIndex: 'totalRequirement', width: 130, align: 'right',
      render: (v, r) => `${formatAmount(v, { minDecimals: 2, maxDecimals: 2, empty: '-' })} ${r.uom || ''}` },
    ...(editable ? [{ title: '', key: 'act', width: 110,
      render: (_, r) => <Button size="small" onClick={() => setLine(r)}>Override</Button> }] : []),
  ], [editable]);

  return (
    <>
      <Table size="small" rowKey="lineRef" columns={columns} dataSource={rows} pagination={false}
        locale={{ emptyText: 'No fabric lines' }} />
      {line && (
        <OverrideModal line={line} override={overrides[line.lineRef]} revisionId={revision.summary.id}
          onClose={() => setLine(null)} onChanged={onChanged} />
      )}
    </>
  );
};

/** F-10: the reference image printed for each trim, chosen from the variant's images (needs `update`). */
export const TrimImages = ({ revision, editable, onChanged }) => {
  const { message } = App.useApp();
  const [line, setLine] = useState(null);
  const [options, setOptions] = useState(null);
  const rows = revision?.snapshot?.trims || [];

  const open = useCallback(async (r) => {
    setLine(r);
    setOptions(null);
    try {
      setOptions(await getWoDocImageOptions(revision.summary.id, r.lineRef));
    } catch (e) {
      setOptions([]);
      toastUnlessHandled(message, e, 'Could not load the images');
    }
  }, [revision, message]);

  const choose = useCallback(async (fileId) => {
    try {
      onChanged(await chooseWoDocImage(revision.summary.id, line.lineRef, fileId));
      message.success('Image chosen');
      setLine(null);
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not choose the image');
    }
  }, [revision, line, onChanged, message]);

  const columns = useMemo(() => [
    { title: 'Image', dataIndex: 'imageFileId', width: 80, render: (id, r) => <FileThumb fileId={id} size={48} alt={r.itemName} /> },
    { title: 'Trim', key: 'trim', render: (_, r) => `${r.itemName}${r.variantName ? `, ${r.variantName}` : ''}` },
    { title: 'Group', dataIndex: 'group', width: 130 },
    { title: 'Total', dataIndex: 'totalRequirement', width: 140, align: 'right',
      render: (v, r) => `${formatAmount(v, { maxDecimals: 2, empty: '-' })} ${r.uom || ''}` },
    ...(editable ? [{ title: '', key: 'act', width: 120,
      render: (_, r) => <Button size="small" onClick={() => open(r)}>Change image</Button> }] : []),
  ], [editable, open]);

  return (
    <>
      <Table size="small" rowKey="lineRef" columns={columns} dataSource={rows} pagination={false} scroll={{ y: 460 }} />
      <Modal title={line ? `Image for ${line.itemName}` : ''} open={Boolean(line)} onCancel={() => setLine(null)} footer={null} destroyOnHidden width={640}>
        {options === null ? <Spin /> : options.length === 0 ? <Empty description="This variant has no images. Add them on the item master." /> : (
          <Space wrap size={12}>
            {options.map((o) => (
              <button key={o.fileId} type="button" onClick={() => choose(o.fileId)} aria-label={`Use ${o.name}`}
                style={{ background: 'none', padding: 4, cursor: 'pointer', borderRadius: 6,
                  border: o.chosen ? '2px solid var(--color-primary, #1677ff)' : '1px solid var(--color-border, #f0f0f0)' }}>
                <FileThumb fileId={o.fileId} size={120} alt={o.name} />
                <div style={{ fontSize: 12, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.name}</div>
              </button>
            ))}
          </Space>
        )}
      </Modal>
    </>
  );
};
