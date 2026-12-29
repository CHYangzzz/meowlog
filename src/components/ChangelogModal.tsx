import React from 'react';
import { Bell, Sparkles, X } from 'lucide-react';
import { APP_VERSION, CHANGELOG } from '../lib/changelog';

interface ChangelogModalProps {
  open: boolean;
  isFirstSeen?: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotification: () => void;
  onClose: () => void;
}

export const ChangelogModal: React.FC<ChangelogModalProps> = ({
  open,
  isFirstSeen,
  notificationPermission,
  onRequestNotification,
  onClose,
}) => {
  if (!open) return null;

  const latest = CHANGELOG[0];
  const history = CHANGELOG.slice(1);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px]">
      <div className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-stone-100">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-bold text-stone-900">
                  {isFirstSeen ? '发现新版本更新' : '版本更新公告'}
                </h2>
                <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-bold text-white">
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-[11px] text-stone-400">杨旺旺の喵 · {latest.date}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-stone-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 最新版本亮点 */}
        <div className="mt-4 rounded-2xl bg-orange-50/70 border border-orange-100 p-3.5">
          <div className="text-sm font-bold text-stone-900">{latest.title}</div>
          <ul className="mt-2 space-y-2">
            {latest.highlights.map((item, idx) => (
              <li key={idx} className="text-xs leading-relaxed text-stone-700">
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* 系统通知提醒引导 */}
        {notificationPermission === 'default' && (
          <button
            type="button"
            onClick={onRequestNotification}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-sky-200 bg-sky-50 py-2.5 text-xs font-semibold text-sky-700 active:scale-[0.98]"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>开启更新与驱虫到期通知提醒</span>
          </button>
        )}

        {/* 历史版本 */}
        {history.length > 0 && (
          <div className="mt-4 space-y-2.5">
            <div className="text-xs font-bold text-stone-400">历史更新</div>
            {history.map((rel) => (
              <div
                key={rel.version}
                className="rounded-2xl bg-stone-50 border border-stone-100 p-3"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700">
                  <span>
                    v{rel.version} · {rel.title}
                  </span>
                  <span className="text-[10px] font-normal text-stone-400">{rel.date}</span>
                </div>
                <ul className="mt-1.5 space-y-1">
                  {rel.highlights.map((h, i) => (
                    <li key={i} className="text-[11px] text-stone-500">
                      {h}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-2xl bg-stone-900 py-3 text-sm font-bold text-white active:scale-[0.98]"
        >
          知道了，开始记录 🐾
        </button>
      </div>
    </div>
  );
};
