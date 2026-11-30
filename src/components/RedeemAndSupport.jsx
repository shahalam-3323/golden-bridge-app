import React, { useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  LifeBuoy,
  Send,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import { useAuth, calculateUnlockedCardProfit } from '../context/AuthContext';

const formatINR = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const SUPPORT_FAQS = [
  {
    q: 'How long does Card Activation take after UPI payment?',
    a: 'Every card purchase undergoes manual bank UTR verification. Activation completes within 2 to 48 hours.',
  },
  {
    q: 'What is the minimum withdrawal amount and payout time?',
    a: 'You can withdraw starting from ₹100 with zero deductions (100% full payout). Bank audit & transfer takes 2 to 72 hours.',
  },
  {
    q: 'When does my Capital Card profit unlock for withdrawal?',
    a: 'Each Capital Card has a 30-day (1-month) lock-in period from its activation date. Once 30 days complete, accrued growth unlocks automatically for withdrawal.',
  },
];

export default function RedeemAndSupport({ onBack }) {
  const { userData, requestWithdrawal, submitSupportTicket, MIN_WITHDRAWAL_AMOUNT } = useAuth();
  const minRedeem = MIN_WITHDRAWAL_AMOUNT || 100;

  // Sub-view toggle: 'redeem' | 'support'
  const [section, setSection] = useState('redeem');

  // Redeem states
  const [payoutMethod, setPayoutMethod] = useState('upi');
  const [amount, setAmount] = useState('');
  const [destination, setDestination] = useState(userData?.upiId || '');
  const [redeemLoading, setRedeemLoading] = useState(false);
  const [redeemError, setRedeemError] = useState('');
  const [submittedRedeem, setSubmittedRedeem] = useState(null);

  // Support / Complaint states
  const [category, setCategory] = useState('Withdrawal / Payout');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [ticketLoading, setTicketLoading] = useState(false);
  const [ticketError, setTicketError] = useState('');
  const [ticketSuccess, setTicketSuccess] = useState('');
  const [openFaqIdx, setOpenFaqIdx] = useState(0);

  const pendingRedeems = Array.isArray(userData?.pendingRedeems)
    ? userData.pendingRedeems.filter((r) => r?.status === 'pending')
    : [];

  const lockedPending = pendingRedeems.reduce(
    (sum, r) => sum + (Number(r?.amount ?? r?.grossAmount) || 0),
    0
  );

  const referralAndSettled = Number(userData?.availableFund ?? 0);
  const maturedCardProfit = calculateUnlockedCardProfit(userData);
  const alreadyRedeemed = Number(userData?.redeemedGross ?? 0);

  const withdrawableBalance = Math.max(
    0,
    Number((referralAndSettled + maturedCardProfit - alreadyRedeemed - lockedPending).toFixed(2))
  );

  const handleRedeemSubmit = async (e) => {
    e.preventDefault();
    setRedeemError('');
    const num = Number(amount);

    if (!Number.isFinite(num) || num < minRedeem) {
      setRedeemError(`Minimum withdrawal amount is ₹${minRedeem}.`);
      return;
    }
    if (num > withdrawableBalance) {
      setRedeemError(`Amount exceeds your unlocked withdrawable balance (${formatINR(withdrawableBalance)}).`);
      return;
    }

    setRedeemLoading(true);
    const res = await requestWithdrawal(num, destination, payoutMethod);
    setRedeemLoading(false);

    if (res?.error) {
      setRedeemError(res.error);
      return;
    }

    setSubmittedRedeem(res.request);
    setAmount('');
  };

  const handleTicketSubmit = async (e) => {
    e.preventDefault();
    setTicketError('');
    setTicketSuccess('');

    setTicketLoading(true);
    const res = await submitSupportTicket({ category, subject, message });
    setTicketLoading(false);

    if (res?.error) {
      setTicketError(res.error);
      return;
    }

    setTicketSuccess(`Ticket #${res.ticket.ticketId} submitted! Our team will respond shortly.`);
    setSubject('');
    setMessage('');
  };

  const ticketsList = Array.isArray(userData?.supportTickets) ? userData.supportTickets : [];

  return (
    <div className="space-y-3 text-white">
      {/* Top Switcher Bar */}
      <div className="flex items-center justify-between gap-2">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-bold text-[#E5C158] hover:underline"
          >
            ← Back to Profile
          </button>
        )}
        <div className="flex gap-1.5 bg-[#090E0C] p-1 rounded-xl border border-white/[0.08] ml-auto">
          <button
            type="button"
            onClick={() => setSection('redeem')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
              section === 'redeem'
                ? 'bg-gradient-to-r from-[#F1D77A] to-[#D8B342] text-[#17130A]'
                : 'text-[#9AA69D] hover:text-white'
            }`}
          >
            Redeem
          </button>
          <button
            type="button"
            onClick={() => setSection('support')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
              section === 'support'
                ? 'bg-gradient-to-r from-[#F1D77A] to-[#D8B342] text-[#17130A]'
                : 'text-[#9AA69D] hover:text-white'
            }`}
          >
            Help &amp; Complaint
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SECTION A: INLINE SINGLE-PAGE REDEEM VIEW                         */}
      {/* ================================================================= */}
      {section === 'redeem' && (
        <div className="space-y-3">
          {/* Unlocked Withdrawable Balance Card */}
          <div className="rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-[#12241B] to-[#0D1411] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Unlocked Withdrawable Balance
              </span>
              <span className="text-[10px] font-mono text-[#9AA69D]">
                Min ₹{minRedeem} • 100% Full Payout
              </span>
            </div>
            <p className="text-2xl font-black font-mono text-white mt-1 tabular-nums">
              {formatINR(withdrawableBalance)}
            </p>
            <p className="text-[10px] text-[#9AA69D] mt-1">
              Includes referral rewards + matured 30-day card profit. Zero deductions.
            </p>
          </div>

          {/* Inline Congratulation + Pending Status View (After Submit) */}
          {submittedRedeem ? (
            <div className="rounded-2xl border border-[#D4AF37]/45 bg-[#101714] p-5 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center mx-auto text-emerald-300">
                <CheckCircle2 className="w-6 h-6" />
              </div>

              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-[10px] font-extrabold text-amber-300 uppercase">
                  <Clock className="w-3 h-3" /> Pending Bank Settlement
                </span>
                <h4 className="text-base font-extrabold text-white mt-2">
                  Congratulations! Withdrawal Request Submitted
                </h4>
                <p className="text-xs text-[#A6B0AA] mt-1 leading-relaxed">
                  Your full payout request of{' '}
                  <strong className="text-emerald-300 font-mono">
                    {formatINR(submittedRedeem.amount)}
                  </strong>{' '}
                  to <strong className="text-white font-mono">{submittedRedeem.destinationUpi}</strong>{' '}
                  has been sent to the audit desk (Ref #{submittedRedeem.id}).
                </p>
              </div>

              <div className="rounded-xl bg-[#090E0C] border border-amber-400/25 p-3 text-[11px] text-amber-200/90 leading-relaxed">
                <strong>Processing Timeline:</strong> Bank audit and transfer take{' '}
                <strong className="text-white">2 hours to 72 hours</strong>. Once settled, your Bank
                UTR will appear automatically in your Ledger.
              </div>

              <button
                type="button"
                onClick={() => setSubmittedRedeem(null)}
                className="w-full py-2.5 rounded-xl border border-white/15 bg-white/[0.04] text-xs font-bold text-white hover:bg-white/[0.08] transition"
              >
                Done
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleRedeemSubmit}
              className="rounded-2xl border border-white/[0.08] bg-[#101714] p-4 space-y-3"
            >
              {/* Payment Method Selector: UPI & Crypto */}
              <div>
                <label className="text-[11px] font-bold text-[#C6CFC8] block mb-1.5">
                  Select Payout Method
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPayoutMethod('upi');
                      setDestination(userData?.upiId || '');
                    }}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition ${
                      payoutMethod === 'upi'
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F1D77A]'
                        : 'border-white/10 bg-[#090E0C] text-[#9AA69D]'
                    }`}
                  >
                    UPI Bank Transfer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPayoutMethod('crypto');
                      setDestination('');
                    }}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition ${
                      payoutMethod === 'crypto'
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F1D77A]'
                        : 'border-white/10 bg-[#090E0C] text-[#9AA69D]'
                    }`}
                  >
                    USDT / Crypto
                  </button>
                </div>
              </div>

              {/* Amount Input */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[11px] font-bold text-[#C6CFC8]">
                    Withdrawal Amount (INR)
                  </label>
                  {withdrawableBalance >= minRedeem && (
                    <button
                      type="button"
                      onClick={() => setAmount(String(withdrawableBalance))}
                      className="text-[10px] font-bold text-emerald-400 hover:underline"
                    >
                      Max: {formatINR(withdrawableBalance)}
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min={minRedeem}
                  step="any"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={`Enter amount (min ₹${minRedeem})`}
                  className="w-full bg-[#090E0C] border border-white/10 focus:border-[#D4AF37] rounded-xl px-3.5 py-2.5 text-sm font-mono text-white outline-none"
                />
              </div>

              {/* Destination Input */}
              <div>
                <label className="text-[11px] font-bold text-[#C6CFC8] block mb-1">
                  {payoutMethod === 'upi' ? 'Your UPI ID' : 'USDT (TRC20 / BEP20) Wallet Address'}
                </label>
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder={
                    payoutMethod === 'upi' ? 'e.g. yourname@ybl' : 'Enter wallet address'
                  }
                  className="w-full bg-[#090E0C] border border-white/10 focus:border-[#D4AF37] rounded-xl px-3.5 py-2.5 text-xs font-mono text-white outline-none"
                />
              </div>

              {/* Transparent 100% Payout & 2–72 Hours Notice */}
              <div className="rounded-xl bg-[#090E0C] border border-white/[0.08] p-3 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#9AA69D]">You Will Receive (100% Full):</span>
                  <span className="font-mono font-extrabold text-emerald-400">
                    {formatINR(Number(amount) > 0 ? Number(amount) : 0)}
                  </span>
                </div>
                <p className="text-[10px] text-[#9AA69D] flex items-center gap-1.5 pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#E5C158] shrink-0" />
                  <span>
                    Zero hidden fees. Payout verification &amp; credit takes{' '}
                    <strong className="text-white">2 to 72 hours</strong>.
                  </span>
                </p>
              </div>

              {redeemError && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 p-2.5 text-xs text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{redeemError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={redeemLoading}
                className="w-full bg-gradient-to-r from-[#F1D77A] via-[#D8B342] to-[#B98513] text-[#17130A] font-extrabold py-3 rounded-xl text-xs shadow-lg active:scale-[0.98] transition flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>{redeemLoading ? 'Submitting Request...' : 'Submit Withdrawal Request'}</span>
              </button>
            </form>
          )}

          {/* Active Pending Withdrawals List */}
          {pendingRedeems.length > 0 && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#101714] p-3.5 space-y-2">
              <p className="text-[11px] font-extrabold text-white">
                Pending Payout Requests ({pendingRedeems.length})
              </p>
              {pendingRedeems.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl bg-[#090E0C] border border-amber-400/25 p-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-mono font-bold text-white">{formatINR(r.amount)}</p>
                    <p className="text-[10px] text-[#9AA69D] font-mono">{r.destinationUpi}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300">
                      Pending (2–72h)
                    </span>
                    <p className="text-[9px] text-[#7D8A81] mt-0.5">#{r.id}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION B: HELP & SUPPORT + COMPLAINT TICKET SYSTEM               */}
      {/* ================================================================= */}
      {section === 'support' && (
        <div className="space-y-3">
          {/* Quick FAQs Accordion */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#101714] p-3.5 space-y-2">
            <div className="flex items-center gap-2 pb-1">
              <LifeBuoy className="w-4 h-4 text-[#E5C158]" />
              <h4 className="text-xs font-extrabold text-white">Quick Help &amp; FAQs</h4>
            </div>

            {SUPPORT_FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={idx}
                  className="rounded-xl bg-[#090E0C] border border-white/[0.07] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                    className="w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 text-[11px] font-bold text-white"
                  >
                    <span>{item.q}</span>
                    {isOpen ? (
                      <ChevronUp className="w-3.5 h-3.5 text-[#E5C158] shrink-0" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-[#9AA69D] shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <p className="px-3 pb-2.5 text-[11px] text-[#A6B0AA] leading-relaxed border-t border-white/[0.05] pt-2">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Raise a Complaint / Support Ticket Form */}
          <form
            onSubmit={handleTicketSubmit}
            className="rounded-2xl border border-white/[0.08] bg-[#101714] p-4 space-y-2.5"
          >
            <h4 className="text-xs font-extrabold text-white">Raise a Complaint or Query</h4>

            <div>
              <label className="text-[10px] font-bold text-[#9AA69D] block mb-1">Issue Type</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-[#090E0C] border border-white/10 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-xs text-white outline-none"
              >
                <option value="Withdrawal / Payout">Withdrawal / Payout (After 72h)</option>
                <option value="Card Activation / UTR">Card Activation / Bank UTR</option>
                <option value="Referral Bonus">Referral Bonus</option>
                <option value="Account / Profile">Account / Profile</option>
              </select>
            </div>

            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Order ID / Withdrawal ID (optional)"
              className="w-full bg-[#090E0C] border border-white/10 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-xs text-white outline-none"
            />

            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe your issue clearly so our support team can resolve it fast..."
              className="w-full bg-[#090E0C] border border-white/10 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-xs text-white outline-none resize-none"
            />

            {ticketError && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 p-2 rounded-xl">
                {ticketError}
              </p>
            )}
            {ticketSuccess && (
              <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 p-2 rounded-xl">
                {ticketSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={ticketLoading}
              className="w-full bg-gradient-to-r from-[#F1D77A] via-[#D8B342] to-[#B98513] text-[#17130A] font-extrabold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{ticketLoading ? 'Submitting...' : 'Submit Ticket'}</span>
            </button>
          </form>

          {/* User's Previous Tickets */}
          {ticketsList.length > 0 && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#101714] p-3.5 space-y-2">
              <p className="text-[11px] font-extrabold text-white">Your Support Tickets</p>
              {ticketsList.map((t) => (
                <div
                  key={t.ticketId}
                  className="rounded-xl bg-[#090E0C] border border-white/[0.07] p-3 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{t.category}</span>
                    <span
                      className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                        t.status === 'resolved'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-400/15 text-amber-300'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#A6B0AA]">{t.message}</p>
                  {t.adminReply && (
                    <p className="text-[11px] text-emerald-300 bg-emerald-500/10 rounded-lg p-2">
                      <strong>Support Reply:</strong> {t.adminReply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}