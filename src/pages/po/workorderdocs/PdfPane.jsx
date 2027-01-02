import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Empty, Spin } from 'antd';
import { fetchWoDocPdf } from '../../../services/po/production/workOrderDocService';

/**
 * The revision as the server renders it (PRN-01): the same PDF is previewed, downloaded and printed. `print()`
 * fetches the print copy (which the trail records) into the frame and opens the browser's print dialog.
 */
const PdfPane = forwardRef(function PdfPane({ revisionId, reloadKey }, ref) {
  const frame = useRef(null);
  const [url, setUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const pendingPrint = useRef(false);
  // held in a ref too, so the last one is revoked on unmount (a state updater does not run then)
  const urlRef = useRef(null);

  const show = (blob) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = blob ? URL.createObjectURL(blob) : null;
    setUrl(urlRef.current);
  };

  useEffect(() => {
    if (!revisionId) return undefined;
    let live = true;
    setLoading(true);
    setFailed(false);
    fetchWoDocPdf(revisionId, 'preview')
      .then((blob) => { if (live) show(blob); })
      .catch(() => { if (live) setFailed(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [revisionId, reloadKey]);

  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  useImperativeHandle(ref, () => ({
    print: async (mode = 'print') => {
      setLoading(true);
      try {
        pendingPrint.current = true;
        show(await fetchWoDocPdf(revisionId, mode));
      } finally {
        setLoading(false);
      }
    },
  }), [revisionId]);

  const onLoad = () => {
    if (!pendingPrint.current) return;
    pendingPrint.current = false;
    const win = frame.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    }
  };

  if (failed) return <Empty description="The PDF could not be rendered" style={{ marginTop: 48 }} />;
  return (
    <div style={{ position: 'relative', height: 'calc(100vh - 230px)', minHeight: 480 }}>
      {loading && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', zIndex: 2 }}>
          <Spin size="large" />
        </div>
      )}
      {url && (
        <iframe ref={frame} title="Document preview" src={url} onLoad={onLoad}
          style={{ width: '100%', height: '100%', border: '1px solid var(--color-border, #f0f0f0)' }} />
      )}
    </div>
  );
});

export default PdfPane;
