import React from 'react';
import { X } from 'lucide-react';

export default function ReturnResultModal({ modal, onClose, formatINR }) {
  if (!modal) return null;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-emerald-400/40 bg-[#101714] p-5 space-y-3 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
          <span className="text-xs font-extrabold text-emerald-300">
            Capital Withdrawal Request Sent
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/[0.07] flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-zinc-200 leading-relaxed">{modal.message}</p>
        <p className="text-[11px] font-mono text-[#E5C158]">
          Card: {modal.cardName} ({formatINR(modal.capital, 0)})
        </p>
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[#E5C158] text-black font-extrabold text-xs"
        >
          Got It
        </button>
      </div>
    </div>
  );
}