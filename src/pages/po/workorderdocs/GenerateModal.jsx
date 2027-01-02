import { useState } from 'react';
import { Alert, App, Form, Input, Modal, Select, Switch } from 'antd';
import FindingsTable from './FindingsTable';
import WarningReasons from './WarningReasons';
import { generateWoDoc } from '../../../services/po/production/workOrderDocService';
import { toastUnlessHandled } from '../../../utils/apiError';
import {
  WO_CELL_LAYOUT_OPTIONS, WO_DOC_TYPE, WO_DOC_TYPE_LABEL, WO_SEVERITY, revLabel,
} from '../../../utils/workOrderDocConstants';

/**
 * Generate a draft, a revision, or refresh the working draft (F-01, F-07). Blocking findings stop it; warnings may
 * carry their reason now or at submit. From Rev 01 the reason for the revision is required (REV-08).
 */
const GenerateModal = ({ open, workOrderId, docType, card, findings = [], defaults = {}, onClose, onDone }) => {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(null);

  const working = card?.working;
  const nextRev = card?.current ? card.current.revisionNo + 1 : 0;
  const reasonRequired = nextRev > 0 && !working?.revisionReason;
  const blocks = (refused || findings).filter((f) => f.severity === WO_SEVERITY.BLOCK);
  const isTc = docType === WO_DOC_TYPE.TC;
  const title = working ? `Refresh ${revLabel(working.revisionNo)} draft` : `Generate ${WO_DOC_TYPE_LABEL[docType]} ${revLabel(nextRev)}`;

  const submit = async () => {
    const v = await form.validateFields();
    setBusy(true);
    try {
      const rev = await generateWoDoc(workOrderId, docType, {
        revisionReason: v.revisionReason || undefined,
        warningReasons: v.warningReasons || {},
        printOptions: isTc ? { cellLayout: v.cellLayout, physicalSampleBox: v.physicalSampleBox } : undefined,
      });
      message.success(`${WO_DOC_TYPE_LABEL[docType]} ${revLabel(rev?.summary?.revisionNo)} draft ready`);
      setRefused(null);
      onDone(rev);
    } catch (e) {
      const list = e?.response?.data?.findings;
      if (Array.isArray(list)) setRefused(list);
      toastUnlessHandled(message, e, 'Could not generate the document');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title}
      open={open}
      onCancel={onClose}
      onOk={submit}
      okText={working ? 'Refresh draft' : 'Generate'}
      okButtonProps={{ disabled: blocks.length > 0, loading: busy }}
      width={860}
      destroyOnHidden
      afterClose={() => setRefused(null)}
    >
      {blocks.length > 0 && (
        <Alert type="error" showIcon style={{ marginBottom: 12 }}
          title={`${blocks.length} blocking finding(s): fix them at source, then generate again`} />
      )}
      {(refused || findings).length > 0 && <FindingsTable findings={refused || findings} />}
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}
        initialValues={{
          revisionReason: working?.revisionReason,
          cellLayout: defaults.cellLayout || 'STANDARD',
          physicalSampleBox: Boolean(defaults.physicalSampleBox),
        }}
      >
        {nextRev > 0 && (
          <Form.Item name="revisionReason" label={`Reason for ${revLabel(nextRev)}`}
            rules={reasonRequired ? [{ required: true, whitespace: true, message: 'Say what changed and why' }] : []}>
            <Input.TextArea rows={2} maxLength={2000} placeholder="What changed since the issued revision, and why" />
          </Form.Item>
        )}
        {isTc && (
          <>
            <Form.Item name="cellLayout" label="Card layout">
              <Select options={WO_CELL_LAYOUT_OPTIONS} />
            </Form.Item>
            <Form.Item name="physicalSampleBox" label="Box for a physical sample on each cell" valuePropName="checked">
              <Switch />
            </Form.Item>
          </>
        )}
        <WarningReasons findings={findings} required={false} />
      </Form>
    </Modal>
  );
};

export default GenerateModal;
