import { useState, useEffect } from 'react';
import { App, Skeleton, Space, Tag, Typography } from 'antd';
import { CalendarOutlined, GlobalOutlined } from '@ant-design/icons';
import ViewDialog from '../../../components/ViewDialog';
import DetailCard from '../../../components/DetailCard';
import StatusTag from '../../../components/StatusTag';
import { ActionButton } from '../../../components/buttons';
import { getShipment, reopenShipment } from '../../../services/expdoc/expDocService';
import { toastUnlessHandled } from '../../../utils/apiError';
import { SHIPMENT_STATUS, SHIPMENT_STATUS_LABELS } from '../../../utils/expDocConstants';
import { SHIPMENT_STATUS_CONFIG } from '../../../utils/statusConfig';

const { Text } = Typography;
const PRE_LINE = { whiteSpace: 'pre-line' };
const statusLabel = (status) => SHIPMENT_STATUS_LABELS[status] || status;
const when = (at, by) => (at ? `${at.replace('T', ' ').slice(0, 16)} · ${by || '—'}` : null);
// An order and the buyer POs it sends; none saved means every PO of the order
const orderText = (o) => [o.orderNo, o.styleNo].filter(Boolean).join(' — ')
  + (o.pos?.length ? ` · PO ${o.pos.map((p) => p.buyerPoNo).join(', ')}` : ' · every PO');

const pcs = (n) => Number(n).toLocaleString('en-IN');
// What a PO row sends; null for one saved before quantities were recorded
const poPieces = (p) => (p.colorQty ? (p.shipQty ?? 0) : null);
// What the shipment sends of an order; null when no PO row of it records pieces (an order without POs travels whole)
const orderPieces = (o) => {
  const recorded = (o.pos || []).map(poPieces).filter((n) => n != null);
  return recorded.length ? recorded.reduce((a, n) => a + n, 0) : null;
};
const sumOf = (values) => values.reduce((a, n) => a + n, 0);

/** "Short 20 pcs (2%)" against the order, coloured as the packing list's quantity check is. */
const VsOrder = ({ sent, ordered }) => {
  if (sent == null || !ordered) return null;
  const diff = sent - ordered;
  if (diff === 0) return <Tag color="green">Full order</Tag>;
  const pct = Math.round((Math.abs(diff) / ordered) * 1000) / 10;
  return <Tag color={diff < 0 ? 'orange' : 'blue'}>{`${diff < 0 ? 'Short' : 'Excess'} ${pcs(Math.abs(diff))} pcs (${pct}%)`}</Tag>;
};

/**
 * What one order sends on the shipment against what it ordered (980 of 1,000), and PO by PO. A PO booked with
 * nothing yet on an open shipment is filled with its packed balance when the shipment closes.
 */
const OrderPieces = ({ order, open }) => {
  const sent = orderPieces(order);
  if (sent == null) {
    return (
      <Text type="secondary">
        {order.pos?.length ? 'Pieces not recorded (saved before quantities)' : 'Travels whole: its packing lists give the pieces'}
        {order.orderQty != null ? ` · ${pcs(order.orderQty)} pcs ordered` : ''}
      </Text>
    );
  }
  return (
    <Space orientation="vertical" size={2}>
      <Space size={6} wrap>
        <Text strong>{`${pcs(sent)} pcs`}</Text>
        {order.orderQty != null && <Text type="secondary">{`of ${pcs(order.orderQty)} ordered`}</Text>}
        <VsOrder sent={sent} ordered={order.orderQty} />
      </Space>
      <Text type="secondary" style={{ fontSize: 12 }}>
        {order.pos.map((p) => {
          const n = poPieces(p);
          const label = `PO ${p.buyerPoNo}${p.destination ? ` (${p.destination})` : ''}`;
          if (n == null) return `${label}: —`;
          return `${label}: ${pcs(n)}${n === 0 && open ? ' (its packed balance, at close)' : ''}`;
        }).join(' · ')}
      </Text>
    </Space>
  );
};

/**
 * Read-only shipment view.
 *
 * Pieces: what the shipment sends of each order, PO by PO, against what the order ordered, so a short
 * shipment (980 of 1,000) shows here before the invoice; the packing list's quantity check (V-05) flags
 * the same lines.
 *
 * Opening a record must not drop the user into an edit form — the dialog is the
 * view, and Edit is a deliberate second step from here (while the shipment is OPEN).
 * A CLOSED one's note offers Reopen to whoever may update shipments (decision 7's
 * remedy): the dialog then shows it OPEN, and `onReopened` tells the register.
 */
const ShipmentView = ({ open, shipmentId, onClose, onEdit, onReopened, canUpdate }) => {
  const { message } = App.useApp();
  const [record, setRecord] = useState(null);
  const [reopening, setReopening] = useState(false);

  useEffect(() => {
    if (!open || shipmentId == null) return undefined;
    let cancelled = false;
    getShipment(shipmentId)
      .then((data) => { if (!cancelled) setRecord(data); })
      // An API error was shown by the interceptor
      .catch((e) => { if (!cancelled && !e?.isAxiosError) message.error(e?.message || 'Failed to load shipment'); });
    return () => { cancelled = true; };
  }, [open, shipmentId, message]);

  // Never render a stale record: reopening on a different shipment keeps the old
  // one in state until its fetch resolves, so gate every read on the id matching.
  const fresh = record && record.id === Number(shipmentId) ? record : null;
  const isClosed = fresh?.status === SHIPMENT_STATUS.CLOSED;
  // The shipment's pieces, over the orders that record them, against what those orders ordered
  const counted = (fresh?.orders || []).filter((o) => orderPieces(o) != null);
  const totalSent = counted.length ? sumOf(counted.map(orderPieces)) : null;
  const totalOrdered = counted.length && counted.every((o) => o.orderQty != null)
    ? sumOf(counted.map((o) => o.orderQty)) : null;

  const reopen = async () => {
    setReopening(true);
    try {
      const reopened = await reopenShipment(fresh);
      setRecord(reopened);
      message.success(`${reopened.shipmentNo} reopened.`);
      onReopened?.(reopened);
    } catch (e) {
      toastUnlessHandled(message, e, 'The shipment could not be reopened');
    } finally {
      setReopening(false);
    }
  };

  return (
    <ViewDialog
      open={open}
      onClose={onClose}
      width={1080}
      hero={fresh ? {
        title: fresh.shipmentNo,
        status: <StatusTag status={fresh.status} config={SHIPMENT_STATUS_CONFIG} getLabel={statusLabel} />,
        tags: (fresh.orderNos || []).map((no) => <Tag key={no} color="blue">{no}</Tag>),
        subtitle: [fresh.buyerName, fresh.mode, fresh.incoterm].filter(Boolean).join(' • '),
        meta: [
          { icon: <CalendarOutlined />, text: `ETD ${fresh.etd || '—'}` },
          { icon: <CalendarOutlined />, text: `ETA ${fresh.eta || '—'}` },
          { icon: <GlobalOutlined />, text: fresh.portOfDischarge || '—' },
        ],
        highlight: { label: 'Packing lists', value: fresh.packingListCount ?? 0 },
      } : { title: 'Shipment' }}
      footer={(
        <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
          <Space>
            {canUpdate && fresh && !isClosed && (
              <ActionButton action="edit" text="Edit" onClick={() => onEdit(fresh)} />
            )}
            <ActionButton action="close" text="Close" onClick={onClose} />
          </Space>
        </div>
      )}
    >
      {!fresh ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : (
        <>
          <DetailCard title="Consignee & Notify">
            <DetailCard.Field span={12} label="Consignee" value={fresh.consignee?.block ? <span style={PRE_LINE}>{fresh.consignee.block}</span> : null} />
            <DetailCard.Field span={12} label="Notify party" value={fresh.notify?.block ? <span style={PRE_LINE}>{fresh.notify.block}</span> : null} />
            <DetailCard.Field
              span={24}
              label="Orders"
              value={fresh.orders?.length
                ? <Space size={4} wrap>{fresh.orders.map((o) => <Tag key={o.orderId ?? o.orderNo}>{orderText(o)}</Tag>)}</Space>
                : null}
            />
          </DetailCard>

          {fresh.orders?.length > 0 && (
            <DetailCard title="Pieces" style={{ marginTop: 16 }}>
              {fresh.orders.map((o) => (
                <DetailCard.Field
                  key={o.orderId ?? o.orderNo}
                  span={24}
                  label={[o.orderNo, o.styleNo].filter(Boolean).join(' — ')}
                  value={<OrderPieces order={o} open={!isClosed} />}
                />
              ))}
              {totalSent != null && fresh.orders.length > 1 && (
                <DetailCard.Field
                  span={24}
                  label="Shipment total"
                  value={(
                    <Space size={6} wrap>
                      <Text strong>{`${pcs(totalSent)} pcs`}</Text>
                      {totalOrdered != null && <Text type="secondary">{`of ${pcs(totalOrdered)} ordered`}</Text>}
                      <VsOrder sent={totalSent} ordered={totalOrdered} />
                    </Space>
                  )}
                />
              )}
            </DetailCard>
          )}

          <DetailCard title="Routing" style={{ marginTop: 16 }}>
            <DetailCard.Field label="Pre-carriage by" value={fresh.preCarriageBy} />
            <DetailCard.Field label="Place of receipt" value={fresh.placeOfReceipt} />
            <DetailCard.Field label="Vessel / Flight" value={fresh.vesselFlightNo} />
            <DetailCard.Field label="Port of loading" value={fresh.portOfLoading} />
            <DetailCard.Field label="Port of discharge" value={fresh.portOfDischarge} />
            <DetailCard.Field label="Final destination" value={fresh.finalDestination} />
            <DetailCard.Field label="Country of destination" value={fresh.countryOfFinalDestination} />
            <DetailCard.Field label="Incoterm" value={fresh.incoterm} />
            <DetailCard.Field label="Forwarder" value={fresh.forwarder} />
          </DetailCard>

          <DetailCard title="Container & Documents" style={{ marginTop: 16 }}>
            <DetailCard.Field
              label="Container No(s)"
              value={fresh.containerNos?.length
                ? <Space size={4} wrap>{fresh.containerNos.map((c) => <Tag key={c}>{c}</Tag>)}</Space>
                : null}
            />
            <DetailCard.Field label="BL / AWB No." value={fresh.blAwbNo} />
            <DetailCard.Field label="BL / AWB date" value={fresh.blAwbDate} />
          </DetailCard>

          <DetailCard title="Usage" style={{ marginTop: 16 }}>
            <DetailCard.Field label="Packing lists" value={fresh.packingListCount ?? 0} />
            <DetailCard.Field label="Invoices" value={fresh.invoiceCount ?? 0} />
            <DetailCard.Field label="Branch" value={fresh.branchName} />
            <DetailCard.Field label="Created" value={when(fresh.createdAt, fresh.createdBy)} />
            <DetailCard.Field label="Last saved" value={when(fresh.updatedAt, fresh.updatedBy)} />
            {isClosed && <DetailCard.Field label="Closed" value={when(fresh.closedAt, fresh.closedBy)} />}
          </DetailCard>

          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 12 }}>
            Shipments group the packing lists, invoice and carton stickers of one consignment.
            Carton numbers are checked for duplicates across every packing list of this shipment.
            {isClosed
              ? ' Closed: it has its invoice, and every packing list and invoice on it is released. It opens for editing again when one of them is cancelled or revised.'
              : ''}
            {isClosed && canUpdate && (
              <ActionButton
                action="undo"
                text="Reopen"
                size="small"
                loading={reopening}
                onClick={reopen}
                style={{ marginLeft: 8 }}
              />
            )}
          </Text>
        </>
      )}
    </ViewDialog>
  );
};

export default ShipmentView;
