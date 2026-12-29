import React from 'react';
import { X, ArrowUpRight, AlertCircle } from 'lucide-react';

export default function CardOrderModal({
  open,
  onClose,
  tiers,
  cartQuantities,
  onUpdateQty,
  utrInput,
  onUtrChange,
  agreedDisclosure,
  onDisclosureChange,
  onSubmit,
  loading,
  error,
  totalAmount,
  totalItems,
  onLaunchUpi,
  onCopyUpi,
  paymentUpi,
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
        className="w-full max-w-sm rounded-2xl border border-[#D4AF37]/35 bg-[#101714] p-5 space-y-3.5 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between border-b border-white/[0.08] pb-3">
          <div>
            <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#E5C158]">
              Card Order • {totalItems} Card(s)
            </span>
            <h3 className="text-sm font-extrabold text-white mt-0.5">
              Total Payable: {formatINR(totalAmount, 0)}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/[0.07] flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
          {tiers.map((t) => {
            const qty = cartQuantities[t.id] || 0;
            return (
              <div
                key={t.id}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                  qty > 0
                    ? 'border-[#D4AF37]/45 bg-[#D4AF37]/[0.08]'
                    : 'border-white/[0.07] bg-[#090E0C]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">
                    {t.name}{' '}
                    <span className="text-[10px] text-zinc-400 font-mono">
                      ({formatINR(t.capital, 0)})
                    </span>
                  </p>
                  <p className="text-[9px] text-emerald-300 font-mono">5% / mo • 180d lock-in</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateQty(t.id, -1)}
                    className="w-6 h-6 rounded-lg bg-white/[0.07] text-white font-bold text-xs flex items-center justify-center active:scale-95"
                  >
                    −
                  </button>
                  <span className="w-5 text-center font-mono text-xs font-extrabold text-white">
                    {qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateQty(t.id, 1)}
                    className="w-6 h-6 rounded-lg bg-[#D4AF37] text-[#17130A] font-black text-xs flex items-center justify-center active:scale-95"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-xl bg-[#090E0C] border border-emerald-400/25 p-3 space-y-2">
          <button
            type="button"
            onClick={onLaunchUpi}
            className="w-full py-2.5 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Pay {formatINR(totalAmount, 0)} with UPI</span>
          </button>
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span className="truncate">
              UPI: <strong className="font-mono text-zinc-200">{paymentUpi}</strong>
            </span>
            <button
              type="button"
              onClick={onCopyUpi}
              className="text-[#E5C158] font-bold hover:underline shrink-0"
            >
              Copy UPI ID
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-[#090E0C] border border-amber-400/30 p-3 space-y-2 text-[10px] text-zinc-300 leading-relaxed">
          <p className="font-bold text-amber-300">
            180-Day Capital Lock-in &amp; Risk Disclosure
          </p>
          <p>
            Card capital remains locked for 180 days from admin activation while 5% monthly
            per-second growth runs; capital carries risk and return is subject to programme terms.
          </p>
          <label className="flex items-center gap-2 pt-1 text-white font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={agreedDisclosure}
              onChange={(e) => onDisclosureChange(e.target.checked)}
              className="accent-[#D4AF37] w-3.5 h-3.5"
            />
            <span>I Agree to the 180-day lock-in &amp; risk disclosure</span>
          </label>
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
              Bank UTR / Transaction Reference
            </label>
            <input
              type="text"
              value={utrInput}
              onChange={(e) => onUtrChange(e.target.value)}
              placeholder="Enter 12-digit UTR after payment"
              required
              minLength={6}
              className="w-full bg-[#090E0C] border border-white/15 focus:border-[#D4AF37] rounded-xl px-3 py-2.5 text-xs text-white font-mono placeholder-zinc-500 focus:outline-none"
            />
          </div>

          {error && (
            <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !agreedDisclosure}
            className="w-full bg-gradient-to-r from-[#F1D77A] via-[#D8B342] to-[#B98513] text-[#17130A] font-extrabold py-2.5 rounded-xl text-xs active:scale-[0.98] transition disabled:opacity-50"
          >
            {loading ? 'Submitting Order...' : 'Submit Card Order'}
          </button>
        </form>
      </div>
    </div>
  );
}