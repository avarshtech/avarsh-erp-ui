import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, App, Button, Drawer, Empty, Space, Spin, Tag, Typography } from 'antd';
import { CloseOutlined, SaveOutlined } from '@ant-design/icons';
import { getOrderById, updateOrderEans } from '../../../services/orders/orderService';
import { hasPermission } from '../../../utils/permissions';
import { ORDER_STATUS } from '../../../utils/orderConstants';
import { toastUnlessHandled } from '../../../utils/apiError';
import {
  changedColours, countFilled, gridOf, orderEanErrors, serverErrorsOf, valuesOf,
} from './orderEanModel';
import OrderEanLineTable from './OrderEanLineTable';

const { Text } = Typography;

const FROZEN = [ORDER_STATUS.CANCELLED, ORDER_STATUS.COMPLETED];
const FULL_WIDTH = { width: '100%' };
const FOOTER = { display: 'flex', justifyContent: 'flex-end' };

/**
 * The buyer's EANs on an order (Export Docs Phase 3a): one per colour row and size, entered or pasted from the buyer's
 * sheet once it arrives, which is usually after the order is confirmed. Open in every status but Cancelled and
 * Completed, to those with the Orders screen's update. The packing lists take them from here when they are made or
 * refreshed, and the carton stickers print them.
 */
const OrderEanDrawer = ({ open, orderId, onClose, onSaved }) => {
  const { message, modal } = App.useApp();
  const [order, setOrder] = useState(null);
  const [values, setValues] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Read afresh on every open: the order, and its version, may have moved since the list was read
  useEffect(() => {
    if (!open || !orderId) return undefined;
    let live = true;
    setLoading(true);
    getOrderById(orderId)
      .then((read) => {
        if (!live) return;
        setOrder(read);
        setValues(valuesOf(read));
        setServerErrors({});
      })
      .catch((e) => toastUnlessHandled(message, e, 'Could not load the order'))
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [open, orderId, message]);

  const grid = useMemo(() => gridOf(order), [order]);
  const typedErrors = useMemo(() => orderEanErrors(grid, values), [grid, values]);
  const errors = useMemo(() => ({ ...serverErrors, ...typedErrors }), [serverErrors, typedErrors]);
  const changes = useMemo(() => (order ? changedColours(order, values) : []), [order, values]);
  const count = useMemo(() => countFilled(grid, values), [grid, values]);

  const frozen = FROZEN.includes(order?.status);
  const readOnly = !hasPermission('orders', 'update') || frozen;
  const dirty = changes.length > 0;
  const toFix = Object.keys(typedErrors).length;

  const setCell = useCallback((colorRowId, size, value) => {
    setValues((prev) => ({ ...prev, [colorRowId]: { ...(prev[colorRowId] || {}), [size]: value } }));
    setServerErrors({});
  }, []);

  const apply = useCallback((list) => {
    if (list.length === 0) return;
    setValues((prev) => {
      const next = { ...prev };
      list.forEach(({ colorRowId, size, value }) => {
        next[colorRowId] = { ...(next[colorRowId] || {}), [size]: value };
      });
      return next;
    });
    setServerErrors({});
  }, []);

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const saved = await updateOrderEans(order.id, { version: order.version, colours: changes });
      setOrder(saved);
      setValues(valuesOf(saved));
      message.success('EANs saved');
      onSaved?.(saved);
      onClose?.();
    } catch (e) {
      // The server's refusal names the cells; the interceptor has already shown its message
      setServerErrors(serverErrorsOf(e, grid));
      toastUnlessHandled(message, e, 'Could not save the EANs');
    } finally {
      setSaving(false);
    }
  }, [order, changes, grid, message, onSaved, onClose]);

  const close = useCallback(() => {
    if (!dirty || readOnly) {
      onClose?.();
      return;
    }
    modal.confirm({
      title: 'Discard the EAN changes?',
      content: 'The EANs typed or pasted here are not saved yet.',
      okText: 'Discard',
      okType: 'danger',
      cancelText: 'Keep editing',
      onOk: () => onClose?.(),
    });
  }, [dirty, readOnly, modal, onClose]);

  const footer = readOnly ? (
    <div style={FOOTER}>
      <Button icon={<CloseOutlined />} onClick={close}>Close</Button>
    </div>
  ) : (
    <Space style={FOOTER}>
      {toFix > 0 && <Text type="danger">{toFix === 1 ? '1 EAN to fix' : `${toFix} EANs to fix`}</Text>}
      <Button icon={<CloseOutlined />} onClick={close}>Cancel</Button>
      <Button
        type="primary"
        icon={<SaveOutlined />}
        loading={saving}
        disabled={!dirty || toFix > 0}
        onClick={save}
      >
        Save EANs
      </Button>
    </Space>
  );

  return (
    <Drawer
      title={`EANs${order?.orderNo ? ` — ${order.orderNo}` : ''}`}
      size="large"
      open={open}
      onClose={close}
      destroyOnHidden
      footer={footer}
    >
      <Spin spinning={loading}>
        <Space orientation="vertical" size={16} style={FULL_WIDTH}>
          {readOnly && order && (
            <Alert
              type="info"
              showIcon
              title={frozen ? `The order is ${order.status.toLowerCase()}: its EANs can no longer change` : 'Read only'}
              description={frozen ? undefined : 'Changing EANs needs the Orders screen’s update permission.'}
            />
          )}
          {!readOnly && (
            <Alert
              type="info"
              showIcon
              title="The buyer’s EAN for each colour and size: 12-digit UPC-A or 13-digit EAN-13"
              description="Paste a block copied from Excel into the cell it starts at, or a three-column list (Colour, Size, EAN) into any cell of the line. Packing lists take the EANs when they are made or refreshed."
            />
          )}
          {count.needed > 0 && (
            <Space wrap>
              <Tag color={count.filled === count.needed ? 'success' : 'default'}>
                {`${count.filled} of ${count.needed} ordered colour sizes have an EAN`}
              </Tag>
            </Space>
          )}
          {order && grid.length === 0 && <Empty description="This order has no lines yet." />}
          {grid.map((block) => (
            <OrderEanLineTable
              key={block.lineNo}
              block={block}
              blocks={grid}
              values={values}
              errors={errors}
              readOnly={readOnly}
              onCellChange={setCell}
              onApply={apply}
            />
          ))}
        </Space>
      </Spin>
    </Drawer>
  );
};

export default OrderEanDrawer;
