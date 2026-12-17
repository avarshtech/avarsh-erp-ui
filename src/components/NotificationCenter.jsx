import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Badge, Drawer, Popover, Segmented, Button, Space, Spin, Typography, App as AntdApp } from 'antd';
import { BellOutlined, CheckOutlined, DeleteOutlined } from '@ant-design/icons';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import useResponsive from '../hooks/useResponsive';
import SwipeableNotificationItem from './SwipeableNotificationItem';
import {
  FILTER, notificationFilters, categoryOf, filterRows,
} from './notificationFilters';
import {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAsUnread,
  markAllAsRead,
  deleteNotification,
  deleteAllRead,
} from '../services/core/notificationService';
import { getAccessToken } from '../services/auth/sessionStore';

const { Text } = Typography;

/** How often the unread count is re-read while the window is in view. */
const COUNT_REFRESH_MS = 2 * 60 * 1000;
/** How long a swiped-away notification can be brought back before it is deleted. */
const UNDO_MS = 5000;

const NotificationCenter = () => {
  const navigate = useNavigate();
  const { isMobileOrTablet, isMobile } = useResponsive();
  const { message } = AntdApp.useApp();

  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState(FILTER.ALL);
  // Approvals and Export (the Export Docs category) load their category's rows from the server; All and
  // Unread the newest of all
  const category = categoryOf(filter);

  /*
   * The 50 newest rows, of a category or of all.
   *
   * Neither of these sets state: they return data, and every setState below happens
   * in a promise callback or a user event. An effect that calls a state-setting
   * function synchronously re-renders before it has anything new to show.
   */
  const fetchRows = useCallback(async (which) => {
    let rows = [];
    try {
      const data = await getNotifications(0, 50, which ? { category: which } : {});
      rows = data.content || data || [];
    } catch {
      // API not ready
    }
    // Newest first
    return [...rows].sort(
      (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
    );
  }, []);

  // Resolves to the count, or null when it could not be read (logged out, offline, API
  // down), in which case the badge keeps what it showed.
  const fetchCount = useCallback(async () => {
    if (!getAccessToken()) return null; // Skip if logged out
    try {
      const data = await getUnreadCount({ silent: true });
      return typeof data === 'number' ? data : data.count || 0;
    } catch {
      return null;
    }
  }, []);

  // The unread count is read on load, whenever the window comes back into view, every
  // couple of minutes while it is in view, and each time the panel opens. Push only adds to
  // it, so without push (no permission, or a browser without it) a count read once per
  // session never showed anything new.
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      fetchCount().then((n) => { if (alive && n != null) setUnreadCount(n); });
    };
    refresh();
    const timer = setInterval(refresh, COUNT_REFRESH_MS);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [fetchCount]);

  // A system notification the user clicked opens its page with ?notificationId= (sw.js), and
  // is marked read here, where the token is. Not toasted when it fails: the user only opened
  // a page. The id then leaves the address, from the route as it is by then, so that the
  // page's own clean-up of its parameters (e.g. viewId, action) is not undone.
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedId = searchParams.get('notificationId');
  const latestRoute = useRef(null);
  useEffect(() => {
    latestRoute.current = { searchParams, setSearchParams, state: location.state };
  });
  const linksRead = useRef(new Set());
  useEffect(() => {
    if (!linkedId || linksRead.current.has(linkedId)) return;
    linksRead.current.add(linkedId);
    markAsRead(linkedId, { silent: true })
      .then(() => {
        setNotifications((prev) => prev.map((n) => (String(n.id) === linkedId ? { ...n, isRead: true } : n)));
        return fetchCount();
      })
      .then((n) => { if (n != null) setUnreadCount(n); })
      .catch(() => {})
      .finally(() => {
        const route = latestRoute.current;
        if (route?.searchParams.get('notificationId') !== linkedId) return;
        const next = new URLSearchParams(route.searchParams);
        next.delete('notificationId');
        route.setSearchParams(next, { replace: true, state: route.state });
      });
  }, [linkedId, fetchCount]);

  // Listen for push notifications received while app is in foreground
  // (SW forwards them via postMessage instead of showing a system notification)
  useEffect(() => {
    const handler = (event) => {
      if (event.data?.type === 'PUSH_RECEIVED') {
        // Increment count locally — no API call needed since the push IS the new notification
        setUnreadCount((prev) => prev + 1);
        if (open) fetchRows(category).then(setNotifications);
      }
    };
    navigator.serviceWorker?.addEventListener('message', handler);
    return () => navigator.serviceWorker?.removeEventListener('message', handler);
  }, [open, category, fetchRows]);

  // Fetch notifications when the panel opens, or a filter asks for another category. The
  // spinner is raised by the click that opened it or picked the filter, a user event rather
  // than a render.
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    fetchRows(category)
      .then((rows) => { if (alive) { setNotifications(rows); setLoading(false); } })
      .catch(() => { if (alive) setLoading(false); });
    fetchCount().then((n) => { if (alive && n != null) setUnreadCount(n); });
    return () => { alive = false; };
  }, [open, category, fetchRows, fetchCount]);

  /** Opening the panel starts a load; closing it does not. */
  const toggleOpen = useCallback((next) => {
    if (next) setLoading(true);
    setOpen(next);
  }, []);

  /** A filter of another category starts a load; between All and Unread the rows loaded serve both. */
  const changeFilter = useCallback((next) => {
    if (categoryOf(next) !== category) setLoading(true);
    setFilter(next);
  }, [category]);

  // Rows swiped away wait here for UNDO_MS before the delete is sent.
  const [hiddenIds, setHiddenIds] = useState(() => new Set());
  const pendingDeletes = useRef(new Map());
  useEffect(() => {
    const timers = pendingDeletes.current;
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, []);

  const visibleNotifications = useMemo(
    () => (hiddenIds.size ? notifications.filter((n) => !hiddenIds.has(n.id)) : notifications),
    [notifications, hiddenIds],
  );
  const filteredNotifications = useMemo(() => filterRows(visibleNotifications, filter), [visibleNotifications, filter]);
  // 'Mark all read' follows the rows on screen as well as the count, so an unread row is
  // never shown beside a disabled button.
  const hasUnread = unreadCount > 0 || visibleNotifications.some((n) => !n.isRead);

  const handleMarkAsRead = useCallback(async (id) => {
    try {
      await markAsRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      message.error('Failed to mark as read');
    }
  }, [message]);

  const handleMarkAsUnread = useCallback(async (id) => {
    try {
      await markAsUnread(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: false } : n)));
      setUnreadCount((prev) => prev + 1);
    } catch {
      message.error('Failed to mark as unread');
    }
  }, [message]);

  const handleDelete = useCallback(async (id) => {
    try {
      const wasUnread = notifications.find((n) => n.id === id && !n.isRead);
      await deleteNotification(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      if (wasUnread) setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      message.error('Failed to delete notification');
    }
  }, [notifications, message]);

  const unhide = useCallback((id) => {
    setHiddenIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  /**
   * A swipe to the left: the row disappears at once and a toast offers Undo; the delete is
   * sent only when the toast runs out. A vertical scroll that started on a row could once
   * delete it outright.
   */
  const handleSwipeDelete = useCallback((id) => {
    if (pendingDeletes.current.has(id)) return;
    const key = `notification-undo-${id}`;
    setHiddenIds((prev) => new Set(prev).add(id));
    const timer = setTimeout(async () => {
      pendingDeletes.current.delete(id);
      message.destroy(key);
      await handleDelete(id);
      unhide(id);
    }, UNDO_MS);
    pendingDeletes.current.set(id, timer);
    const undo = () => {
      clearTimeout(pendingDeletes.current.get(id));
      pendingDeletes.current.delete(id);
      message.destroy(key);
      unhide(id);
    };
    message.open({
      key,
      type: 'info',
      duration: UNDO_MS / 1000,
      content: (
        <span>
          Notification deleted
          <Button type="link" size="small" onClick={undo}>Undo</Button>
        </span>
      ),
    });
  }, [handleDelete, message, unhide]);

  const handleMarkAllAsRead = useCallback(async () => {
    try {
      await markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      message.error('Failed to mark all as read');
    }
  }, [message]);

  const handleClearRead = useCallback(async () => {
    try {
      await deleteAllRead();
      setNotifications((prev) => prev.filter((n) => !n.isRead));
    } catch {
      message.error('Failed to clear notifications');
    }
  }, [message]);

  const handleClick = useCallback((notification) => {
    if (!notification.isRead) {
      handleMarkAsRead(notification.id);
    }
    if (notification.actionUrl) {
      navigate(notification.actionUrl);
      setOpen(false);
    }
  }, [navigate, handleMarkAsRead]);

  const handleAction = useCallback((notification, actionKey) => {
    if (!notification.isRead) {
      handleMarkAsRead(notification.id);
    }
    if (notification.actionUrl) {
      const separator = notification.actionUrl.includes('?') ? '&' : '?';
      navigate(`${notification.actionUrl}${separator}action=${actionKey}`);
      setOpen(false);
    }
  }, [navigate, handleMarkAsRead]);

  const panelContent = (
    <div style={{ width: isMobileOrTablet ? '100%' : 400, maxHeight: isMobileOrTablet ? '100%' : 520 }}>
      {/* Header */}
      <div className="notification-panel-header">
        <span className="notification-panel-header__title">
          Notifications {unreadCount > 0 && <Badge count={unreadCount} size="small" style={{ marginLeft: 6 }} />}
        </span>
        <Space size={4}>
          <Button type="text" size="small" icon={<CheckOutlined />} onClick={handleMarkAllAsRead} disabled={!hasUnread}>
            Mark all read
          </Button>
        </Space>
      </div>

      {/* Filter tabs */}
      <div style={{ padding: '8px 16px' }}>
        <Segmented
          className="notification-panel-tabs"
          value={filter}
          onChange={changeFilter}
          options={notificationFilters()}
          block
          size="small"
        />
      </div>

      {/* Notification list */}
      <div style={{ overflowY: 'auto', maxHeight: isMobileOrTablet ? 'calc(100vh - 180px)' : 360 }}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
            <Spin />
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="notification-panel-empty">
            <BellOutlined />
            <Text type="secondary">No {filter === FILTER.ALL ? '' : filter.toLowerCase()} notifications</Text>
          </div>
        ) : (
          filteredNotifications.map((notification) => (
            <SwipeableNotificationItem
              key={notification.id}
              notification={notification}
              onDelete={handleSwipeDelete}
              onMarkRead={handleMarkAsRead}
              onMarkUnread={handleMarkAsUnread}
              onClick={handleClick}
              onAction={handleAction}
              isMobileOrTablet={isMobileOrTablet}
            />
          ))
        )}
      </div>

      {/* Footer */}
      {visibleNotifications.length > 0 && (
        <div className="notification-panel-footer">
          <Text type="secondary" style={{ fontSize: 12 }}>
            {visibleNotifications.length} notification{visibleNotifications.length !== 1 ? 's' : ''}
          </Text>
          <Button type="link" size="small" icon={<DeleteOutlined />} onClick={handleClearRead} danger>
            Clear read
          </Button>
        </div>
      )}
    </div>
  );

  const bellButton = (
    <button className="toolbar-icon-btn" onClick={() => toggleOpen(!open)}>
      <Badge
        count={unreadCount}
        size="small"
        offset={[-2, 2]}
        style={{
          background: 'var(--notification-badge-bg)',
          boxShadow: 'var(--notification-badge-shadow)',
          fontSize: 10,
          minWidth: 18,
          height: 18,
        }}
      >
        <BellOutlined style={{ fontSize: 20 }} />
      </Badge>
    </button>
  );

  // Mobile/Tablet: Drawer
  if (isMobileOrTablet) {
    return (
      <>
        {bellButton}
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          placement="right"
          size={isMobile ? '100%' : 400}
          closable
          title={null}
          styles={{ body: { padding: 0 } }}
        >
          {panelContent}
        </Drawer>
      </>
    );
  }

  // Desktop: Popover
  return (
    <Popover
      open={open}
      onOpenChange={toggleOpen}
      content={panelContent}
      trigger="click"
      placement="bottomRight"
      arrow={false}
      styles={{ root: { padding: 0 }, container: { padding: 0, borderRadius: 12, overflow: 'hidden' } }}
    >
      {bellButton}
    </Popover>
  );
};

export default NotificationCenter;
