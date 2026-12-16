import { useEffect, useState } from 'react';
import { Alert, App, Table } from 'antd';
import { downloadAttachment, getAttachments } from '../../../services/costing/costingService';
import { triggerBrowserDownload } from '../../../utils/download';
import { formatFileSize } from '../../../utils/formatters';
import { toastUnlessHandled } from '../../../utils/apiError';
import { ActionButton } from '../../../components/buttons';
import { viewAttachmentRows } from './viewAttachments';

/** A section's note from the sheet, read-only, under its table; nothing when the note is empty. */
export function SectionNote({ note }) {
  if (!note?.trim()) return null;
  return (
    <Alert type="info" style={{ marginTop: 12 }} title="Notes"
      description={<span style={{ whiteSpace: 'pre-wrap' }}>{note}</span>} />
  );
}

/**
 * The sheet's stored files — garment image, tech pack, measurement chart and the rest — read-only,
 * each with a Download button, so an approver sees what the costing was made from.
 */
export function CostingAttachments({ costSheetId }) {
  const { message } = App.useApp();
  const [loaded, setLoaded] = useState({ id: null, rows: [], failed: false });

  useEffect(() => {
    let ignore = false;
    getAttachments(costSheetId, { silent: true })
      .then((list) => { if (!ignore) setLoaded({ id: costSheetId, rows: viewAttachmentRows(list), failed: false }); })
      // The request's own error message has been shown; the table only says the list is missing.
      .catch(() => { if (!ignore) setLoaded({ id: costSheetId, rows: [], failed: true }); });
    return () => { ignore = true; };
  }, [costSheetId]);

  const download = (file) => downloadAttachment(file.fileId)
    .then((blob) => triggerBrowserDownload(blob, file.originalFilename))
    .catch((e) => toastUnlessHandled(message, e, 'Failed to download file'));

  const columns = [
    { title: 'Type', dataIndex: 'label', width: 180 },
    { title: 'File', dataIndex: 'originalFilename', ellipsis: true },
    { title: 'Size', dataIndex: 'fileSizeBytes', width: 110, render: (v) => (v ? formatFileSize(v) : '-') },
    { title: '', key: 'download', width: 60, render: (_, file) => <ActionButton action="download" onClick={() => download(file)} /> },
  ];

  return (
    <Table dataSource={loaded.rows} columns={columns} pagination={false} size="small" loading={loaded.id !== costSheetId}
      locale={{ emptyText: loaded.failed ? 'The files could not be loaded.' : 'No files attached.' }} />
  );
}
