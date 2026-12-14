import { useState } from 'react';
import { App, Modal, Descriptions, Space, Button } from 'antd';
import { PrinterOutlined } from '@ant-design/icons';
import { QRCodeSVG } from 'qrcode.react';
import { openPendingPrintWindow } from '../../../utils/printDoc';
import { TICKET_STOCK, bundleTicket } from '../../../utils/cuttingPrintRows';

/**
 * ENH-05 — the bundle ticket: what prints, with its QR of BundleID|StyleNo|Size|Color|Qty|CutDate|CutPONo built
 * from the bundle and its Cut PO (utils/cuttingPrintRows.bundleTicket), and Print Ticket for the 70 x 40 mm label.
 */
const BundleTicketPreview = ({ ticket, onClose }) => {
  const { message } = App.useApp();
  const [printing, setPrinting] = useState(false);
  if (!ticket) return null;
  const { bundle, po } = ticket;
  const t = bundleTicket(bundle, po);

  const handlePrint = async () => {
    // Opened inside the click; the label's QR renderer is loaded only now (ui-standards rule 12)
    const printWindow = openPendingPrintWindow({ waiting: 'Preparing the ticket…' });
    if (!printWindow) {
      message.warning('Your browser blocked the print window — allow pop-ups for this site, then print again.');
      return;
    }
    setPrinting(true);
    try {
      const { bundleTicketHtml } = await import('../../../utils/bundleTicketPrint');
      printWindow.print(bundleTicketHtml(bundle, po));
    } catch {
      printWindow.close();
      message.error('The ticket could not be prepared. Print it again.');
    } finally { setPrinting(false); }
  };

  return (
    <Modal open onCancel={onClose} title={`Bundle Ticket — ${t.label}`} width={420}
      footer={[
        <Button key="close" onClick={onClose}>Close</Button>,
        <Button key="print" type="primary" icon={<PrinterOutlined />} loading={printing} onClick={handlePrint}>Print Ticket</Button>,
      ]}>
      <div style={{ border: '1px dashed var(--border-color, #d9d9d9)', borderRadius: 8, padding: 16 }}>
        <Space align="start" size="large">
          <QRCodeSVG value={t.qr} size={110} level="M" marginSize={0} title={t.qr} />
          <Descriptions size="small" column={1}
            items={[
              { key: 'b', label: 'Bundle', children: <strong>{t.label}</strong> },
              { key: 's', label: 'Style', children: po?.styleNo },
              { key: 'z', label: 'Size', children: `${bundle.size} · ${bundle.qty} pcs` },
              { key: 'c', label: 'Color', children: po?.color },
              { key: 'r', label: 'Serials', children: bundle.range },
              { key: 'p', label: 'Cut PO', children: po?.cutPoNo },
            ]} />
        </Space>
        <div style={{ marginTop: 12, fontSize: 11, color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
          QR data: {t.qr}
        </div>
      </div>
      <p style={{ marginTop: 12, color: 'var(--text-secondary)', fontSize: 12 }}>
        Set the paper to <strong>{TICKET_STOCK.label}</strong> in the print dialog — browsers do not all honour the
        size the page asks for.
      </p>
    </Modal>
  );
};

export default BundleTicketPreview;
