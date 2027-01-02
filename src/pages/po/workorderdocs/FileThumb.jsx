import { useEffect, useState } from 'react';
import { PictureOutlined } from '@ant-design/icons';
import { downloadFileAsBlob } from '../../../services/core/fileService';

/** A stored image by its file id, fetched with the user's session (the download URL needs it). */
const FileThumb = ({ fileId, size = 64, alt = '' }) => {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    if (!fileId) return undefined;
    let url = null;
    let live = true;
    downloadFileAsBlob(fileId, { silent: true })
      .then((blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => { if (live) setSrc(null); });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [fileId]);

  const box = { width: size, height: size, objectFit: 'contain', border: '1px solid var(--color-border, #f0f0f0)', borderRadius: 4 };
  if (!fileId || !src) {
    return <span style={{ ...box, display: 'inline-grid', placeItems: 'center', color: '#bfbfbf' }}><PictureOutlined /></span>;
  }
  return <img src={src} alt={alt} style={box} />;
};

export default FileThumb;
