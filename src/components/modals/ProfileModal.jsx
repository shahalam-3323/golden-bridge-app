import React from 'react';
import { X, UserCheck, ArrowUpRight, LogOut, LifeBuoy } from 'lucide-react';

export default function ProfileModal({
  open,
  onClose,
  handleTag,
  withdrawableBalance,
  formatINR,
  profileNameInput,
  onNameChange,
  profilePhoneInput,
  onPhoneChange,
  profileUpiInput,
  onUpiChange,
  profileSaving,
  onSave,
  onRedeemClick,
  onLogout,
}) {
  if (!open) return null;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-[#D4AF37]/30 bg-[#101714] p-5 space-y-3.5 shadow-2xl max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#F0A818]" />
            <div>
              <h3 className="text-sm font-extrabold text-white">Your Profile</h3>
              <p className="text-[10px] font-mono text-[#9AA69D]">{handleTag}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/[0.07] flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-emerald-400/30 bg-gradient-to-br from-[#12241B] to-[#0D1411] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              Withdrawable Growth &amp; Bonus
            </span>
            <span className="text-[10px] font-mono text-[#9AA69D]">Min ₹100</span>
          </div>
          <p className="text-xl font-black font-mono text-white">
            {formatINR(withdrawableBalance, 2)}
          </p>

          <button
            type="button"
            onClick={onRedeemClick}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F1D77A] via-[#D8B342] to-[#B98513] text-[#17130A] font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Redeem &amp; Support</span>
            <LifeBuoy className="w-3.5 h-3.5 ml-0.5" />
          </button>
        </div>

        <form onSubmit={onSave} className="space-y-2">
          <input
            type="text"
            value={profileNameInput}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="Full Name"
            className="w-full bg-[#090E0C] border border-white/10 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-xs text-white outline-none"
          />
          <input
            type="tel"
            value={profilePhoneInput}
            onChange={(e) => onPhoneChange(e.target.value)}
            placeholder="10-digit mobile number"
            className="w-full bg-[#090E0C] border border-white/10 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
          />
          <input
            type="text"
            value={profileUpiInput}
            onChange={(e) => onUpiChange(e.target.value)}
            placeholder="Default Payout UPI ID (e.g. name@upi)"
            className="w-full bg-[#090E0C] border border-white/10 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
          />
          <button
            type="submit"
            disabled={profileSaving}
            className="w-full py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-xs font-extrabold text-white transition"
          >
            {profileSaving ? 'Saving...' : 'Save Profile Details'}
          </button>
        </form>

        <button
          type="button"
          onClick={onLogout}
          className="w-full py-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-300 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}