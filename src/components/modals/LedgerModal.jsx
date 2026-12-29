import React from 'react';
import { X, History } from 'lucide-react';

export default function LedgerModal({
  open,
  onClose,
  items,
  filter,
  onFilterChange,
  formatINR,
}) {
  if (!open) return null;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-[#D4AF37]/30 bg-[#101714] p-5 space-y-3 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#F0A818]" />
            <h3 className="text-sm font-extrabold text-white">Transaction History</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/[0.07] flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-1.5">
          {[
            { id: 'all', label: 'All' },
            { id: 'credits', label: 'Credits' },
            { id: 'withdrawals', label: 'Payouts' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onFilterChange(tab.id)}
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                filter === tab.id
                  ? 'bg-[#D4AF37] text-[#17130A]'
                  : 'bg-white/[0.05] text-[#9AA69D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto">
          {items.map((row) => (
            <div
              key={row.id}
              className="rounded-xl border border-white/[0.08] bg-[#090E0C] px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{row.title}</p>
                <p className="text-[10px] text-[#9AA69D] truncate">{row.detail}</p>
              </div>
              <div className="text-right shrink-0">
                <span
                  className={`block font-mono text-xs font-extrabold ${
                    row.isWithdrawal ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {row.isWithdrawal ? '-' : '+'}
                  {formatINR(row.amount, 0)}
                </span>
                <span className="text-[9px] text-[#7D8A81]">{row.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}