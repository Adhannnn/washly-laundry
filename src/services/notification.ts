export type NotificationType = 'success' | 'error' | 'info';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message?: string;
  duration?: number;
}

type Listener = (notification: AppNotification) => void;
const listeners = new Set<Listener>();

export const notify = (
  type: NotificationType,
  title: string,
  message?: string,
  duration = 4500
) => {
  const item: AppNotification = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    title,
    message,
    duration,
  };
  listeners.forEach((listener) => {
    try {
      listener(item);
    } catch (err) {
      console.error('[Notification Listener Error]:', err);
    }
  });
};

export const subscribeNotification = (listener: Listener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
