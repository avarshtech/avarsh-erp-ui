import { useState } from 'react';
import { Alert, App, Button } from 'antd';
import { CopyOutlined, LockOutlined } from '@ant-design/icons';
import { cloneApprovalFlow } from '../../../services/core/approvalFlowService';
import { toastUnlessHandled } from '../../../utils/apiError';

/**
 * Shown when a flow already has approval requests: levels are locked to protect
 * the audit trail (apv_actions bind to levels by number, not FK). Clone & Edit
 * is the supported way to change a used flow's structure.
 *
 * With `pendingCount` (requests still waiting on the flow) nothing in it can change
 * until they are resolved — the server refuses any update — so the banner says so.
 */
const FlowLockedBanner = ({ flow, onCloned, pendingCount = 0 }) => {
  const { message } = App.useApp();
  const [cloning, setCloning] = useState(false);

  const handleClone = async () => {
    setCloning(true);
    try {
      const clone = await cloneApprovalFlow(flow.id);
      message.success(`Cloned as "${clone.name}" (inactive). Edit it, then activate.`);
      onCloned?.(clone);
    } catch (err) {
      toastUnlessHandled(message, err, 'Failed to clone flow');
    } finally {
      setCloning(false);
    }
  };

  return (
    <Alert
      type="warning"
      showIcon
      icon={<LockOutlined />}
      style={{ marginBottom: 16 }}
      title={pendingCount > 0
        ? `${pendingCount} approval request${pendingCount === 1 ? ' is' : 's are'} pending on this flow`
        : 'Approval levels are locked'}
      description={pendingCount > 0
        ? 'This flow cannot be changed while documents are waiting on it — approve, reject or refer them '
          + 'back first. You can still switch it on or off from the list. To change it now, clone this flow, '
          + 'edit the clone, then activate it and deactivate this one.'
        : 'Documents have already been routed through this flow, so its levels are read-only — '
          + 'editing them would corrupt the audit history of past approvals. You can still change the name, '
          + 'description, priority, conditions and active state. To restructure levels, clone this flow, '
          + 'edit the clone, then activate it and deactivate this one.'}
      action={
        <Button icon={<CopyOutlined />} loading={cloning} onClick={handleClone}>
          Clone &amp; Edit
        </Button>
      }
    />
  );
};

export default FlowLockedBanner;
