import React from 'react';
import { X } from 'lucide-react';

export default function NotificationsModal({ open, onClose, notifications }) {
  if (!open) return null;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-emerald-400/35 bg-[#101714] p-5 space-y-3 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
          <h3 className="text-sm font-extrabold text-white">Notifications</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/[0.07] flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2.5 max-h-80 overflow-y-auto">
          {notifications.map((n, idx) => (
            <div
              key={n.id || idx}
              className="rounded-xl bg-[#090E0C] border border-white/[0.08] p-3 space-y-1"
            >
              <p className="text-xs font-bold text-white">{n.title}</p>
              <p className="text-[11px] text-[#A6B0AA]">{n.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}