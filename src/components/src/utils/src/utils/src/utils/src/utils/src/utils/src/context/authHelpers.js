import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
  limit,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  LOCK_IN_DAYS,
  MONTHLY_RATE,
  LEVEL_1_REFERRAL_BONUS,
  LEVEL_2_REFERRAL_BONUS,
  MIN_WITHDRAWAL_AMOUNT,
  MAX_PENDING_ORDERS,
  MAX_PENDING_REDEEMS,
  MAX_SUPPORT_TICKETS,
  TIER_CONFIG,
} from '../utils/tierConfig';
import {
  getServerNowMs,
  setServerClockOffset,
  getServerClockOffset,
} from '../utils/serverClock';
import { generateUniqueId, generateReferralCode } from '../utils/idGenerator';
import {
  toEpochMs,
  getCardLockStatus,
  calculateUnlockedCardProfit,
} from '../utils/growthMath';

export function formatAuthError(err, fallback = 'Authentication failed.') {
  const code = err?.code || '';
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/user-not-found' ||
    code === 'auth/wrong-password'
  ) {
    return 'Invalid email or password. Please check your credentials or sign up first.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'This email is already registered. Please sign in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters long.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password or Google sign-in is disabled in Firebase Console.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before completing login.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return err?.message || fallback;
}

export function buildInitialProfile(
  fbUser,
  resolvedReferrerUid = '',
  cleanRef = '',
  fullName = ''
) {
  const isDefaultAdmin = fbUser.email === 'admin@vyom.network';
  return {
    uid: fbUser.uid,
    userIdNumber: fbUser.uid.slice(0, 8).toUpperCase(),
    email: fbUser.email || '',
    fullName: String(fullName || fbUser.displayName || '').trim(),
    phone: '',
    upiId: '',
    profileCompleted: false,
    role: isDefaultAdmin ? 'admin' : 'user',
    referralCode: generateReferralCode(fbUser.uid),
    referredBy: cleanRef || '',
    referredByUid:
      resolvedReferrerUid && resolvedReferrerUid !== fbUser.uid
        ? resolvedReferrerUid
        : '',
    activeCards: [],
    bonusUnlocked: false,
    customDeposits: [],
    availableFund: 0,
    redeemedGross: 0,
    referralEarnings: 0,
    referralCount: 0,
    secondaryCount: 0,
    creditedReferralOrders: {},
    pendingPurchases: [],
    pendingRedeems: [],
    supportTickets: [],
    history: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function syncServerClockOffset(uid) {
  if (!uid || getServerClockOffset() !== 0) return;
  try {
    const userRef = doc(db, 'users', uid);
    const beforeMs = Date.now();
    await updateDoc(userRef, { updatedAt: serverTimestamp() });
    const snap = await getDoc(userRef);
    const afterMs = Date.now();
    const serverMs = toEpochMs(snap.data()?.updatedAt);
    if (serverMs) {
      const midpointClientMs = Math.floor((beforeMs + afterMs) / 2);
      setServerClockOffset(serverMs - midpointClientMs);
    }
  } catch {}
}

export async function login(email, password) {
  const cleanEmail = String(email || '').trim();
  if (!cleanEmail || !password) {
    return { error: 'Please enter both email and password.' };
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    return { user: cred.user };
  } catch (err) {
    return { error: formatAuthError(err, 'Login failed.') };
  }
}

export async function signup(
  email,
  password,
  referralCodeInput = '',
  fullName = ''
) {
  const cleanEmail = String(email || '').trim();
  if (!cleanEmail || !password) {
    return { error: 'Please enter email and password.' };
  }
  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters.' };
  }
  try {
    const cleanRef = String(referralCodeInput || '').trim().toUpperCase();
    let resolvedReferrerUid = '';
    if (cleanRef) {
      try {
        const refSnap = await getDocs(
          query(
            collection(db, 'users'),
            where('referralCode', '==', cleanRef),
            limit(1)
          )
        );
        if (!refSnap.empty) resolvedReferrerUid = refSnap.docs[0].id;
      } catch {}
    }
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    const fbUser = cred.user;
    try {
      await setDoc(
        doc(db, 'users', fbUser.uid),
        buildInitialProfile(fbUser, resolvedReferrerUid, cleanRef, fullName)
      );
    } catch (profileErr) {
      console.error('Profile creation after signup failed:', profileErr);
    }
    return { user: fbUser };
  } catch (err) {
    return { error: formatAuthError(err, 'Registration failed.') };
  }
}

export async function loginWithGoogle(referralCodeInput = '') {
  try {
    const cleanRef = String(referralCodeInput || '').trim().toUpperCase();
    let resolvedReferrerUid = '';
    if (cleanRef) {
      try {
        const refSnap = await getDocs(
          query(
            collection(db, 'users'),
            where('referralCode', '==', cleanRef),
            limit(1)
          )
        );
        if (!refSnap.empty) resolvedReferrerUid = refSnap.docs[0].id;
      } catch {}
    }
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    const fbUser = cred.user;
    const userRef = doc(db, 'users', fbUser.uid);
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(
          userRef,
          buildInitialProfile(fbUser, resolvedReferrerUid, cleanRef)
        );
      }
    } catch (profileErr) {
      console.error('Profile creation after Google sign-in failed:', profileErr);
    }
    return { user: fbUser };
  } catch (err) {
    return { error: formatAuthError(err, 'Google sign-in failed.') };
  }
}

export async function resetPassword(email) {
  const cleanEmail = String(email || '').trim();
  if (!cleanEmail) return { error: 'Please enter your email address first.' };
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return { success: true, message: 'Password reset link sent to your email.' };
  } catch (err) {
    return { error: formatAuthError(err, 'Could not send reset email.') };
  }
}

export async function logout() {
  await signOut(auth);
}

export async function updateProfile(user, updates) {
  if (!user?.uid) return { error: 'Not signed in.' };
  try {
    const userRef = doc(db, 'users', user.uid);
    const sanitized = {};
    if (typeof updates.fullName === 'string')
      sanitized.fullName = updates.fullName.trim();
    if (typeof updates.phone === 'string') sanitized.phone = updates.phone.trim();
    if (typeof updates.upiId === 'string') sanitized.upiId = updates.upiId.trim();
    if (typeof updates.profileCompleted === 'boolean') {
      sanitized.profileCompleted = updates.profileCompleted;
    }
    sanitized.updatedAt = serverTimestamp();
    await updateDoc(userRef, sanitized);
    return { success: true };
  } catch (err) {
    return { error: err?.message || 'Failed to update profile.' };
  }
}

export async function submitCardOrder(
  user,
  cartItems,
  bankUtr,
  agreedDisclosure = false
) {
  if (!user?.uid) return { error: 'Please sign in first.' };
  if (!agreedDisclosure) {
    return { error: 'You must accept the 180-day lock-in and risk disclosure.' };
  }
  const cleanUtr = String(bankUtr || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (cleanUtr.length < 6) {
    return { error: 'Enter a valid UTR / Transaction ID (minimum 6 characters).' };
  }
  const normalizedItems = Array.isArray(cartItems) ? cartItems : [];
  if (normalizedItems.length === 0) {
    return { error: 'Select at least one card.' };
  }

  let txCommitted = false;
  try {
    const userRef = doc(db, 'users', user.uid);
    const utrRef = doc(db, 'used_utrs', cleanUtr);

    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('User profile not found.');
      const currentData = userSnap.data();
      const existingPurchases = Array.isArray(currentData.pendingPurchases)
        ? currentData.pendingPurchases
        : [];
      const existingHistory = Array.isArray(currentData.history)
        ? currentData.history
        : [];

      const pendingCount = existingPurchases.filter(
        (p) => p?.status === 'pending'
      ).length;
      const requestedCardCount = normalizedItems.reduce(
        (sum, item) =>
          sum + Math.max(1, Math.min(20, parseInt(item.qty ?? 1, 10) || 1)),
        0
      );
      if (pendingCount + requestedCardCount > MAX_PENDING_ORDERS) {
        throw new Error(
          `Maximum ${MAX_PENDING_ORDERS} pending card orders allowed at once.`
        );
      }

      const nowIso = new Date(getServerNowMs()).toISOString();
      const newOrders = [];
      const newHistoryEntries = [];

      for (const item of normalizedItems) {
        const srcTier = item?.tier || item;
        const tierMeta = TIER_CONFIG[srcTier?.id] || TIER_CONFIG.starter;
        const qty = Math.max(1, Math.min(20, parseInt(item.qty ?? 1, 10) || 1));
        for (let i = 0; i < qty; i += 1) {
          const orderId = generateUniqueId('ORD');
          newOrders.push({
            orderId,
            cardId: tierMeta.id,
            cardName: tierMeta.name,
            amount: tierMeta.capital,
            lockedRate: MONTHLY_RATE,
            lockInDays: LOCK_IN_DAYS,
            bankUtr: cleanUtr,
            status: 'pending',
            requestedAt: nowIso,
            activatedAt: null,
            reviewedAt: null,
            returnRequested: false,
            returnRequestedAt: null,
            capitalReturned: false,
            capitalReturnedAt: null,
            referralCredited: false,
            referralPayoutId: null,
            disclosureAccepted: true,
          });
          newHistoryEntries.push({
            refId: orderId,
            type: 'Card Order Submitted',
            detail: `${tierMeta.name} Card • UTR ${cleanUtr} (Pending Verification)`,
            amount: tierMeta.capital,
            status: 'Pending',
            date: nowIso,
          });
        }
      }

      tx.set(utrRef, {
        utr: cleanUtr,
        uid: user.uid,
        orderIds: newOrders.map((o) => o.orderId),
        createdAt: serverTimestamp(),
      });

      const historyCapacity = Math.max(0, 100 - existingHistory.length);
      const historyToAdd = newHistoryEntries.slice(0, historyCapacity);

      tx.update(userRef, {
        pendingPurchases: [...existingPurchases, ...newOrders],
        history: [...historyToAdd, ...existingHistory],
        updatedAt: serverTimestamp(),
      });
    });
    txCommitted = true;
    return { success: true };
  } catch (err) {
    if (txCommitted) {
      return {
        success: true,
        partialSync: true,
        message: 'Order recorded on server; syncing latest status...',
      };
    }
    return { error: err?.message || 'Could not submit card order.' };
  }
}

export async function approveCardOrder(user, targetUid, orderId) {
  if (!user?.uid) return { error: 'Admin authentication required.' };
  if (!targetUid || !orderId)
    return { error: 'Missing target user or order ID.' };
  let txCommitted = false;
  try {
    const targetRef = doc(db, 'users', targetUid);
    const initialTargetSnap = await getDoc(targetRef);
    if (!initialTargetSnap.exists())
      return { error: 'Target user not found.' };

    const initialTargetData = initialTargetSnap.data();
    let level1Uid = initialTargetData.referredByUid || null;
    if (!level1Uid && initialTargetData.referredBy) {
      const snap1 = await getDocs(
        query(
          collection(db, 'users'),
          where(
            'referralCode',
            '==',
            String(initialTargetData.referredBy).trim().toUpperCase()
          ),
          limit(1)
        )
      );
      if (!snap1.empty && snap1.docs[0].id !== targetUid)
        level1Uid = snap1.docs[0].id;
    }
    let level2Uid = null;
    if (level1Uid && level1Uid !== targetUid) {
      const l1PreSnap = await getDoc(doc(db, 'users', level1Uid));
      if (l1PreSnap.exists()) {
        const l1PreData = l1PreSnap.data();
        level2Uid = l1PreData.referredByUid || null;
        if (!level2Uid && l1PreData.referredBy) {
          const snap2 = await getDocs(
            query(
              collection(db, 'users'),
              where(
                'referralCode',
                '==',
                String(l1PreData.referredBy).trim().toUpperCase()
              ),
              limit(1)
            )
          );
          if (!snap2.empty) level2Uid = snap2.docs[0].id;
        }
        if (level2Uid === targetUid || level2Uid === level1Uid) level2Uid = null;
      } else {
        level1Uid = null;
      }
    }

    await runTransaction(db, async (tx) => {
      const targetSnap = await tx.get(targetRef);
      if (!targetSnap.exists()) throw new Error('Target user disappeared.');
      const tData = targetSnap.data();
      const purchases = Array.isArray(tData.pendingPurchases)
        ? [...tData.pendingPurchases]
        : [];
      const orderIndex = purchases.findIndex((o) => o?.orderId === orderId);
      if (orderIndex === -1) throw new Error('Order not found.');
      const order = purchases[orderIndex];
      if (order.status !== 'pending')
        throw new Error(`Order is already ${order.status}.`);

      const payoutKey = `${targetUid}_${orderId}`;
      const targetCreditedMap = tData.creditedReferralOrders || {};
      const alreadyCreditedOnTarget = Boolean(
        order.referralCredited || targetCreditedMap[payoutKey]
      );

      const level1Ref = level1Uid ? doc(db, 'users', level1Uid) : null;
      const level2Ref = level2Uid ? doc(db, 'users', level2Uid) : null;
      const [l1Snap, l2Snap] = await Promise.all([
        level1Ref ? tx.get(level1Ref) : Promise.resolve(null),
        level2Ref ? tx.get(level2Ref) : Promise.resolve(null),
      ]);

      const activationTs = Timestamp.now();
      const activationIso = activationTs.toDate().toISOString();

      purchases[orderIndex] = {
        ...order,
        status: 'approved',
        lockedRate: MONTHLY_RATE,
        lockInDays: LOCK_IN_DAYS,
        activatedAt: activationTs,
        reviewedAt: activationTs,
        referralCredited: true,
        referralPayoutId: payoutKey,
      };

      const targetHistory = Array.isArray(tData.history) ? tData.history : [];
      tx.update(targetRef, {
        pendingPurchases: purchases,
        creditedReferralOrders: { ...targetCreditedMap, [payoutKey]: true },
        history: [
          {
            refId: orderId,
            type: 'Capital Card Activated',
            detail: `${order.cardName} (${order.amount}) activated • 5%/mo • 180d lock-in`,
            amount: Number(order.amount) || 0,
            status: 'Active',
            date: activationIso,
          },
          ...targetHistory,
        ].slice(0, 100),
        updatedAt: serverTimestamp(),
      });

      if (!alreadyCreditedOnTarget && l1Snap && l1Snap.exists()) {
        const l1Data = l1Snap.data();
        const l1Credited = l1Data.creditedReferralOrders || {};
        if (!l1Credited[payoutKey]) {
          const l1History = Array.isArray(l1Data.history) ? l1Data.history : [];
          tx.update(level1Ref, {
            availableFund: Number(
              ((Number(l1Data.availableFund) || 0) + LEVEL_1_REFERRAL_BONUS).toFixed(2)
            ),
            referralEarnings: Number(
              (
                (Number(l1Data.referralEarnings) || 0) + LEVEL_1_REFERRAL_BONUS
              ).toFixed(2)
            ),
            referralCount: (Number(l1Data.referralCount) || 0) + 1,
            creditedReferralOrders: { ...l1Credited, [payoutKey]: true },
            history: [
              {
                refId: `REF1-${payoutKey}`,
                type: 'Level 1 Referral Bonus',
                detail: `Active card bonus for ${
                  tData.fullName || tData.email || targetUid
                } (${order.cardName})`,
                amount: LEVEL_1_REFERRAL_BONUS,
                status: 'Credited',
                date: activationIso,
              },
              ...l1History,
            ].slice(0, 100),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (!alreadyCreditedOnTarget && l2Snap && l2Snap.exists()) {
        const l2Data = l2Snap.data();
        const l2Credited = l2Data.creditedReferralOrders || {};
        if (!l2Credited[payoutKey]) {
          const l2History = Array.isArray(l2Data.history) ? l2Data.history : [];
          tx.update(level2Ref, {
            availableFund: Number(
              ((Number(l2Data.availableFund) || 0) + LEVEL_2_REFERRAL_BONUS).toFixed(2)
            ),
            referralEarnings: Number(
              (
                (Number(l2Data.referralEarnings) || 0) + LEVEL_2_REFERRAL_BONUS
              ).toFixed(2)
            ),
            secondaryCount: (Number(l2Data.secondaryCount) || 0) + 1,
            creditedReferralOrders: { ...l2Credited, [payoutKey]: true },
            history: [
              {
                refId: `REF2-${payoutKey}`,
                type: 'Level 2 Referral Bonus',
                detail: `Network active card bonus (${order.cardName})`,
                amount: LEVEL_2_REFERRAL_BONUS,
                status: 'Credited',
                date: activationIso,
              },
              ...l2History,
            ].slice(0, 100),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
    txCommitted = true;
    return { success: true };
  } catch (err) {
    if (txCommitted) {
      return {
        success: true,
        partialSync: true,
        message: 'Approval committed; refreshing list...',
      };
    }
    return { error: err?.message || 'Failed to approve order.' };
  }
}

export async function requestCardReturn(user, userData, orderId, payoutUpi = '') {
  if (!user?.uid) return { error: 'Please sign in first.' };
  if (!orderId) return { error: 'Invalid card order.' };
  try {
    const purchases = Array.isArray(userData?.pendingPurchases)
      ? userData.pendingPurchases
      : [];
    const cardOrder = purchases.find((o) => o?.orderId === orderId);
    if (!cardOrder) return { error: 'Card order not found.' };
    if (cardOrder.status !== 'approved')
      return { error: 'Card is not active yet.' };
    if (cardOrder.capitalReturned)
      return { error: 'Card capital has already been returned.' };

    const lockInfo = getCardLockStatus(cardOrder);
    if (!lockInfo.isUnlocked) {
      return {
        error: `Card capital is locked for ${lockInfo.remainingDays} more day(s) under the 180-day lock-in.`,
      };
    }

    const existingSnap = await getDocs(
      query(
        collection(db, 'return_requests'),
        where('uid', '==', user.uid),
        where('orderId', '==', orderId),
        where('status', '==', 'pending'),
        limit(1)
      )
    );
    if (!existingSnap.empty) {
      return { error: 'Capital return request has already been submitted.' };
    }

    const requestId = generateUniqueId('RET');
    const nowIso = new Date(getServerNowMs()).toISOString();
    const destUpi = String(payoutUpi || userData?.upiId || '').trim();

    await setDoc(doc(db, 'return_requests', requestId), {
      requestId,
      orderId,
      uid: user.uid,
      amount: Number(cardOrder.amount) || 0,
      cardName: cardOrder.cardName || 'Capital Card',
      destinationUpi: destUpi,
      status: 'pending',
      requestedAt: nowIso,
      createdAt: serverTimestamp(),
    });

    const userRef = doc(db, 'users', user.uid);
    const history = Array.isArray(userData?.history) ? userData.history : [];
    await updateDoc(userRef, {
      lastReturnRequestAt: serverTimestamp(),
      history: [
        {
          refId: requestId,
          type: 'Capital Return Requested',
          detail: `${cardOrder.cardName} principal return (${cardOrder.amount}) queued for admin approval`,
          amount: Number(cardOrder.amount) || 0,
          status: 'Pending Admin',
          date: nowIso,
        },
        ...history,
      ].slice(0, 100),
      updatedAt: serverTimestamp(),
    });

    return {
      success: true,
      message:
        'Capital withdrawal request sent to Admin for approval. Once approved, amount will be sent to your payout/wallet.',
    };
  } catch (err) {
    return { error: err?.message || 'Unable to submit capital return request.' };
  }
}

export async function requestWithdrawal(
  user,
  amount,
  method = 'upi',
  destination = ''
) {
  if (!user?.uid) return { error: 'Please sign in first.' };
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < MIN_WITHDRAWAL_AMOUNT)
    return { error: `Minimum withdrawal amount is ₹${MIN_WITHDRAWAL_AMOUNT}.` };
  const cleanDest = String(destination || '').trim();
  if (!cleanDest)
    return { error: 'Please provide a valid payout UPI ID or bank detail.' };

  let txCommitted = false;
  try {
    const userRef = doc(db, 'users', user.uid);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) throw new Error('Profile not found.');
      const data = snap.data();
      const pendingRedeems = Array.isArray(data.pendingRedeems)
        ? data.pendingRedeems
        : [];
      const activePending = pendingRedeems.filter((r) => r?.status === 'pending');
      if (activePending.length >= MAX_PENDING_REDEEMS)
        throw new Error(
          `Maximum ${MAX_PENDING_REDEEMS} pending payout requests allowed.`
        );
      const lockedPending = activePending.reduce(
        (sum, r) => sum + (Number(r?.amount ?? r?.grossAmount) || 0),
        0
      );
      const cardProfit = calculateUnlockedCardProfit(data);
      const availableFund = Number(data.availableFund) || 0;
      const redeemedGross = Number(data.redeemedGross) || 0;
      const maxWithdrawable = Math.max(
        0,
        Number(
          (availableFund + cardProfit - redeemedGross - lockedPending).toFixed(2)
        )
      );
      if (numericAmount > maxWithdrawable)
        throw new Error(
          `Insufficient withdrawable balance (Available: ₹${maxWithdrawable.toFixed(2)}).`
        );
      const reqId = generateUniqueId('WDR');
      const nowIso = new Date(getServerNowMs()).toISOString();
      const history = Array.isArray(data.history) ? data.history : [];
      tx.update(userRef, {
        pendingRedeems: [
          ...pendingRedeems,
          {
            requestId: reqId,
            amount: Number(numericAmount.toFixed(2)),
            grossAmount: Number(numericAmount.toFixed(2)),
            method: String(method || 'upi'),
            destination: cleanDest,
            status: 'pending',
            requestedAt: nowIso,
          },
        ],
        history: [
          {
            refId: reqId,
            type: 'Withdrawal Requested',
            detail: `Payout to ${cleanDest} (${method.toUpperCase()})`,
            amount: -Number(numericAmount.toFixed(2)),
            status: 'Pending',
            date: nowIso,
          },
          ...history,
        ].slice(0, 100),
        updatedAt: serverTimestamp(),
      });
    });
    txCommitted = true;
    return { success: true };
  } catch (err) {
    if (txCommitted) {
      return {
        success: true,
        partialSync: true,
        message: 'Withdrawal request recorded; syncing latest status...',
      };
    }
    return { error: err?.message || 'Could not submit withdrawal request.' };
  }
}

export async function submitSupportTicket(
  user,
  { subject = '', category = 'General', message = '' } = {}
) {
  if (!user?.uid) return { error: 'Please sign in first.' };
  const cleanSubject = String(subject || '').trim() || 'Support Request';
  const cleanCategory = String(category || 'General').trim();
  const cleanMessage = String(message || '').trim();
  if (cleanMessage.length < 4) {
    return { error: 'Please enter a message (at least 4 characters).' };
  }

  let txCommitted = false;
  try {
    const userRef = doc(db, 'users', user.uid);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) throw new Error('Profile not found.');
      const data = snap.data();
      const existingTickets = Array.isArray(data.supportTickets)
        ? data.supportTickets
        : [];
      const existingHistory = Array.isArray(data.history) ? data.history : [];
      const ticketId = generateUniqueId('TKT');
      const nowIso = new Date(getServerNowMs()).toISOString();
      tx.update(userRef, {
        supportTickets: [
          {
            ticketId,
            uid: user.uid,
            subject: cleanSubject,
            category: cleanCategory,
            message: cleanMessage,
            status: 'open',
            createdAt: nowIso,
          },
          ...existingTickets,
        ].slice(0, MAX_SUPPORT_TICKETS),
        history: [
          {
            refId: ticketId,
            type: 'Support Ticket Created',
            detail: `${cleanCategory}: ${cleanSubject}`,
            amount: 0,
            status: 'Open',
            date: nowIso,
          },
          ...existingHistory,
        ].slice(0, 100),
        updatedAt: serverTimestamp(),
      });
    });
    txCommitted = true;
    return { success: true, message: 'Support ticket submitted.' };
  } catch (err) {
    if (txCommitted) {
      return {
        success: true,
        partialSync: true,
        message: 'Ticket recorded on server; syncing status...',
      };
    }
    return { error: err?.message || 'Could not submit support ticket.' };
  }
}