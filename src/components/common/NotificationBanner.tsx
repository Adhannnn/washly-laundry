import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import {
  AppNotification,
  subscribeNotification,
} from '../../services/notification';

export const NotificationBanner: React.FC = () => {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  useEffect(() => {
    const unsubscribe = subscribeNotification((item) => {
      setNotifications((prev) => [...prev, item]);

      if (item.duration && item.duration > 0) {
        setTimeout(() => {
          setNotifications((current) => current.filter((n) => n.id !== item.id));
        }, item.duration);
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const handleDismiss = (id: string) => {
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  };

  if (notifications.length === 0) return null;

  return (
    <aside
      aria-label="Notifikasi Sistem"
      className="fixed top-4 right-4 z-[9999] flex flex-col gap-2.5 max-w-sm sm:max-w-md w-[calc(100vw-2rem)] pointer-events-none"
    >
      {notifications.map((item) => {
        const isError = item.type === 'error';
        const isSuccess = item.type === 'success';

        const borderColor = isError
          ? 'border-rose-500/50 shadow-rose-950/30'
          : isSuccess
          ? 'border-emerald-500/50 shadow-emerald-950/30'
          : 'border-cyan-500/50 shadow-cyan-950/30';

        const accentBarColor = isError
          ? 'bg-rose-500'
          : isSuccess
          ? 'bg-emerald-500'
          : 'bg-cyan-500';

        return (
          <div
            key={item.id}
            role={isError ? 'alert' : 'status'}
            aria-live={isError ? 'assertive' : 'polite'}
            className={`pointer-events-auto relative overflow-hidden rounded-xl border bg-slate-900/95 p-3.5 backdrop-blur-md shadow-2xl transition-all duration-300 animate-in fade-in slide-in-from-top-3 ${borderColor}`}
          >
            {/* Left accent color bar */}
            <div
              className={`absolute left-0 top-0 bottom-0 w-1 ${accentBarColor}`}
            />

            <div className="flex items-start gap-3 pl-1.5">
              <div className="mt-0.5 shrink-0">
                {isSuccess && (
                  <CheckCircle2
                    className="w-5 h-5 text-emerald-400"
                    aria-hidden="true"
                  />
                )}
                {isError && (
                  <AlertCircle
                    className="w-5 h-5 text-rose-400"
                    aria-hidden="true"
                  />
                )}
                {!isSuccess && !isError && (
                  <Info className="w-5 h-5 text-cyan-400" aria-hidden="true" />
                )}
              </div>

              <div className="flex-1 min-w-0 pr-1">
                <h4 className="text-sm font-semibold text-white tracking-tight leading-snug">
                  {item.title}
                </h4>
                {item.message && (
                  <p className="mt-1 text-xs text-slate-300 leading-relaxed break-words font-normal">
                    {item.message}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleDismiss(item.id)}
                className="shrink-0 rounded-lg p-1 text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                aria-label="Tutup notifikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </aside>
  );
};
