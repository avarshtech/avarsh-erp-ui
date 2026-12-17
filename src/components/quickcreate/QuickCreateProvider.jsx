import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import QuickCreateDrawer from './QuickCreateDrawer';

const QuickCreateContext = createContext(null);

/**
 * Lets any control on the page — a grid picker, the tech pack review, the Help Genie — open the
 * "create it here" drawer for a missing master and get the saved record back:
 *
 *   const { open } = useQuickCreate();
 *   open('item', { prefill: { text: 'rib 1x1 black', category: 'Fabric' }, onCreated: (variant) => … });
 */
export function QuickCreateProvider({ children }) {
  const [request, setRequest] = useState(null);
  const lastId = useRef(0);

  const open = useCallback((type, options = {}) => setRequest({ type, ...options, id: ++lastId.current }), []);
  const close = useCallback(() => setRequest(null), []);
  // Bound to the request whose form is on screen. A save that returns after the user closed
  // that drawer (or opened another) still hands its record to its own caller, but closes only
  // its own drawer: before, it shut whatever drawer was open by then.
  const done = useMemo(() => {
    const finished = request;
    return (record, extra) => {
      finished?.onCreated?.(record, extra);
      setRequest((current) => (current && current.id === finished?.id ? null : current));
    };
  }, [request]);

  const value = useMemo(() => ({ open }), [open]);

  return (
    <QuickCreateContext.Provider value={value}>
      {children}
      <QuickCreateDrawer request={request} onClose={close} onDone={done} />
    </QuickCreateContext.Provider>
  );
}

const NOOP = { open: () => {} };
// eslint-disable-next-line react-refresh/only-export-components
export const useQuickCreate = () => useContext(QuickCreateContext) ?? NOOP;
