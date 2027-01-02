import { useEffect } from 'react';
import { App } from 'antd';

/**
 * Global message bridge for non-component contexts (axiosInstance interceptors, services).
 *
 * Mounted once at the App root. Non-component code calls `emitMessage(type, content)`
 * which dispatches here and uses the App.useApp() message API so messages respect
 * the active Ant Design theme context.
 *
 * Usage outside components:
 *   import { emitMessage } from '../components/GlobalMessageEmitter';
 *   emitMessage('error', 'Something went wrong');
 *   emitMessage('warning', 'You are offline');
 */

const listeners = new Set();

export const emitMessage = (type, content) => {
  listeners.forEach((fn) => fn(type, content));
};

/**
 * The same message twice is one message.
 *
 * <p>A screen that loads two things from one server raises the same failure twice, and the
 * second toast tells nobody anything the first did not - the attendance grid stacked two
 * identical "No endpoint GET /api/v1/hr/attendance/rows" on top of each other. Ant Design
 * replaces a message that carries a key it is already showing, so keying on the text itself
 * collapses a repeat onto the one already up and restarts its timer.</p>
 */
const keyOf = (type, content) => `${type}|${typeof content === 'string' ? content : ''}`;

const GlobalMessageEmitter = () => {
  const { message } = App.useApp();

  useEffect(() => {
    const handler = (type, content) => {
      message[type]?.({ content, key: keyOf(type, content) });
    };
    listeners.add(handler);
    return () => listeners.delete(handler);
  }, [message]);

  return null;
};

export default GlobalMessageEmitter;
