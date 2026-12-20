import { useState } from 'react';
import { App, Form, Input, InputNumber, Modal, Typography } from 'antd';
import WarningReasons from './WarningReasons';
import { woDocStep } from '../../../services/po/production/workOrderDocService';
import { toastUnlessHandled } from '../../../utils/apiError';
import { STEP_LABEL, revLabel } from '../../../utils/workOrderDocConstants';

const HINT = {
  submit: 'The draft goes to review. Every warning still open needs its reason.',
  check: 'You have checked the draft against its sources.',
  approve: 'The revision is approved and can be issued to production.',
  reject: 'The revision goes back to draft. Say what to correct.',
  withdraw: 'The revision goes back to draft so it can be changed.',
  issue: 'The revision becomes the current one for the factory; the revision it replaces is superseded.',
  acknowledge: 'The factory confirms it holds this revision.',
};

/** One workflow step (S7) with its comment; submit takes the warning reasons, issue the unit and copies. */
const StepModal = ({ step, revision, defaultUnit, onClose, onDone }) => {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const summary = revision?.summary;

  const submit = async () => {
    const v = await form.validateFields();
    setBusy(true);
    try {
      const body = step === 'submit' ? { warningReasons: v.warningReasons || {}, comment: v.comment }
        : step === 'issue' ? { issuedToUnit: v.issuedToUnit, copies: v.copies, comment: v.comment }
          : { comment: v.comment };
      const rev = await woDocStep(summary.id, step, body);
      message.success(`${revLabel(summary.revisionNo)}: ${STEP_LABEL[step].toLowerCase()} done`);
      onDone(rev);
    } catch (e) {
      toastUnlessHandled(message, e, `Could not ${STEP_LABEL[step]?.toLowerCase()}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={step ? `${STEP_LABEL[step]}: ${revLabel(summary?.revisionNo)}` : ''}
      open={Boolean(step)}
      onCancel={onClose}
      onOk={submit}
      okText={STEP_LABEL[step]}
      okButtonProps={{ loading: busy, danger: step === 'reject' }}
      width={step === 'submit' ? 760 : 520}
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary">{HINT[step]}</Typography.Paragraph>
      <Form form={form} layout="vertical" initialValues={{ issuedToUnit: defaultUnit, copies: 1 }}>
        {step === 'submit' && <WarningReasons findings={revision?.readiness} required />}
        {step === 'issue' && (
          <>
            <Form.Item name="issuedToUnit" label="Issued to (unit / line)">
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item name="copies" label="Copies printed">
              <InputNumber min={0} max={99} precision={0} style={{ width: 120 }} />
            </Form.Item>
          </>
        )}
        <Form.Item name="comment" label={step === 'reject' ? 'What to correct' : 'Comment'}
          rules={step === 'reject' ? [{ required: true, whitespace: true, message: 'Say what to correct' }] : []}>
          <Input.TextArea rows={3} maxLength={1000} />
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default StepModal;
