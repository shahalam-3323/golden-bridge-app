import React from 'react';
import { X, ShieldCheck } from 'lucide-react';

export default function RulesModal({ open, onClose }) {
  if (!open) return null;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-[#D4AF37]/35 bg-[#101714] p-5 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-2 border-b border-white/[0.08] pb-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#F0A818]">
              <ShieldCheck className="w-3 h-3" /> VYOM Rules
            </span>
            <h3 className="mt-1 text-sm font-extrabold text-white">
              180-Day Lock-in &amp; 5% Monthly Growth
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
        <div className="rounded-xl bg-[#090E0C] border border-white/[0.08] p-3.5 space-y-1.5 text-[11px] text-zinc-300">
          <p>• Cards: Starter (₹2,000), Growth (₹5,000), Elite (₹10,000), Prime (₹50,000), Signature (₹1,00,000).</p>
          <p>• Every card gives 5% monthly per-second growth from activation and has a 180-day capital lock-in.</p>
          <p>• Growth &amp; approved referral bonus (₹200 L1 / ₹50 L2) can be withdrawn (min ₹100).</p>
        </div>
      </div>
    </div>
  );
}