import { Form, Input, Typography } from 'antd';
import { warningsNeedingReason } from '../../../utils/workOrderDocConstants';

/**
 * One reason per warning rule (S3 "proceed with reason"): a reason covers every line of its rule. The inputs sit in
 * the parent form under warningReasons.<rule>.
 */
const WarningReasons = ({ findings, required }) => {
  const groups = warningsNeedingReason(findings);
  if (!groups.length) return null;
  return (
    <>
      <Typography.Title level={5} style={{ marginTop: 8 }}>Warnings: reason to proceed</Typography.Title>
      {groups.map((g) => (
        <Form.Item
          key={g.rule}
          name={['warningReasons', g.rule]}
          initialValue={g.reason}
          label={`${g.rule}: ${g.messages[0]}${g.messages.length > 1 ? ` (+${g.messages.length - 1} more)` : ''}`}
          rules={required ? [{ required: true, whitespace: true, message: 'Give the reason to proceed past this warning' }] : []}
        >
          <Input.TextArea rows={2} maxLength={1000} placeholder="Why it is right to go ahead" />
        </Form.Item>
      ))}
    </>
  );
};

export default WarningReasons;
