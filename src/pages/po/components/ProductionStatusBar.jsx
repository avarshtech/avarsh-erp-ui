import { useState } from 'react';
import { App, Space } from 'antd';
import { SendOutlined, StopOutlined, RollbackOutlined } from '@ant-design/icons';
import { ActionButton } from '../../../components/buttons';
import ApprovalReasonDialog from '../../../components/ApprovalReasonDialog';
import { PROD_PO_STATUS, PO_ACTION, PO_TYPE_META } from '../../../utils/productionConstants';
import { hasPermission } from '../../../utils/permissions';
import { toastUnlessHandled } from '../../../utils/apiError';
import { changeCuttingPoStatus } from '../../../services/po/production/cuttingPoService';
import { changeWorkOrderStatus } from '../../../services/po/production/workOrderService';
import { changeFinishingPoStatus } from '../../../services/po/production/finishingPoService';

const CHANGE_FN = {
  CUTTING: changeCuttingPoStatus,
  WORK_ORDER: changeWorkOrderStatus,
  FINISHING: changeFinishingPoStatus,
};

// Dialog config per action. Approve/Reject and the pending-approval refer back are
// NOT offered here — they go through the shared level-aware ApprovalActionBar
// (centralised approval engine). This bar handles submit, cancel, and the refer back
// of an already-approved PO, which is a direct rework request with no engine step.
const DIALOGS = {
  [PO_ACTION.SUBMIT]: { label: 'Submit', color: '#1677ff', icon: <SendOutlined />, title: 'Submit for Approval', subtitle: 'Sends this PO into the approval workflow.', btnText: 'Submit', requiresReason: false },
  [PO_ACTION.REFER_BACK]: { label: 'Refer Back', color: '#fa8c16', icon: <RollbackOutlined />, title: 'Refer Back for Rework', subtitle: 'Returns the approved PO for correction and releases its stock allocation. It can then be edited and submitted again.', btnText: 'Refer Back', requiresReason: true, minChars: 10 },
  [PO_ACTION.CANCEL]: { label: 'Cancel', color: '#cf1322', icon: <StopOutlined />, title: 'Cancel PO', subtitle: 'Cancels the PO and reverses any inventory allocation.', btnText: 'Cancel PO', requiresReason: true, danger: true, minChars: 10 },
};

const actionsForStatus = (status) => {
  switch (status) {
    case PROD_PO_STATUS.DRAFT:
    case PROD_PO_STATUS.REFERRED_BACK: return [PO_ACTION.SUBMIT, PO_ACTION.CANCEL];
    case PROD_PO_STATUS.APPROVED:      return [PO_ACTION.REFER_BACK, PO_ACTION.CANCEL];
    default:                           return [];
  }
};

const BTN_ACTION = { SUBMIT: 'send', CANCEL: 'cancel', REFER_BACK: 'refer-back' };

// The right each action needs, as the API decides it from the PO's status: referring back an
// approved PO, and cancelling one, undo the approver's decision, so they are approve; submitting
// and cancelling before approval stay the editor's update.
const operationFor = (action, status) =>
  (action === PO_ACTION.REFER_BACK || (action === PO_ACTION.CANCEL && status === PROD_PO_STATUS.APPROVED)
    ? 'approve' : 'update');

/** Status workflow action bar (PRD §7.1) + reason dialog. */
const ProductionStatusBar = ({ poType, record, onChanged, ppApproved = true }) => {
  const { message } = App.useApp();
  const [dialog, setDialog] = useState({ open: false, action: null });
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);

  if (!record) return null;
  const permission = PO_TYPE_META[poType]?.permission;
  const available = actionsForStatus(record.status)
    .filter((a) => hasPermission(permission, operationFor(a, record.status)));
  if (!available.length) return null;

  const docNumber = record[PO_TYPE_META[poType]?.noField];

  const open = (action) => { setReason(''); setDialog({ open: true, action }); };

  const confirm = async (reasonText) => {
    const { action } = dialog;
    setLoading(true);
    try {
      // Each action is the PO's own command, sent the version this record was read at
      const updated = await CHANGE_FN[poType](record.id, action, { version: record.version, reason: reasonText });
      message.success(`${docNumber} — ${DIALOGS[action].label.toLowerCase()} done`);
      setDialog({ open: false, action: null });
      onChanged?.(updated);
    } catch (e) {
      toastUnlessHandled(message, e, 'Action failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Space wrap>
        {available.map((a) => {
          const submitBlocked = a === PO_ACTION.SUBMIT && !ppApproved;
          return (
            <ActionButton
              key={a}
              action={BTN_ACTION[a]}
              text={DIALOGS[a].label}
              disabled={submitBlocked}
              tooltip={submitBlocked ? 'PP Sample not yet approved for this order' : undefined}
              onClick={() => open(a)}
            />
          );
        })}
      </Space>
      <ApprovalReasonDialog
        open={dialog.open}
        action={dialog.action ? { key: dialog.action, ...DIALOGS[dialog.action] } : null}
        docLabel={PO_TYPE_META[poType]?.label}
        docNumber={docNumber}
        reason={reason}
        onReasonChange={setReason}
        loading={loading}
        onCancel={() => setDialog({ open: false, action: null })}
        onConfirm={confirm}
      />
    </>
  );
};

export default ProductionStatusBar;
