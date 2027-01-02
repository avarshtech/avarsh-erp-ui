import { useMemo, useRef, useState } from 'react';
import { Modal, Button, Space, Spin } from 'antd';
import { PrinterOutlined } from '@ant-design/icons';
import { buildCostingHtml } from '../../utils/costingPdfGenerator';
import { getOrgInfo } from '../../services/auth/sessionStore';

// Script-free document: same-origin so Print can reach it, modals so its print dialog opens.
const FRAME_SANDBOX = 'allow-same-origin allow-modals';

/**
 * The cost sheet as it prints. The document goes in as the iframe's srcDoc, built while the
 * dialog is open: writing it into the iframe from an effect missed the frame, which the dialog
 * mounts only after `open` turns true, and left a spinner over a blank page.
 */
const CostingPdfPreviewModal = ({ open, onClose, costSheetData }) => {
  const iframeRef = useRef(null);
  const [loadedHtml, setLoadedHtml] = useState(null);

  const html = useMemo(
    () => (open && costSheetData ? buildCostingHtml(costSheetData, getOrgInfo()) : ''),
    [open, costSheetData],
  );
  const loading = Boolean(html) && loadedHtml !== html;

  const handlePrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  return (
    <Modal
      title="Cost Sheet Preview"
      open={open}
      onCancel={onClose}
      width={900}
      centered
      styles={{ body: { padding: 0, height: '75vh', overflow: 'hidden', position: 'relative' } }}
      footer={
        <Space>
          <Button onClick={onClose}>Close</Button>
          <Button type="primary" icon={<PrinterOutlined />} onClick={handlePrint} disabled={loading}>
            Print / Download PDF
          </Button>
        </Space>
      }
      destroyOnHidden
    >
      {loading && (
        <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 10 }}>
          <Spin size="large" />
        </div>
      )}
      <iframe
        ref={iframeRef}
        title="Cost Sheet Preview"
        sandbox={FRAME_SANDBOX}
        srcDoc={html}
        onLoad={() => setLoadedHtml(html)}
        style={{ width: '100%', height: '100%', border: 'none' }}
      />
    </Modal>
  );
};

export default CostingPdfPreviewModal;
