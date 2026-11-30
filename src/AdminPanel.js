import React, { useState, useEffect } from 'react';
import { auth, db } from './firebase';
import { signOut } from 'firebase/auth';
import { collection, getDocs, updateDoc, doc, query, where } from 'firebase/firestore';
import {
  ShieldCheck,
  LogOut,
  CreditCard,
  ArrowUpRight,
  Users,
  LifeBuoy,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
} from 'lucide-react';

const fmt = (n) =>
  Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function AdminPanel() {
  const [users, setUsers] = useState([]);
  const [activeTab, setActiveTab] = useState('orders');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [bankUtr, setBankUtr] = useState('');
  const [replyDrafts, setReplyDrafts] = useState({});
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const uSnap = await getDocs(collection(db, 'users'));
      setUsers(uSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      setActionError(err?.message || 'Failed to load users from Firestore.');
    }
  };

  const allCardOrders = users
    .filter((u) => u.role !== 'admin')
    .flatMap((u) =>
      (u.pendingPurchases || []).map((p, idx) => ({
        ...p,
        userId: u.id,
        userEmail: u.email,
        userFullName: u.fullName,
        userPhone: u.phone,
        activeCards: u.activeCards || [],
        cardActivatedAt: u.cardActivatedAt || {},
        referredBy: u.referredBy,
        idxInUserArray: idx,
      }))
    )
    .sort((a, b) => new Date(b.requestedAt) - new Date(a.requestedAt));

  const pendingOrders = allCardOrders.filter((o) => o.status === 'pending');

  const allRedeemRequests = users
    .filter((u) => u.role !== 'admin')
    .flatMap((u) =>
      (u.pendingRedeems || []).map((r, idx) => ({
        ...r,
        userId: u.id,
        userEmail: u.email,
        userFullName: u.fullName,
        userPhone: u.phone,
        userUpiId: u.upiId,
        idxInUserArray: idx,
      }))
    )
    .sort((a, b) => new Date(b.requestedAt) - new Date(a.requestedAt));

  const pendingRedeems = allRedeemRequests.filter((r) => r.status === 'pending');

  const allSupportTickets = users
    .filter((u) => u.role !== 'admin')
    .flatMap((u) =>
      (u.supportTickets || []).map((t, idx) => ({
        ...t,
        userId: u.id,
        userEmail: u.email,
        userFullName: u.fullName,
        userPhone: u.phone,
        idxInUserArray: idx,
      }))
    )
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const openTickets = allSupportTickets.filter((t) => t.status === 'open');

  const handleApproveOrder = async (order) => {
    setActionLoading(true);
    setActionError('');

    try {
      const user = users.find((u) => u.id === order.userId);
      if (!user) return;

      const activeList = Array.isArray(user.activeCards) ? user.activeCards : [];
      const now = new Date().toISOString();
      const updatedPurchases = (user.pendingPurchases || []).map((p, idx) =>
        idx === order.idxInUserArray
          ? {
              ...p,
              status: 'approved',
              lockInDays: Number(p.lockInDays) || 30,
              reviewedAt: now,
            }
          : p
      );

      const shouldRewardReferral = !user.referralRewarded && Boolean(user.referredBy);
      const newCardIds = Array.isArray(order.items) && order.items.length > 0
        ? order.items.flatMap((item) => Array(Number(item.qty) || 1).fill(item.cardId))
        : [order.cardId];

      const updatedCards = [...activeList, ...newCardIds];
      const updatedTimestamps = { ...(user.cardActivatedAt || {}) };
      newCardIds.forEach((cid) => {
        updatedTimestamps[cid] = now;
      });

      const logEntry = {
        type: `Card Activated: ${order.cardName}`,
        detail: `Verified payment of ₹${fmt(order.amount)} (UTR: ${order.bankUtr}). Lock-in period: ${
          Number(order.lockInDays) || 30
        } days.`,
        amount: order.amount,
        refId: order.orderId,
        status: 'Approved',
        date: now,
      };

      await updateDoc(doc(db, 'users', order.userId), {
        activeCards: updatedCards,
        cardActivatedAt: updatedTimestamps,
        referralRewarded: shouldRewardReferral || Boolean(user.referralRewarded),
        pendingPurchases: updatedPurchases,
        history: [logEntry, ...(user.history || [])],
      });

      if (shouldRewardReferral) {
        try {
          const usersRef = collection(db, 'users');
          const q1 = query(usersRef, where('referralCode', '==', user.referredBy.trim()));
          const snap1 = await getDocs(q1);
          if (!snap1.empty) {
            const pDoc = snap1.docs[0];
            const pData = pDoc.data();
            await updateDoc(doc(db, 'users', pDoc.id), {
              availableFund: Number(pData.availableFund || 0) + 200,
              referralEarnings: Number(pData.referralEarnings || 0) + 200,
              referralCount: Number(pData.referralCount || 0) + 1,
              history: [
                {
                  type: 'Level-1 Direct Referral Bonus',
                  detail: `Earned ₹200 from ${user.fullName || 'Member'} card activation.`,
                  amount: 200,
                  date: now,
                },
                ...(pData.history || []),
              ],
            });

            if (pData.referredBy) {
              const q2 = query(usersRef, where('referralCode', '==', pData.referredBy.trim()));
              const snap2 = await getDocs(q2);
              if (!snap2.empty) {
                const gpDoc = snap2.docs[0];
                const gpData = gpDoc.data();
                await updateDoc(doc(db, 'users', gpDoc.id), {
                  availableFund: Number(gpData.availableFund || 0) + 100,
                  referralEarnings: Number(gpData.referralEarnings || 0) + 100,
                  secondaryCount: Number(gpData.secondaryCount || 0) + 1,
                  history: [
                    {
                      type: 'Level-2 Secondary Referral Bonus',
                      detail: `Earned ₹100 secondary bonus from ${user.fullName || 'Member'}.`,
                      amount: 100,
                      date: now,
                    },
                    ...(gpData.history || []),
                  ],
                });
              }
            }
          }
        } catch (multiErr) {
          console.error('Multi-tier trigger error:', multiErr);
        }
      }

      await fetchUsers();
    } catch (err) {
      setActionError(err?.message || 'Failed to approve order.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectOrder = async (order) => {
    setActionLoading(true);
    setActionError('');

    try {
      const user = users.find((u) => u.id === order.userId);
      if (!user) return;

      const now = new Date().toISOString();
      const updatedPurchases = (user.pendingPurchases || []).map((p, idx) =>
        idx === order.idxInUserArray ? { ...p, status: 'rejected', reviewedAt: now } : p
      );

      const logEntry = {
        type: 'Card Order Rejected',
        detail: `Payment for ${order.cardName} (UTR: ${order.bankUtr}) could not be verified in bank records.`,
        amount: 0,
        refId: order.orderId,
        status: 'Rejected',
        date: now,
      };

      await updateDoc(doc(db, 'users', order.userId), {
        pendingPurchases: updatedPurchases,
        history: [logEntry, ...(user.history || [])],
      });

      await fetchUsers();
    } catch (err) {
      setActionError(err?.message || 'Failed to reject order.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveRedeem = async (request) => {
    if (!bankUtr.trim() || bankUtr.trim().length < 6) {
      setActionError('Please enter a valid Bank UTR / Transaction Reference Number (min 6 chars).');
      return;
    }

    setActionLoading(true);
    setActionError('');

    try {
      const user = users.find((u) => u.id === request.userId);
      if (!user) return;

      const now = new Date().toISOString();
      const payoutAmount = Number(request.amount ?? request.netPayout ?? request.grossAmount ?? 0);
      const updatedRedeems = (user.pendingRedeems || []).map((r, idx) =>
        idx === request.idxInUserArray
          ? { ...r, status: 'approved', bankUtr: bankUtr.trim(), reviewedAt: now }
          : r
      );

      const historyEntry = {
        type: 'Withdrawal Settled',
        detail: `Full Payout of ₹${fmt(payoutAmount)} transferred to ${
          request.destinationUpi || request.userUpiId
        }. Bank UTR: ${bankUtr.trim()}`,
        amount: -payoutAmount,
        refId: request.id,
        bankUtr: bankUtr.trim(),
        status: 'Settled',
        date: now,
      };

      await updateDoc(doc(db, 'users', request.userId), {
        pendingRedeems: updatedRedeems,
        history: [historyEntry, ...(user.history || [])],
      });

      setSelectedRequest(null);
      setBankUtr('');
      await fetchUsers();
    } catch (err) {
      setActionError(err?.message || 'Failed to approve redemption.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResolveTicket = async (ticket) => {
    const replyText = (replyDrafts[ticket.ticketId] || '').trim();
    if (!replyText) {
      setActionError('Please write a short reply before resolving the ticket.');
      return;
    }

    setActionLoading(true);
    setActionError('');

    try {
      const user = users.find((u) => u.id === ticket.userId);
      if (!user) return;

      const now = new Date().toISOString();
      const updatedTickets = (user.supportTickets || []).map((t, idx) =>
        idx === ticket.idxInUserArray
          ? { ...t, status: 'resolved', adminReply: replyText, resolvedAt: now }
          : t
      );

      await updateDoc(doc(db, 'users', ticket.userId), {
        supportTickets: updatedTickets,
      });

      setReplyDrafts((prev) => ({ ...prev, [ticket.ticketId]: '' }));
      await fetchUsers();
    } catch (err) {
      setActionError(err?.message || 'Failed to resolve ticket.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      setActionError(err?.message || 'Failed to log out.');
    }
  };

  const nonAdminUsers = users.filter((u) => u.role !== 'admin');

  return (
    <div className="min-h-screen bg-[#090D0C] text-[#E8EEEA] px-4 py-6 sm:px-6 font-sans antialiased">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Top Brand & Audit Header */}
        <header className="flex items-center justify-between gap-3 bg-[#101714] border border-white/[0.08] rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl border border-[#D4AF37]/50 bg-gradient-to-br from-[#F6D978] via-[#C99A22] to-[#76520C] flex items-center justify-center text-[#111711] shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                VYOM <span className="text-[#E5C158]">Audit Console</span>
              </h1>
              <p className="text-[11px] text-[#9AA69D]">
                Card Activations • Full 100% Payout Settlements • Member Support
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchUsers}
              aria-label="Refresh data"
              className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[#C6CFC8] hover:text-white hover:border-[#D4AF37]/40 transition"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold px-3.5 py-2.5 rounded-xl hover:bg-rose-500/20 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Quick Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-[#101714] border border-white/[0.08] rounded-2xl p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9AA69D]">
              Pending Orders
            </p>
            <p className="text-xl font-extrabold font-mono text-[#E5C158] mt-1">
              {pendingOrders.length}
            </p>
          </div>
          <div className="bg-[#101714] border border-white/[0.08] rounded-2xl p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9AA69D]">
              Pending Redeems
            </p>
            <p className="text-xl font-extrabold font-mono text-emerald-400 mt-1">
              {pendingRedeems.length}
            </p>
          </div>
          <div className="bg-[#101714] border border-white/[0.08] rounded-2xl p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9AA69D]">
              Open Tickets
            </p>
            <p className="text-xl font-extrabold font-mono text-amber-300 mt-1">
              {openTickets.length}
            </p>
          </div>
          <div className="bg-[#101714] border border-white/[0.08] rounded-2xl p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#9AA69D]">
              Total Members
            </p>
            <p className="text-xl font-extrabold font-mono text-white mt-1">
              {nonAdminUsers.length}
            </p>
          </div>
        </div>

        {actionError && !selectedRequest && (
          <div className="bg-rose-500/10 border border-rose-500/35 text-rose-300 text-xs p-3.5 rounded-xl flex items-center justify-between">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError('')}
              className="text-rose-200 font-bold ml-3"
            >
              ✕
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#101714] p-1.5 rounded-2xl border border-white/[0.08]">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'orders'
                ? 'bg-gradient-to-r from-[#F1D77A] to-[#D8B342] text-[#17130A]'
                : 'text-[#A6B0AA] hover:text-white'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Orders ({pendingOrders.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('redeems')}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'redeems'
                ? 'bg-gradient-to-r from-[#F1D77A] to-[#D8B342] text-[#17130A]'
                : 'text-[#A6B0AA] hover:text-white'
            }`}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Redeems ({pendingRedeems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('support')}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'support'
                ? 'bg-gradient-to-r from-[#F1D77A] to-[#D8B342] text-[#17130A]'
                : 'text-[#A6B0AA] hover:text-white'
            }`}
          >
            <LifeBuoy className="w-3.5 h-3.5" />
            <span>Support ({openTickets.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'users'
                ? 'bg-gradient-to-r from-[#F1D77A] to-[#D8B342] text-[#17130A]'
                : 'text-[#A6B0AA] hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Members ({nonAdminUsers.length})</span>
          </button>
        </div>

        {/* TAB 1: CARD ORDERS */}
        {activeTab === 'orders' && (
          <div className="space-y-3">
            {pendingOrders.length === 0 ? (
              <div className="bg-[#101714] rounded-2xl p-10 text-center border border-white/[0.08]">
                <p className="text-sm font-semibold text-[#9AA69D]">
                  No pending card purchase orders right now.
                </p>
              </div>
            ) : (
              pendingOrders.map((order) => (
                <div
                  key={order.orderId}
                  className="bg-[#101714] border border-white/[0.08] rounded-2xl p-4 flex flex-col sm:flex-row justify-between sm:items-center gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-extrabold text-white">
                        {order.userFullName || 'VYOM Member'}
                      </p>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/[0.05] text-[#E5C158]">
                        #{order.orderId}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                        {Number(order.lockInDays) || 30}d Lock-in
                      </span>
                    </div>

                    <p className="text-xs text-[#9AA69D]">
                      {order.userEmail} {order.userPhone ? `• +91 ${order.userPhone}` : ''}
                    </p>

                    <p className="text-sm font-extrabold text-[#E5C158] font-mono">
                      {order.cardName} • ₹{fmt(order.amount)}
                    </p>

                    <div className="bg-[#090E0C] border border-white/[0.08] px-3 py-2 rounded-xl inline-block">
                      <span className="text-[10px] text-[#9AA69D] block">Submitted Bank UTR</span>
                      <span className="text-xs font-extrabold font-mono text-emerald-400 tracking-wider">
                        {order.bankUtr}
                      </span>
                    </div>

                    <p className="text-[10px] text-[#7D8A81]">
                      Submitted: {new Date(order.requestedAt).toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="flex sm:flex-col gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleApproveOrder(order)}
                      disabled={actionLoading}
                      className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-[#07150E] font-extrabold px-4 py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{actionLoading ? 'Activating...' : 'Approve & Activate'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectOrder(order)}
                      disabled={actionLoading}
                      className="flex-1 bg-rose-500/15 border border-rose-500/35 hover:bg-rose-500/25 text-rose-300 font-bold px-4 py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: PENDING REDEMPTIONS (100% FULL PAYOUT) */}
        {activeTab === 'redeems' && (
          <div className="space-y-3">
            {pendingRedeems.length === 0 ? (
              <div className="bg-[#101714] rounded-2xl p-10 text-center border border-white/[0.08]">
                <p className="text-sm font-semibold text-[#9AA69D]">
                  No pending withdrawal requests right now.
                </p>
              </div>
            ) : (
              pendingRedeems.map((req) => {
                const fullPayout = Number(req.amount ?? req.netPayout ?? req.grossAmount ?? 0);
                return (
                  <div
                    key={req.id}
                    className="bg-[#101714] border border-white/[0.08] rounded-2xl p-4 flex flex-col sm:flex-row justify-between sm:items-center gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-extrabold text-white">
                          {req.userFullName || 'VYOM Member'}
                        </p>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/[0.05] text-[#E5C158]">
                          #{req.id}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 border border-amber-400/30">
                          2–72h Window
                        </span>
                      </div>

                      <p className="text-xs text-[#9AA69D]">{req.userEmail}</p>

                      <p className="text-base font-extrabold text-emerald-400 font-mono">
                        Full Payout (100%): ₹{fmt(fullPayout)}
                      </p>

                      <p className="text-xs font-mono text-[#E5C158]">
                        Destination ({(req.method || 'UPI').toUpperCase()}):{' '}
                        {req.destinationUpi || req.userUpiId || 'Not Configured'}
                      </p>

                      <p className="text-[10px] text-[#7D8A81]">
                        {req.userPhone ? `Phone: +91 ${req.userPhone} • ` : ''}
                        Requested: {new Date(req.requestedAt).toLocaleString('en-IN')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRequest(req);
                        setBankUtr('');
                        setActionError('');
                      }}
                      className="bg-gradient-to-r from-[#F1D77A] to-[#D8B342] text-[#17130A] px-4 py-2.5 rounded-xl text-xs font-extrabold hover:opacity-95 shrink-0"
                    >
                      Settle Full Payout
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: SUPPORT & COMPLAINTS */}
        {activeTab === 'support' && (
          <div className="space-y-3">
            {allSupportTickets.length === 0 ? (
              <div className="bg-[#101714] rounded-2xl p-10 text-center border border-white/[0.08]">
                <p className="text-sm font-semibold text-[#9AA69D]">
                  No support tickets or complaints submitted yet.
                </p>
              </div>
            ) : (
              allSupportTickets.map((t) => (
                <div
                  key={t.ticketId}
                  className="bg-[#101714] border border-white/[0.08] rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-white">
                        {t.userFullName || 'Member'}
                      </span>
                      <span className="text-[10px] font-mono text-[#E5C158]">#{t.ticketId}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-[#C6CFC8]">
                        {t.category}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
                        t.status === 'resolved'
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-400/15 text-amber-300 border-amber-400/35'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>

                  <div className="bg-[#090E0C] border border-white/[0.07] rounded-xl p-3 space-y-1">
                    <p className="text-xs font-bold text-white">{t.subject}</p>
                    <p className="text-xs text-[#A6B0AA] leading-relaxed">{t.message}</p>
                    <p className="text-[10px] text-[#7D8A81] pt-1">
                      {t.userEmail} • {new Date(t.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>

                  {t.status === 'resolved' ? (
                    <div className="bg-emerald-500/[0.07] border border-emerald-500/25 rounded-xl p-3 text-xs text-emerald-200">
                      <span className="font-bold text-emerald-300">Admin Reply: </span>
                      {t.adminReply}
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={replyDrafts[t.ticketId] || ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [t.ticketId]: e.target.value }))
                        }
                        placeholder="Write clear resolution message for member..."
                        className="flex-1 bg-[#090E0C] border border-white/10 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-xs text-white outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleResolveTicket(t)}
                        disabled={actionLoading}
                        className="bg-emerald-500 hover:bg-emerald-400 text-[#07150E] font-extrabold px-4 py-2 rounded-xl text-xs shrink-0"
                      >
                        Send Reply &amp; Resolve
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 4: REGISTERED MEMBERS */}
        {activeTab === 'users' && (
          <div className="space-y-2.5">
            {nonAdminUsers.map((u) => (
              <div
                key={u.id}
                className="bg-[#101714] border border-white/[0.08] rounded-2xl p-4 flex justify-between items-start gap-3"
              >
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-white">{u.fullName || 'Member'}</p>
                  <p className="text-xs text-[#9AA69D]">{u.email}</p>
                  <p className="text-[11px] text-[#E5C158] font-mono">
                    Active Cards ({(u.activeCards || []).length}):{' '}
                    {(u.activeCards || []).join(', ') || 'None'} • UPI: {u.upiId || 'Not Set'}
                  </p>
                </div>
                <span
                  className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 border ${
                    u.profileCompleted
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-400/10 text-amber-300 border-amber-400/30'
                  }`}
                >
                  {u.profileCompleted ? 'Verified' : 'Pending Info'}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* SETTLEMENT CONFIRMATION MODAL */}
        {selectedRequest && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <div className="w-full max-w-md bg-[#101714] border border-[#D4AF37]/35 rounded-3xl p-6 text-[#E8EEEA] space-y-4 shadow-2xl">
              <div className="flex justify-between items-center pb-3 border-b border-white/[0.08]">
                <h3 className="text-sm font-extrabold text-white">
                  Full Payout Settlement (100%)
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedRequest(null)}
                  className="w-7 h-7 rounded-full bg-white/[0.06] flex items-center justify-center text-[#9AA69D] hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <p>
                  Member:{' '}
                  <strong className="text-white">
                    {selectedRequest.userFullName || 'VYOM Member'}
                  </strong>
                </p>
                <p>
                  Destination ({(selectedRequest.method || 'UPI').toUpperCase()}):{' '}
                  <strong className="text-[#E5C158] font-mono">
                    {selectedRequest.destinationUpi || selectedRequest.userUpiId}
                  </strong>
                </p>

                <div className="bg-[#090E0C] p-3.5 rounded-2xl border border-white/[0.08]">
                  <p className="text-[#9AA69D] text-[11px]">
                    Exact Full Amount to Transfer (Zero Deduction):
                  </p>
                  <p className="text-2xl font-black text-emerald-400 font-mono mt-1">
                    ₹
                    {fmt(
                      selectedRequest.amount ??
                        selectedRequest.netPayout ??
                        selectedRequest.grossAmount
                    )}
                  </p>
                </div>

                <div className="pt-1">
                  <label className="text-[11px] font-semibold text-[#C6CFC8] block mb-1.5">
                    Enter Bank UTR / Transaction Reference (min 6 chars)
                  </label>
                  <input
                    type="text"
                    value={bankUtr}
                    onChange={(e) => setBankUtr(e.target.value)}
                    placeholder="e.g. 409821892182"
                    className="w-full bg-[#090E0C] border border-white/15 focus:border-[#D4AF37] rounded-xl p-3 text-xs font-mono text-white outline-none"
                  />
                </div>

                {actionError && (
                  <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 p-2.5 rounded-xl text-center">
                    {actionError}
                  </p>
                )}

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => handleApproveRedeem(selectedRequest)}
                    disabled={actionLoading}
                    className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-[#07150E] font-extrabold py-3 rounded-xl text-xs"
                  >
                    {actionLoading ? 'Settling...' : 'Mark Settled'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRequest(null)}
                    disabled={actionLoading}
                    className="flex-1 bg-white/[0.06] hover:bg-white/[0.12] text-white font-bold py-3 rounded-xl text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}