import React, { useEffect, useState, useCallback } from 'react';
import {
  collection,
  getDocs,
  updateDoc,
  doc,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth, db } from './firebase';
import { useAuth } from './context/AuthContext';

export default function AdminPanel() {
  const { approveCardOrder, LOCK_IN_DAYS, MONTHLY_RATE } = useAuth();

  const [users, setUsers] = useState([]);
  const [returnRequests, setReturnRequests] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true);
    setErrorMsg('');
    try {
      const [uSnap, rSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'return_requests')),
      ]);
      setUsers(
        uSnap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }))
      );
      setReturnRequests(
        rSnap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }))
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to load data.');
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Single transactional approval path (BUG-06)
  const handleApproveOrder = async (targetUser, order) => {
    const actionKey = `approve_${targetUser.id}_${order.orderId}`;
    if (busyKey) return;
    setBusyKey(actionKey);
    setStatusMsg('');
    setErrorMsg('');

    try {
      const res = await approveCardOrder(targetUser.id, order.orderId);
      if (res?.error) {
        setErrorMsg(res.error);
      } else {
        setStatusMsg(
          res?.partialSync
            ? `Order ${order.orderId} committed; syncing...`
            : `Approved ${order.cardName} (${order.orderId}) with ${
                LOCK_IN_DAYS || 180
              }d lock-in & ${((MONTHLY_RATE || 0.05) * 100).toFixed(0)}% rate.`
        );
        await fetchUsers();
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Order approval failed.');
    } finally {
      setBusyKey('');
    }
  };

  // Transactional order rejection
  const handleRejectOrder = async (targetUser, order) => {
    const actionKey = `reject_${targetUser.id}_${order.orderId}`;
    if (busyKey) return;
    setBusyKey(actionKey);
    setStatusMsg('');
    setErrorMsg('');

    try {
      const userRef = doc(db, 'users', targetUser.id);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists()) throw new Error('User not found.');
        const data = snap.data();
        const purchases = Array.isArray(data.pendingPurchases)
          ? [...data.pendingPurchases]
          : [];
        const idx = purchases.findIndex((p) => p?.orderId === order.orderId);
        if (idx === -1) throw new Error('Order not found.');
        if (purchases[idx].status !== 'pending') {
          throw new Error(`Order is already ${purchases[idx].status}.`);
        }

        const nowTs = Timestamp.now();
        purchases[idx] = {
          ...purchases[idx],
          status: 'rejected',
          reviewedAt: nowTs,
        };

        const history = Array.isArray(data.history) ? data.history : [];
        tx.update(userRef, {
          pendingPurchases: purchases,
          history: [
            {
              refId: order.orderId,
              type: 'Card Order Rejected',
              detail: `${order.cardName} (${order.amount}) • UTR ${
                order.bankUtr || 'N/A'
              }`,
              amount: Number(order.amount) || 0,
              status: 'Rejected',
              date: nowTs.toDate().toISOString(),
            },
            ...history,
          ].slice(0, 100),
          updatedAt: serverTimestamp(),
        });
      });

      setStatusMsg(`Rejected order ${order.orderId}.`);
      await fetchUsers();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to reject order.');
    } finally {
      setBusyKey('');
    }
  };

  // Approve capital return request from return_requests collection (180-day matured)
  const handleApproveReturnRequest = async (reqDoc) => {
    const actionKey = `retreq_${reqDoc.id}`;
    if (busyKey) return;
    setBusyKey(actionKey);
    setStatusMsg('');
    setErrorMsg('');

    try {
      const reqRef = doc(db, 'return_requests', reqDoc.id);
      const userRef = doc(db, 'users', reqDoc.uid);

      await runTransaction(db, async (tx) => {
        const [reqSnap, userSnap] = await Promise.all([
          tx.get(reqRef),
          tx.get(userRef),
        ]);
        if (!reqSnap.exists()) throw new Error('Return request not found.');
        if (!userSnap.exists()) throw new Error('User not found.');

        const reqData = reqSnap.data();
        if (reqData.status !== 'pending') {
          throw new Error(`Request is already ${reqData.status}.`);
        }

        const data = userSnap.data();
        const purchases = Array.isArray(data.pendingPurchases)
          ? [...data.pendingPurchases]
          : [];
        const idx = purchases.findIndex((p) => p?.orderId === reqData.orderId);
        if (idx === -1) throw new Error('Card order not found.');

        const nowTs = Timestamp.now();
        const nowIso = nowTs.toDate().toISOString();
        const principal =
          Number(reqData.amount) || Number(purchases[idx].amount) || 0;

        purchases[idx] = {
          ...purchases[idx],
          returnRequested: false,
          capitalReturned: true,
          capitalReturnedAt: nowTs,
        };

        const history = Array.isArray(data.history) ? data.history : [];

        tx.update(reqRef, {
          status: 'approved',
          approvedAt: nowIso,
          updatedAt: serverTimestamp(),
        });

        tx.update(userRef, {
          pendingPurchases: purchases,
          availableFund: Number(
            ((Number(data.availableFund) || 0) + principal).toFixed(2)
          ),
          history: [
            {
              refId: reqDoc.id,
              type: 'Capital Returned',
              detail: `${
                reqData.cardName || purchases[idx].cardName || 'Capital Card'
              } principal credited after ${
                purchases[idx].lockInDays || 180
              }-day lock-in`,
              amount: principal,
              status: 'Completed',
              date: nowIso,
            },
            ...history,
          ].slice(0, 100),
          updatedAt: serverTimestamp(),
        });
      });

      setStatusMsg(`Capital return ${reqDoc.id} approved.`);
      await fetchUsers();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to approve capital return.');
    } finally {
      setBusyKey('');
    }
  };

  // Mark pending withdrawal request as paid
  const handleMarkWithdrawalPaid = async (targetUser, reqItem) => {
    const reqId = reqItem.requestId;
    const actionKey = `wdr_${targetUser.id}_${reqId}`;
    if (busyKey) return;
    setBusyKey(actionKey);
    setStatusMsg('');
    setErrorMsg('');

    try {
      const userRef = doc(db, 'users', targetUser.id);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists()) throw new Error('User not found.');
        const data = snap.data();

        const redeems = Array.isArray(data.pendingRedeems)
          ? [...data.pendingRedeems]
          : [];
        const idx = redeems.findIndex((r) => r?.requestId === reqId);
        if (idx === -1) throw new Error('Withdrawal request not found.');
        if (redeems[idx].status !== 'pending') {
          throw new Error(`Request is already ${redeems[idx].status}.`);
        }

        const payoutAmount =
          Number(redeems[idx].amount ?? redeems[idx].grossAmount) || 0;
        const nowIso = new Date().toISOString();

        redeems[idx] = {
          ...redeems[idx],
          status: 'paid',
          paidAt: nowIso,
        };

        const currentRedeemed = Number(data.redeemedGross) || 0;
        const history = Array.isArray(data.history) ? data.history : [];

        tx.update(userRef, {
          pendingRedeems: redeems,
          redeemedGross: Number((currentRedeemed + payoutAmount).toFixed(2)),
          history: [
            {
              refId: reqId,
              type: 'Withdrawal Paid',
              detail: `Settled to ${redeems[idx].destination}`,
              amount: -payoutAmount,
              status: 'Paid',
              date: nowIso,
            },
            ...history,
          ].slice(0, 100),
          updatedAt: serverTimestamp(),
        });
      });

      setStatusMsg(`Marked withdrawal ${reqId} as paid.`);
      await fetchUsers();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to settle withdrawal.');
    } finally {
      setBusyKey('');
    }
  };

  const handleReplyTicket = async (targetUser, ticketId, replyText) => {
    const cleanReply = String(replyText || '').trim();
    if (!cleanReply) return;
    const actionKey = `tkt_${targetUser.id}_${ticketId}`;
    if (busyKey) return;
    setBusyKey(actionKey);
    setErrorMsg('');
    setStatusMsg('');

    try {
      const tickets = Array.isArray(targetUser.supportTickets)
        ? [...targetUser.supportTickets]
        : [];
      const updatedTickets = tickets.map((t) =>
        t?.ticketId === ticketId
          ? {
              ...t,
              adminReply: cleanReply,
              status: 'resolved',
              repliedAt: new Date().toISOString(),
            }
          : t
      );

      await updateDoc(doc(db, 'users', targetUser.id), {
        supportTickets: updatedTickets,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(`Replied to ticket ${ticketId}.`);
      await fetchUsers();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to send reply.');
    } finally {
      setBusyKey('');
    }
  };

  const handleAdminLogout = async () => {
    await signOut(auth);
  };

  const pendingOrders = [];
  const pendingReturnRequests = returnRequests.filter(
    (r) => r && r.status === 'pending'
  );
  const pendingWithdrawals = [];
  const openTickets = [];

  for (const u of users) {
    const purchases = Array.isArray(u.pendingPurchases)
      ? u.pendingPurchases
      : [];
    for (const ord of purchases) {
      if (!ord) continue;
      if (ord.status === 'pending') {
        pendingOrders.push({ user: u, order: ord });
      }
    }

    const redeems = Array.isArray(u.pendingRedeems) ? u.pendingRedeems : [];
    for (const r of redeems) {
      if (r && r.status === 'pending') {
        pendingWithdrawals.push({ user: u, req: r });
      }
    }

    const tickets = Array.isArray(u.supportTickets) ? u.supportTickets : [];
    for (const t of tickets) {
      if (t && t.status === 'open') {
        openTickets.push({ user: u, ticket: t });
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#090D0C] text-white p-4 md:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h1 className="text-xl font-black text-[#F1D77A]">
              VYOM Admin Console
            </h1>
            <p className="text-xs text-zinc-400">
              Users: {users.length} • Pending Orders: {pendingOrders.length} •
              Capital Returns: {pendingReturnRequests.length} • Pending Payouts:{' '}
              {pendingWithdrawals.length}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchUsers}
              disabled={loadingUsers || Boolean(busyKey)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold disabled:opacity-50"
            >
              {loadingUsers ? 'Refreshing...' : 'Refresh'}
            </button>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-bold"
            >
              Sign Out
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-300">
            {statusMsg}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-300">
            {errorMsg}
          </div>
        )}

        {loadingUsers && users.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#101714] p-8 text-center text-xs text-zinc-400">
            Loading user records from Firestore...
          </div>
        ) : (
          <>
            {/* 1. PENDING CARD ORDERS */}
            <section className="rounded-2xl border border-white/10 bg-[#101714] p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-white">
                Pending Card Orders ({pendingOrders.length})
              </h2>
              {pendingOrders.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  No pending card orders.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pendingOrders.map(({ user: u, order }) => {
                    const approveKey = `approve_${u.id}_${order.orderId}`;
                    const rejectKey = `reject_${u.id}_${order.orderId}`;
                    return (
                      <div
                        key={`${u.id}_${order.orderId}`}
                        className="rounded-xl bg-[#090E0C] border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 text-xs">
                          <p className="font-bold text-white">
                            {u.fullName || u.email || u.id} — {order.cardName} (₹
                            {Number(order.amount || 0).toLocaleString('en-IN')})
                          </p>
                          <p className="text-[11px] font-mono text-zinc-400">
                            Order: {order.orderId} • UTR: {order.bankUtr || 'N/A'}{' '}
                            • Ref: {u.referredBy || 'None'}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleApproveOrder(u, order)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-400 text-black font-extrabold text-xs disabled:opacity-50"
                          >
                            {busyKey === approveKey
                              ? 'Approving...'
                              : 'Approve'}
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleRejectOrder(u, order)}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-200 font-bold text-xs disabled:opacity-50"
                          >
                            {busyKey === rejectKey ? 'Rejecting...' : 'Reject'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 2. CAPITAL RETURN REQUESTS (return_requests collection) */}
            <section className="rounded-2xl border border-white/10 bg-[#101714] p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-white">
                Matured Capital Return Requests ({pendingReturnRequests.length})
              </h2>
              {pendingReturnRequests.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  No pending capital return requests.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pendingReturnRequests.map((req) => {
                    const u = users.find((x) => x.id === req.uid);
                    const retKey = `retreq_${req.id}`;
                    return (
                      <div
                        key={req.id}
                        className="rounded-xl bg-[#090E0C] border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 text-xs">
                          <p className="font-bold text-white">
                            {u?.fullName || u?.email || req.uid} —{' '}
                            {req.cardName || 'Capital Card'} Principal: ₹
                            {Number(req.amount || 0).toLocaleString('en-IN')}
                          </p>
                          <p className="text-[11px] font-mono text-zinc-400">
                            Order: {req.orderId} • Payout UPI:{' '}
                            {req.destinationUpi || u?.upiId || 'Not set'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleApproveReturnRequest(req)}
                          className="px-3 py-1.5 rounded-lg bg-[#E5C158] text-black font-extrabold text-xs disabled:opacity-50"
                        >
                          {busyKey === retKey
                            ? 'Processing...'
                            : 'Complete Return'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 3. PENDING WITHDRAWALS */}
            <section className="rounded-2xl border border-white/10 bg-[#101714] p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-white">
                Pending Payout Requests ({pendingWithdrawals.length})
              </h2>
              {pendingWithdrawals.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  No pending payout requests.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pendingWithdrawals.map(({ user: u, req }) => {
                    const wdrKey = `wdr_${u.id}_${req.requestId}`;
                    return (
                      <div
                        key={`${u.id}_${req.requestId}`}
                        className="rounded-xl bg-[#090E0C] border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 text-xs">
                          <p className="font-bold text-white">
                            {u.fullName || u.email || u.id} — ₹
                            {Number(
                              req.amount || req.grossAmount || 0
                            ).toFixed(2)}
                          </p>
                          <p className="text-[11px] font-mono text-zinc-400">
                            ID: {req.requestId} •{' '}
                            {String(req.method || 'upi').toUpperCase()}:{' '}
                            {req.destination}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleMarkWithdrawalPaid(u, req)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-400 text-black font-extrabold text-xs disabled:opacity-50"
                        >
                          {busyKey === wdrKey ? 'Marking Paid...' : 'Mark Paid'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 4. OPEN SUPPORT TICKETS */}
            <section className="rounded-2xl border border-white/10 bg-[#101714] p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-white">
                Open Support Tickets ({openTickets.length})
              </h2>
              {openTickets.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  No open support tickets.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {openTickets.map(({ user: u, ticket }) => (
                    <div
                      key={`${u.id}_${ticket.ticketId}`}
                      className="rounded-xl bg-[#090E0C] border border-white/10 p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">
                          [{ticket.ticketId}] {ticket.subject}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">
                          {u.email || u.id}
                        </span>
                      </div>
                      <p className="text-zinc-300">{ticket.message}</p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() =>
                            handleReplyTicket(
                              u,
                              ticket.ticketId,
                              'Verified by support team. Please check your account status.'
                            )
                          }
                          className="px-3 py-1 rounded-lg bg-[#E5C158] text-black font-bold text-[11px] disabled:opacity-50"
                        >
                          Resolve &amp; Reply
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}