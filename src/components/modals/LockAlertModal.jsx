import React from 'react';
import { X } from 'lucide-react';

export default function LockAlertModal({ modal, onClose, onOpenHelp }) {
  if (!modal) return null;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-amber-400/40 bg-[#101714] p-5 space-y-3.5 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
          <span className="text-xs font-extrabold text-amber-300">
            {modal.cardName} • Lock-in Alert
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/[0.07] flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs font-semibold text-white">{modal.oneLineInfo}</p>
        <p className="text-[11px] text-[#9AA69D]">
          {modal.supportNote}{' '}
          <button
            type="button"
            onClick={onOpenHelp}
            className="text-[#E5C158] font-bold underline"
          >
            Open Help &amp; Support
          </button>
        </p>
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-white text-black font-extrabold text-xs active:scale-95 transition"
        >
          OK
        </button>
      </div>
    </div>
  );
}