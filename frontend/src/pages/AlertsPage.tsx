import React, { useState } from 'react';
import {
  Bell,
  MessageSquare,
  Mail,
  Send,
  Radio,
  CheckCircle2,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { NotificationItem } from '../types';
import { notificationsApi } from '../services/api';

interface AlertsPageProps {
  notifications: NotificationItem[];
  onRefresh: () => void;
  onNotificationAdded?: (notif: NotificationItem) => void;
}

export const AlertsPage: React.FC<AlertsPageProps> = ({ notifications, onRefresh, onNotificationAdded }) => {
  const [recipient, setRecipient] = useState('');
  const [notificationType, setNotificationType] = useState<'SMS' | 'NTFY' | 'EMAIL' | 'BROWSER'>('SMS');
  const [title, setTitle] = useState('ROADGUARD AI ALERT');
  const [message, setMessage] = useState(
    'ROADGUARD AI EMERGENCY ALERT\n\nAccident detected.\nIncident ID: RG-2026-001\nSeverity: Critical\nLocation: Western Express Highway, Andheri East\nAI confidence: 94.2%\n\nPlease accept or reject this emergency request.'
  );
  const [isSending, setIsSending] = useState(false);

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSending(true);
    try {
      const res = await notificationsApi.sendTest({
        recipient,
        notification_type: notificationType,
        title,
        message,
      });
      if (onNotificationAdded && res.data) {
        onNotificationAdded(res.data);
      } else {
        onRefresh();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-500" />
            Emergency Alert Center & Notification Dispatch Logs
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Real SMS via Traccar Android Gateway (SIM), free ntfy.sh mobile push, email & browser broadcast feeds
          </p>
        </div>
        {import.meta.env.VITE_NTFY_TOPIC && (
          <a
            href={`https://ntfy.sh/${import.meta.env.VITE_NTFY_TOPIC}`}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-mono bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 px-3 py-1.5 rounded-xl transition-colors"
          >
            Live Mobile Channel: ntfy.sh/{import.meta.env.VITE_NTFY_TOPIC} ↗
          </a>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Alerts Log Stream (2 Cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-200">Broadcast History ({notifications.length} logs)</h3>
            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
              REAL-TIME LOGS
            </span>
          </div>

          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-4 shadow-xl space-y-2 hover:border-slate-600 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                        n.notification_type === 'SMS'
                          ? 'bg-blue-500/20 text-blue-400 border-blue-500/30'
                          : n.notification_type === 'EMAIL'
                          ? 'bg-purple-500/20 text-purple-400 border-purple-500/30'
                          : 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                      }`}
                    >
                      {n.notification_type}
                    </span>
                    <span className="font-semibold text-xs text-slate-200">{n.title}</span>
                  </div>

                  <span
                    className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded ${
                      n.status === 'SENT'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : n.status === 'FAILED'
                        ? 'bg-red-500/20 text-red-400'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {n.status === 'SIMULATED' ? 'SIMULATED DEMO' : n.status}
                  </span>
                </div>

                <p className="text-xs font-mono text-slate-300 whitespace-pre-line bg-[#0b1120] p-3 rounded-xl border border-[#1f2d4a] leading-relaxed">
                  {n.message}
                </p>

                {n.error_message && (
                  <p className="text-[11px] font-mono text-red-400 bg-red-500/10 border border-red-500/30 px-3 py-1.5 rounded-lg">
                    Error: {n.error_message}
                  </p>
                )}

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <span>To: <strong>{n.recipient}</strong></span>
                  <span>{new Date(n.created_at).toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Test Notification Composer */}
        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl space-y-4 h-fit">
          <div className="border-b border-[#1f2d4a] pb-3">
            <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
              <Send className="w-4 h-4 text-blue-400" />
              Dispatch Test Emergency Alert
            </h3>
            <p className="text-[11px] text-slate-400">Trigger test notification into live system</p>
          </div>

          <form onSubmit={handleSendTest} className="space-y-3">
            <div>
              <label className="text-xs text-slate-300 block mb-1">Notification Channel</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['SMS', 'NTFY', 'EMAIL', 'BROWSER'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setNotificationType(ch)}
                    className={`py-1.5 rounded-xl text-[11px] font-semibold transition-colors border ${
                      notificationType === ch
                        ? 'bg-blue-600/30 border-blue-500 text-white'
                        : 'bg-[#0b1120] border-[#1f2d4a] text-slate-400'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            {notificationType !== 'NTFY' && notificationType !== 'BROWSER' && (
              <div>
                <label className="text-xs text-slate-300 block mb-1">
                  Recipient {notificationType === 'SMS' && <span className="text-[10px] text-slate-400">(blank = send via ntfy.sh)</span>}
                </label>
                <input
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  className="w-full bg-[#0b1120] border border-[#1f2d4a] rounded-xl px-3 py-2 text-xs text-white"
                  placeholder={notificationType === 'SMS' ? '+91XXXXXXXXXX (leave blank for ntfy.sh)' : 'dispatch@roadguard.ai'}
                />
              </div>
            )}

            <div>
              <label className="text-xs text-slate-300 block mb-1">Alert Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-[#0b1120] border border-[#1f2d4a] rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">Message Body</label>
              <textarea
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full bg-[#0b1120] border border-[#1f2d4a] rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={isSending}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-2.5 rounded-xl text-xs shadow-md transition-colors flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              {isSending ? 'Sending...' : 'Transmit Emergency Alert'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
