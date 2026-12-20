import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getTemplateComponents } from '../../../services/bom/bomService';

/**
 * The generic BOM template's components, read once the form needs them (`active`), and whether
 * the panel shows only the pending ones: on when the page was opened from the pending alert
 * (`?pending=1`).
 */
const useBomTemplate = (active) => {
  const [searchParams] = useSearchParams();
  const [components, setComponents] = useState([]);
  const [pendingOnly, setPendingOnly] = useState(searchParams.get('pending') === '1');
  const loaded = components.length > 0;

  useEffect(() => {
    if (!active || loaded) return undefined;
    let live = true;
    // A failed read shows the API's own toast; the form still works without the template
    getTemplateComponents()
      .then((list) => { if (live) setComponents(Array.isArray(list) ? list : []); })
      .catch(() => {});
    return () => { live = false; };
  }, [active, loaded]);

  return { components, pendingOnly, setPendingOnly };
};

export default useBomTemplate;
