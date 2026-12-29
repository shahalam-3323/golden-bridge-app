import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  Wallet,
  LifeBuoy,
  CheckCircle2,
  AlertCircle,
  Clock,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useAuth, calculateUnlockedCardProfit } from '../context/AuthContext';

export default function RedeemAndSupport({ onBack, initialSection = 'redeem' }) {
  const { userData, requestWithdrawal, submitSupportTicket, MIN_WITHDRAWAL_AMOUNT } = useAuth();
  const minRedeem = MIN_WITHDRAWAL_AMOUNT || 100;

  const [section, setSection] = useState(
    initialSection === 'support' ? 'support' : 'redeem'
  );
  const [amountInput, setAmountInput] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('upi');
  const [destination, setDestination] = useState('');
  const [destinationEdited, setDestinationEdited] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [ticketCategory, setTicketCategory] = useState('withdrawal');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketFeedback, setTicketFeedback] = useState(null);

  useEffect(() => {
    if (initialSection === 'support' || initialSection === 'redeem') {
      setSection(initialSection);
    }
  }, [initialSection]);

  // Sync UPI destination asynchronously once userData loads unless user edited it manually (BUG-11)
  useEffect(() => {
    if (payoutMethod === 'upi' && !destinationEdited && userData?.upiId) {
      setDestination(userData.upiId);
    }
  }, [userData?.upiId, payoutMethod, destinationEdited]);

  const maturedProfit = useMemo(() => calculateUnlockedCardProfit(userData), [userData]);
  const availableFund = Number(userData?.availableFund || 0);
  const redeemedGross = Number(userData?.redeemedGross || 0);

  const pendingRedeems = useMemo(
    () =>
      Array.isArray(userData?.pendingRedeems)
        ? userData.pendingRedeems.filter((r) => r?.status === 'pending')
        : [],
    [userData?.pendingRedeems]
  );

  const lockedPending = pendingRedeems.reduce(
    (sum, r) => sum + (Number(r?.amount ?? r?.grossAmount) || 0),
    0
  );

  const withdrawableBalance = Math.max(
    0,
    Number((availableFund + maturedProfit - redeemedGross - lockedPending).toFixed(2))
  );

  const tickets = Array.isArray(userData?.supportTickets) ? userData.supportTickets : [];

  const handleRedeemSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setFeedback(null);

    const amt = Number(amountInput);
    if (!Number.isFinite(amt) || amt < minRedeem) {
      setFeedback({ type: 'error', text: `Minimum redemption is ₹${minRedeem}.` });
      return;
    }
    if (amt > withdrawableBalance) {
      setFeedback({
        type: 'error',
        text: `Amount exceeds withdrawable balance (₹${withdrawableBalance.toFixed(2)}).`,
      });
      return;
    }
    if (!destination.trim()) {
      setFeedback({ type: 'error', text: 'Enter your payout UPI ID or bank details.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestWithdrawal(amt, payoutMethod, destination.trim());
      if (res?.error) {
        setFeedback({ type: 'error', text: res.error });
      } else {
        setAmountInput('');
        setFeedback({
          type: 'success',
          text:
            res?.message ||
            `Redemption request of ₹${amt.toFixed(2)} submitted for processing.`,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleTicketSubmit = async (e) => {
    e.preventDefault();
    if (ticketSubmitting) return;
    setTicketFeedback(null);

    if (!ticketSubject.trim() || !ticketMessage.trim()) {
      setTicketFeedback({ type: 'error', text: 'Please enter both subject and message.' });
      return;
    }

    setTicketSubmitting(true);
    try {
      const res = await submitSupportTicket({
  subject: ticketSubject.trim(),
  message: ticketMessage.trim(),
  category: ticketCategory,
});
      if (res?.error) {
        setTicketFeedback({ type: 'error', text: res.error });
      } else {
        setTicketSubject('');
        setTicketMessage('');
        setTicketFeedback({
          type: 'success',
          text:
            res?.message ||
            `Support ticket ${res?.ticketId || ''} submitted. Our team will respond soon.`,
        });
      }
    } finally {
      setTicketSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F1D77A] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Vault</span>
        </button>

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setSection('redeem')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              section === 'redeem'
                ? 'bg-[#D4AF37] text-[#17130A]'
                : 'bg-white/[0.06] text-zinc-300'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Redeem</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('support')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              section === 'support'
                ? 'bg-[#D4AF37] text-[#17130A]'
                : 'bg-white/[0.06] text-zinc-300'
            }`}
          >
            <LifeBuoy className="w-3.5 h-3.5" />
            <span>Help &amp; Support</span>
          </button>
        </div>
      </div>

      {section === 'redeem' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-400/30 bg-[#101714] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Withdrawable Balance
              </span>
              <span className="text-[10px] font-mono text-zinc-400">Min ₹{minRedeem}</span>
            </div>
            <p className="text-2xl font-black font-mono text-white">
              ₹{withdrawableBalance.toFixed(2)}
            </p>
            <p className="text-[10px] text-zinc-400">
              Includes accrued card growth &amp; referral credits minus pending/completed payouts.
            </p>
          </div>

          <form
            onSubmit={handleRedeemSubmit}
            className="rounded-2xl border border-white/10 bg-[#101714] p-4 space-y-3"
          >
            <h2 className="text-sm font-extrabold text-white">Request Payout</h2>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                Amount (INR)
              </label>
              <input
                type="number"
                step="0.01"
                min={minRedeem}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder={`Minimum ₹${minRedeem}`}
                className="w-full rounded-xl bg-[#090E0C] border border-white/15 focus:border-[#D4AF37] px-3 py-2.5 text-xs font-mono text-white outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                Payout Method
              </label>
              <select
                value={payoutMethod}
                onChange={(e) => {
                  const nextMethod = e.target.value;
                  setPayoutMethod(nextMethod);
                  if (nextMethod === 'upi' && !destinationEdited && userData?.upiId) {
                    setDestination(userData.upiId);
                  }
                }}
                className="w-full rounded-xl bg-[#090E0C] border border-white/15 focus:border-[#D4AF37] px-3 py-2.5 text-xs text-white outline-none"
              >
                <option value="upi">UPI Transfer</option>
                <option value="bank">Bank Account (IMPS / NEFT)</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                {payoutMethod === 'upi' ? 'UPI ID' : 'Account Number & IFSC'}
              </label>
              <input
                type="text"
                value={destination}
                onChange={(e) => {
                  setDestinationEdited(true);
                  setDestination(e.target.value);
                }}
                placeholder={payoutMethod === 'upi' ? 'yourname@upi' : 'Account No / IFSC'}
                className="w-full rounded-xl bg-[#090E0C] border border-white/15 focus:border-[#D4AF37] px-3 py-2.5 text-xs font-mono text-white outline-none"
              />
            </div>

            {feedback && (
              <div
                className={`rounded-xl p-2.5 text-xs flex items-center gap-2 border ${
                  feedback.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || withdrawableBalance < minRedeem}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F1D77A] via-[#D8B342] to-[#B98513] text-[#17130A] font-extrabold text-xs disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Redemption Request'}
            </button>
          </form>

          {pendingRedeems.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#101714] p-4 space-y-2">
              <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-300" />
                <span>Pending Payouts ({pendingRedeems.length})</span>
              </h3>
              {pendingRedeems.map((r, i) => (
                <div
                  key={r.requestId || i}
                  className="rounded-xl bg-[#090E0C] border border-white/10 px-3 py-2 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-mono font-bold text-white">
                      ₹{Number(r.amount ?? r.grossAmount ?? 0).toFixed(2)}
                    </p>
                    <p className="text-[10px] text-zinc-400">{r.destination}</p>
                  </div>
                  <span className="text-[10px] font-bold text-amber-300 uppercase">
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#101714] p-4 space-y-1.5 text-xs text-zinc-300">
            <div className="flex items-center gap-1.5 text-[#F1D77A] font-extrabold">
              <ShieldCheck className="w-4 h-4" />
              <span>Lock-in, Referral &amp; Support Info</span>
            </div>
            <p className="text-[11px] text-zinc-400">
              • Capital cards carry a 180-day lock-in from activation with 5% monthly per-second
              growth.
            </p>
            <p className="text-[11px] text-zinc-400">
              • Referral bonuses are ₹200 (Level 1) and ₹50 (Level 2) per approved active card.
            </p>
          </div>

          <form
            onSubmit={handleTicketSubmit}
            className="rounded-2xl border border-white/10 bg-[#101714] p-4 space-y-3"
          >
            <h2 className="text-sm font-extrabold text-white">Raise a Support Ticket</h2>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                Topic
              </label>
              <select
                value={ticketCategory}
                onChange={(e) => setTicketCategory(e.target.value)}
                className="w-full rounded-xl bg-[#090E0C] border border-white/15 focus:border-[#D4AF37] px-3 py-2.5 text-xs text-white outline-none"
              >
                <option value="withdrawal">Withdrawal &amp; Payout</option>
                <option value="card_order">Card Order &amp; UTR</option>
                <option value="lock_in">180-Day Lock-in &amp; Return</option>
                <option value="referral">Referral Bonus</option>
                <option value="general">General Help</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                Subject
              </label>
              <input
                type="text"
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                placeholder="Brief summary of your issue"
                className="w-full rounded-xl bg-[#090E0C] border border-white/15 focus:border-[#D4AF37] px-3 py-2.5 text-xs text-white outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                Message
              </label>
              <textarea
                rows={3}
                value={ticketMessage}
                onChange={(e) => setTicketMessage(e.target.value)}
                placeholder="Include order ID, UTR, or details..."
                className="w-full rounded-xl bg-[#090E0C] border border-white/15 focus:border-[#D4AF37] px-3 py-2.5 text-xs text-white outline-none resize-none"
              />
            </div>

            {ticketFeedback && (
              <div
                className={`rounded-xl p-2.5 text-xs flex items-center gap-2 border ${
                  ticketFeedback.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
                }`}
              >
                {ticketFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{ticketFeedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={ticketSubmitting}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F1D77A] via-[#D8B342] to-[#B98513] text-[#17130A] font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{ticketSubmitting ? 'Sending...' : 'Submit Ticket'}</span>
            </button>
          </form>

          {tickets.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#101714] p-4 space-y-2">
              <h3 className="text-xs font-extrabold text-white">Your Tickets ({tickets.length})</h3>
              {tickets.map((t, idx) => (
                <div
                  key={t.ticketId || idx}
                  className="rounded-xl bg-[#090E0C] border border-white/10 p-3 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">
                      {t.ticketId ? `${t.ticketId} • ` : ''}
                      {t.subject}
                    </span>
                    <span className="text-[10px] font-mono uppercase text-[#F1D77A]">
                      {t.status || 'open'}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-300">{t.message}</p>
                  {t.adminReply && (
                    <p className="text-[11px] text-emerald-300 border-t border-white/10 pt-1">
                      Reply: {t.adminReply}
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