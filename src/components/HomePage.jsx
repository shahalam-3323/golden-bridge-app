import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Bell,
  Copy,
  Check,
  X,
  Wallet,
  CreditCard,
  Users,
  History,
  UserCheck,
  ShieldCheck,
  LogOut,
  ArrowUpRight,
  Send,
  AlertCircle,
  LifeBuoy,
  Lock,
} from 'lucide-react';
import RedeemAndSupport from './RedeemAndSupport';
import {
  calculateLiveCardGrowth,
  calculateUnlockedCardProfit,
  getCardLockStatus,
  toEpochMs,
  LOCK_IN_DAYS,
  MONTHLY_RATE,
  LEVEL_1_REFERRAL_BONUS,
  LEVEL_2_REFERRAL_BONUS,
} from '../context/AuthContext';

const VYOM_PAYMENT_UPI = '9808669522@ybl';
const VYOM_PAYEE_NAME = 'SHAH ALAM ANSARI';
const CART_STORAGE_KEY = 'vyom_cart_checkout_v1';
const NOTIF_READ_STORAGE_KEY = 'vyom_notif_last_seen_v1';

const DEFAULT_TIERS = [
  {
    id: 'starter',
    badge: 'TIER I',
    name: 'Starter',
    capital: 2000,
    rate: MONTHLY_RATE,
    gradient: 'from-[#062C2B] via-[#071D1E] to-[#080C0E]',
    border: 'border-emerald-400/60',
    accent: '#34D399',
    note: 'Entry capital card • 5% monthly • 180d lock-in',
  },
  {
    id: 'growth',
    badge: 'TIER II',
    name: 'Growth',
    capital: 5000,
    rate: MONTHLY_RATE,
    gradient: 'from-[#1E293B] via-[#131924] to-[#0A0D12]',
    border: 'border-slate-400/50',
    accent: '#E2E8F0',
    note: 'Growth capital card • 5% monthly • 180d lock-in',
  },
  {
    id: 'elite',
    badge: 'TIER III',
    name: 'Elite',
    capital: 10000,
    rate: MONTHLY_RATE,
    gradient: 'from-[#1F2429] via-[#13161A] to-[#090A0C]',
    border: 'border-zinc-400/50',
    accent: '#F4F4F5',
    note: 'Elite capital card • 5% monthly • 180d lock-in',
  },
  {
    id: 'prime',
    badge: 'TIER IV',
    name: 'Prime',
    capital: 50000,
    rate: MONTHLY_RATE,
    gradient: 'from-[#29220A] via-[#171409] to-[#0B0B08]',
    border: 'border-amber-400/55',
    accent: '#FCD34D',
    note: 'Prime capital card • 5% monthly • 180d lock-in',
  },
  {
    id: 'signature',
    badge: 'TIER V',
    name: 'Signature',
    capital: 100000,
    rate: MONTHLY_RATE,
    gradient: 'from-[#2A200B] via-[#171208] to-[#0B0A08]',
    border: 'border-[#F0A818]/75',
    accent: '#F0A818',
    note: 'Signature capital card • 5% monthly • 180d lock-in',
  },
];

const formatINR = (val, decimals = 2) => {
  const num = Number(val) || 0;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
};

export default function HomePage({ authContext, onOpenDeposit, onOpenWithdraw }) {
  const auth = authContext || {};
  const {
    user,
    userData,
    userProfile,
    logout,
    updateProfile,
    submitCardOrder,
    requestCardReturn,
    TIER_CONFIG,
  } = auth;

  const activeProfile = userProfile || userData || null;

  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedCardId, setSelectedCardId] = useState('starter');
  const [ledgerFilter, setLedgerFilter] = useState('all');

  const [showRedeemView, setShowRedeemView] = useState(false);
  const [supportInitialTab, setSupportInitialTab] = useState('redeem');

  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isLedgerOpen, setIsLedgerOpen] = useState(false);

  const [lastSeenNotifSig, setLastSeenNotifSig] = useState(() => {
    try {
      return localStorage.getItem(NOTIF_READ_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  // Sync profile inputs once per uid/modal open so background snapshots never overwrite typing (BUG-09)
  const [profileNameInput, setProfileNameInput] = useState('');
  const [profilePhoneInput, setProfilePhoneInput] = useState('');
  const [profileUpiInput, setProfileUpiInput] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const syncedProfileUidRef = useRef(null);

  const [isCardModalOpen, setIsCardModalOpen] = useState(false);
  const [cartQuantities, setCartQuantities] = useState({
    starter: 0,
    growth: 0,
    elite: 0,
    prime: 0,
    signature: 0,
  });
  const [utrInput, setUtrInput] = useState('');
  const [agreedDisclosure, setAgreedDisclosure] = useState(false);
  const [cardOrderLoading, setCardOrderLoading] = useState(false);
  const [cardOrderError, setCardOrderError] = useState('');

  const [lockAlertModal, setLockAlertModal] = useState(null);
  const [returnResultModal, setReturnResultModal] = useState(null);
  const [returningOrderId, setReturningOrderId] = useState(null);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [tgUser, setTgUser] = useState(null);

  useEffect(() => {
    try {
      const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
      if (!tg) return;
      tg.ready?.();
      tg.expand?.();
      tg.setHeaderColor?.('#090D0C');
      tg.setBackgroundColor?.('#090D0C');
      if (tg.initDataUnsafe?.user) {
        setTgUser(tg.initDataUnsafe.user);
      }
    } catch {
      // Safe fallback outside Telegram
    }
  }, []);

  useEffect(() => {
    const uid = activeProfile?.uid || user?.uid || null;
    if (!activeProfile || !uid) return;
    if (syncedProfileUidRef.current !== uid) {
      setProfileNameInput(activeProfile.fullName || '');
      setProfilePhoneInput(activeProfile.phone || '');
      setProfileUpiInput(activeProfile.upiId || '');
      syncedProfileUidRef.current = uid;
    }
  }, [activeProfile, user?.uid]);

  useEffect(() => {
    if (!isProfileOpen || !activeProfile) return;
    setProfileNameInput((prev) => (prev === '' && activeProfile.fullName ? activeProfile.fullName : prev));
    setProfilePhoneInput((prev) => (prev === '' && activeProfile.phone ? activeProfile.phone : prev));
    setProfileUpiInput((prev) => (prev === '' && activeProfile.upiId ? activeProfile.upiId : prev));
  }, [isProfileOpen, activeProfile]);

  useEffect(() => {
    try {
      const savedRaw = localStorage.getItem(CART_STORAGE_KEY);
      if (!savedRaw) return;
      const saved = JSON.parse(savedRaw);
      if (saved?.quantities && typeof saved.quantities === 'object') {
        setCartQuantities((prev) => ({ ...prev, ...saved.quantities }));
      }
      if (typeof saved?.utr === 'string' && saved.utr) {
        setUtrInput(saved.utr);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      const hasAnyQty = Object.values(cartQuantities).some((q) => (Number(q) || 0) > 0);
      if (!hasAnyQty && !utrInput) {
        localStorage.removeItem(CART_STORAGE_KEY);
        return;
      }
      localStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify({
          quantities: cartQuantities,
          utr: utrInput,
          updatedAt: Date.now(),
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [cartQuantities, utrInput]);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const triggerHaptic = (style = 'light') => {
    try {
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.(style);
    } catch {
      // Ignore outside Telegram
    }
  };

  const tiers = useMemo(() => {
    return DEFAULT_TIERS.map((t) => {
      const override = TIER_CONFIG?.[t.id];
      return override
        ? {
            ...t,
            capital: Number(override.capital) || t.capital,
            rate: Number(override.monthlyRate) || MONTHLY_RATE,
          }
        : t;
    });
  }, [TIER_CONFIG]);

  const displayName =
    activeProfile?.fullName ||
    activeProfile?.name ||
    (tgUser ? [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') : '') ||
    user?.displayName ||
    (user?.email ? user.email.split('@')[0] : 'Member');

  const userIdentityLine = tgUser?.username
    ? `@${tgUser.username}`
    : tgUser?.id
      ? `ID: ${tgUser.id}`
      : activeProfile?.userIdNumber
        ? `ID: ${activeProfile.userIdNumber}`
        : user?.uid
          ? `ID: ${user.uid.slice(0, 8).toUpperCase()}`
          : user?.email || 'Verified Member';

  const handleTag = tgUser?.username ? `@${tgUser.username}` : user?.email || userIdentityLine;

  // Owned cards ONLY: exclude rejected & capital-returned orders (BUG-04);
  // keep lock-in & return controls strictly for approved cards (BUG-10)
  const ownedCardsList = useMemo(() => {
    const purchases = Array.isArray(activeProfile?.pendingPurchases)
      ? activeProfile.pendingPurchases
      : [];

    return purchases
      .filter((ord) => ord && ord.status !== 'rejected' && !ord.capitalReturned)
      .map((ord, idx) => {
        const tierMeta = tiers.find((t) => t.id === ord.cardId) || tiers[0];
        const isApproved = ord.status === 'approved';
        const lockStatus = isApproved
          ? getCardLockStatus(ord, nowTick)
          : { isUnlocked: false, remainingDays: Number(ord.lockInDays) || LOCK_IN_DAYS };
        const activatedMs = toEpochMs(ord.activatedAt) ?? toEpochMs(ord.reviewedAt);

        return {
          uid: ord.orderId || `ord-${idx}`,
          orderId: ord.orderId,
          cardId: tierMeta.id,
          name: ord.cardName || tierMeta.name,
          badge: tierMeta.badge,
          capital: Number(ord.amount) || tierMeta.capital,
          rate: Number(ord.lockedRate) || MONTHLY_RATE,
          gradient: tierMeta.gradient,
          border: tierMeta.border,
          accent: tierMeta.accent,
          status: isApproved ? 'active' : 'pending',
          activatedAtMs: activatedMs,
          requestedAt: ord.requestedAt,
          bankUtr: ord.bankUtr || '',
          lockInDays: Number(ord.lockInDays) || LOCK_IN_DAYS,
          isUnlocked: isApproved ? lockStatus.isUnlocked : false,
          remainingDays: isApproved ? lockStatus.remainingDays : Number(ord.lockInDays) || LOCK_IN_DAYS,
          returnRequested: Boolean(ord.returnRequested),
        };
      });
  }, [activeProfile?.pendingPurchases, tiers, nowTick]);

  const rejectedOrdersList = useMemo(() => {
    const purchases = Array.isArray(activeProfile?.pendingPurchases)
      ? activeProfile.pendingPurchases
      : [];
    return purchases.filter((ord) => ord && ord.status === 'rejected');
  }, [activeProfile?.pendingPurchases]);

  const activeOwnedCards = ownedCardsList.filter((c) => c.status === 'active');
  const pendingOwnedCards = ownedCardsList.filter((c) => c.status === 'pending');

  const cartSummary = useMemo(() => {
    const items = tiers
      .map((tier) => {
        const qty = Math.max(0, parseInt(cartQuantities[tier.id] ?? 0, 10) || 0);
        return {
          tier,
          qty,
          subtotal: qty * tier.capital,
        };
      })
      .filter((row) => row.qty > 0);

    const totalItems = items.reduce((sum, row) => sum + row.qty, 0);
    const totalAmount = items.reduce((sum, row) => sum + row.subtotal, 0);

    return { items, totalItems, totalAmount };
  }, [tiers, cartQuantities]);

  const netLiveGrowth = useMemo(
    () => calculateLiveCardGrowth(activeProfile, nowTick),
    [activeProfile, nowTick]
  );

  const maturedCardProfit = useMemo(
    () => calculateUnlockedCardProfit(activeProfile, nowTick),
    [activeProfile, nowTick]
  );

  const pendingRedeemsList = Array.isArray(activeProfile?.pendingRedeems)
    ? activeProfile.pendingRedeems.filter((r) => r?.status === 'pending')
    : [];
  const lockedPendingAmount = pendingRedeemsList.reduce(
    (sum, r) => sum + (Number(r?.amount ?? r?.grossAmount) || 0),
    0
  );
  const withdrawableBalance = Math.max(
    0,
    Number(
      (
        Number(activeProfile?.availableFund ?? 0) +
        maturedCardProfit -
        Number(activeProfile?.redeemedGross ?? 0) -
        lockedPendingAmount
      ).toFixed(2)
    )
  );

  const referralCode =
    activeProfile?.referralCode ||
    activeProfile?.refCode ||
    (user?.uid ? `VYOM-${user.uid.slice(0, 6).toUpperCase()}` : 'VYOM-NODE');

  const inviteUrl = `${
    typeof window !== 'undefined' ? window.location.origin : 'https://vyom-network.vercel.app'
  }?ref=${referralCode}`;

  const directJoins = Number(activeProfile?.referralCount ?? 0);
  const secondaryJoins = Number(activeProfile?.secondaryCount ?? 0);

  const notifications = useMemo(() => {
    const items = [];
    pendingOwnedCards.forEach((ord) => {
      items.push({
        id: `pending-${ord.orderId}`,
        category: 'Pending',
        tone: 'amber',
        title: `Verification Pending • ${formatINR(ord.capital, 0)}`,
        desc: `Order ${ord.orderId} is awaiting admin activation (${ord.lockInDays}-day lock-in starts on approval).`,
        time: 'In Review',
      });
    });

    rejectedOrdersList.forEach((ord) => {
      items.push({
        id: `rejected-${ord.orderId}`,
        category: 'Rejected',
        tone: 'rose',
        title: `Order Rejected • ${formatINR(ord.amount, 0)}`,
        desc: `Order ${ord.orderId} (UTR ${ord.bankUtr || 'N/A'}) was rejected. Check UTR or contact Help & Support.`,
        time: 'Rejected',
      });
    });

    const rawHistory = Array.isArray(activeProfile?.history) ? activeProfile.history : [];
    rawHistory.slice(0, 5).forEach((h, idx) => {
      items.push({
        id: h.refId || `act-${idx}`,
        category: 'Update',
        tone: 'emerald',
        title: h.type || 'Account Update',
        desc: h.detail || 'Recorded on your VYOM account.',
        time: h.date
          ? new Date(h.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
          : 'Recent',
      });
    });

    return items;
  }, [pendingOwnedCards, rejectedOrdersList, activeProfile?.history]);

  const notifSignature = useMemo(() => notifications.map((n) => n.id).join('|'), [notifications]);
  const hasUnreadNotifications = notifications.length > 0 && lastSeenNotifSig !== notifSignature;

  const handleOpenNotifications = () => {
    triggerHaptic('medium');
    setIsNotifOpen(true);
    setLastSeenNotifSig(notifSignature);
    try {
      localStorage.setItem(NOTIF_READ_STORAGE_KEY, notifSignature);
    } catch {
      // Ignore
    }
  };

  const ledgerItems = useMemo(() => {
    const rawHistory = Array.isArray(activeProfile?.history) ? activeProfile.history : [];
    if (rawHistory.length > 0) {
      return rawHistory.map((item, idx) => {
        const amt = Number(item.amount ?? 0);
        const rawType = String(item.type || item.title || '').toLowerCase();
        const isWithdrawal = amt < 0 || rawType.includes('withdraw') || rawType.includes('settlement');
        return {
          id: item.refId || item.id || `ledger-${idx}`,
          title: item.type || item.title || 'Account Activity',
          detail: item.detail || item.note || 'VYOM Record',
          amount: Math.abs(amt),
          isWithdrawal,
          status: item.status || 'Verified',
          date: item.date ? new Date(item.date).toLocaleDateString('en-IN') : 'Recent',
        };
      });
    }
    return [
      {
        id: 'account-ready',
        title: 'VYOM Account Ready',
        detail: 'Activate a Capital Card to start per-second growth.',
        amount: 0,
        isWithdrawal: false,
        status: 'Ready',
        date: 'Today',
      },
    ];
  }, [activeProfile?.history]);

  const filteredLedger = useMemo(() => {
    if (ledgerFilter === 'credits') return ledgerItems.filter((i) => !i.isWithdrawal);
    if (ledgerFilter === 'withdrawals') return ledgerItems.filter((i) => i.isWithdrawal);
    return ledgerItems;
  }, [ledgerItems, ledgerFilter]);

  const showToast = (message) => {
    setToastMsg(message);
    setTimeout(() => setToastMsg(''), 2600);
  };

  const copyText = async (text, type) => {
    triggerHaptic('light');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      if (type === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
        showToast('Invite code copied');
      } else if (type === 'upi') {
        showToast('UPI ID copied');
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
        showToast('Invite link copied');
      }
    } catch {
      showToast('Unable to copy');
    }
  };

  const handleTelegramShare = () => {
    triggerHaptic('medium');
    const shareText = `Join me on VYOM Network! Use my invite code ${referralCode}:`;
    const tgShareUrl = `https://t.me/share/url?url=${encodeURIComponent(
      inviteUrl
    )}&text=${encodeURIComponent(shareText)}`;
    try {
      if (window.Telegram?.WebApp?.openTelegramLink) {
        window.Telegram?.WebApp?.openTelegramLink(tgShareUrl);
      } else {
        window.open(tgShareUrl, '_blank', 'noopener,noreferrer');
      }
    } catch {
      copyText(inviteUrl, 'link');
    }
  };

  const updateCartQty = (tierId, delta) => {
    triggerHaptic('light');
    setCartQuantities((prev) => {
      const current = Math.max(0, parseInt(prev[tierId] ?? 0, 10) || 0);
      const next = Math.max(0, Math.min(20, current + delta));
      return { ...prev, [tierId]: next };
    });
  };

  const handleLaunchUpiIntent = () => {
    if (cartSummary.totalAmount <= 0) {
      setCardOrderError('Please select at least one card first.');
      return;
    }
    triggerHaptic('medium');
    setCardOrderError('');
    const upiIntentUrl = `upi://pay?pa=${encodeURIComponent(
      VYOM_PAYMENT_UPI
    )}&pn=${encodeURIComponent(VYOM_PAYEE_NAME)}&am=${encodeURIComponent(
      String(cartSummary.totalAmount)
    )}&cu=INR`;

    try {
      window.location.href = upiIntentUrl;
    } catch {
      copyText(VYOM_PAYMENT_UPI, 'upi');
    }
  };

  const handleOpenCardOrder = (tier = null, ensureTierSelected = false) => {
    triggerHaptic('medium');
    if (typeof onOpenDeposit === 'function') {
      onOpenDeposit(tier);
      return;
    }
    const resolvedTier = tier || inspectedCard || tiers[0];
    if (resolvedTier?.id) {
      setCartQuantities((prev) => {
        if (ensureTierSelected) {
          return {
            ...prev,
            [resolvedTier.id]: Math.max(1, parseInt(prev[resolvedTier.id] ?? 0, 10) || 0),
          };
        }
        const hasExisting = Object.values(prev).some((q) => (Number(q) || 0) > 0);
        if (hasExisting) return prev;
        return { ...prev, [resolvedTier.id]: 1 };
      });
    }
    setAgreedDisclosure(false);
    setCardOrderError('');
    setIsCardModalOpen(true);
  };

  const handleSubmitCardOrder = async (e) => {
    e.preventDefault();
    if (cardOrderLoading) return;
    setCardOrderError('');

    if (cartSummary.items.length === 0) {
      setCardOrderError('Please select at least one card in your cart.');
      return;
    }
    if (!agreedDisclosure) {
      setCardOrderError('Please tick "I Agree" to accept the 180-day lock-in and risk disclosure.');
      return;
    }

    const cleanUtr = utrInput.trim();
    if (cleanUtr.length < 6) {
      setCardOrderError('Please enter a valid UTR / Transaction ID (min 6 characters).');
      return;
    }

    if (typeof submitCardOrder !== 'function') {
      setCardOrderError('Card order service is not connected.');
      return;
    }

    setCardOrderLoading(true);
    try {
      const res = await submitCardOrder(cartSummary.items, cleanUtr, agreedDisclosure);
      if (res?.error) {
        setCardOrderError(res.error);
      } else {
        triggerHaptic('medium');
        setIsCardModalOpen(false);
        setUtrInput('');
        setAgreedDisclosure(false);
        setCartQuantities({
          starter: 0,
          growth: 0,
          elite: 0,
          prime: 0,
          signature: 0,
        });
        localStorage.removeItem(CART_STORAGE_KEY);
        showToast(
          res?.partialSync
            ? 'Order recorded; syncing latest status...'
            : 'Order submitted • Pending admin activation'
        );
      }
    } catch (err) {
      setCardOrderError(err?.message || 'Could not submit card order.');
    } finally {
      setCardOrderLoading(false);
    }
  };

  const handleCardReturnClick = async (cardItem) => {
    triggerHaptic('medium');

    if (cardItem.status !== 'active') {
      setLockAlertModal({
        cardName: cardItem.name,
        oneLineInfo: `${cardItem.name} is still pending admin activation; ${cardItem.lockInDays}-day lock-in starts after activation.`,
        supportNote: 'For more information about activation and lock-in rules, please visit Help & Support.',
      });
      return;
    }

    if (!cardItem.isUnlocked) {
      setLockAlertModal({
        cardName: cardItem.name,
        oneLineInfo: `Card capital is locked for ${cardItem.lockInDays} days (${cardItem.remainingDays} days left).`,
        supportNote: 'For more information about lock-in rules, please visit Help & Support.',
      });
      return;
    }

    if (cardItem.returnRequested) {
      showToast('Capital return request already sent to Admin');
      return;
    }

    if (typeof requestCardReturn !== 'function') {
      showToast('Capital return service unavailable');
      return;
    }

    setReturningOrderId(cardItem.orderId);
    try {
      const res = await requestCardReturn(cardItem.orderId, activeProfile?.upiId);
      if (res?.error) {
        showToast(res.error);
      } else {
        setReturnResultModal({
          cardName: cardItem.name,
          capital: cardItem.capital,
          message:
            res.message ||
            'Capital withdrawal request sent to Admin for approval. Once approved, amount will be sent to your payout/wallet.',
        });
      }
    } finally {
      setReturningOrderId(null);
    }
  };

  const openHelpAndSupport = () => {
    setLockAlertModal(null);
    setSupportInitialTab('support');
    setShowRedeemView(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (profileSaving || typeof updateProfile !== 'function') return;
    setProfileSaving(true);
    try {
      const res = await updateProfile({
        fullName: profileNameInput,
        phone: profilePhoneInput,
        upiId: profileUpiInput,
        profileCompleted: Boolean(profileNameInput.trim() && profileUpiInput.trim()),
      });
      if (res?.error) {
        showToast(res.error);
      } else {
        triggerHaptic('medium');
        showToast('Profile details saved');
      }
    } finally {
      setProfileSaving(false);
    }
  };

  const handleOpenWithdraw = () => {
    triggerHaptic('medium');
    if (typeof onOpenWithdraw === 'function') {
      onOpenWithdraw();
      return;
    }
    setSupportInitialTab('redeem');
    setShowRedeemView(true);
  };

  const inspectedCard = tiers.find((t) => t.id === selectedCardId) || tiers[0];

  if (showRedeemView) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#090D0C] text-white overflow-y-auto flex flex-col">
        <div className="w-full max-w-md mx-auto flex-1 px-4 py-4 pb-12">
          <RedeemAndSupport
            initialSection={supportInitialTab}
            onBack={() => setShowRedeemView(false)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full bg-[#090D0C] text-white font-sans antialiased selection:bg-[#D4AF37] selection:text-black flex flex-col justify-between overflow-hidden relative select-none">
      <div className="fixed -top-24 left-1/2 -translate-x-1/2 w-[min(92vw,440px)] h-56 bg-emerald-500/[0.10] blur-[100px] rounded-full pointer-events-none z-0" />
      <div className="fixed top-28 left-1/2 -translate-x-1/2 w-[320px] h-[200px] bg-[#D4AF37]/[0.08] blur-[95px] rounded-full pointer-events-none z-0" />

      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-[#101714] border border-[#D4AF37]/60 text-[#F1D77A] px-4 py-1.5 rounded-full text-[11px] font-bold shadow-2xl whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      {/* 1. TOP HEADER BAR */}
      <header className="w-full max-w-md mx-auto px-4 pt-3 pb-2.5 flex items-center justify-between border-b border-white/[0.07] relative z-30 shrink-0">
        <button
          type="button"
          onClick={() => {
            triggerHaptic('light');
            setIsProfileOpen(true);
          }}
          className="flex items-center gap-2.5 min-w-0 text-left active:scale-95 transition"
        >
          <div className="w-9 h-9 rounded-full border border-[#D4AF37]/60 bg-gradient-to-br from-[#F6D978] via-[#C99A22] to-[#76520C] flex items-center justify-center text-[#111711] font-extrabold text-xs shadow-[0_0_18px_rgba(212,175,55,0.22)] shrink-0">
            {displayName.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-extrabold text-white truncate">{displayName}</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
            </div>
            <p className="text-[10px] text-[#9AA69D] truncate font-mono">{userIdentityLine}</p>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setIsLedgerOpen(true);
            }}
            aria-label="History"
            className="w-9 h-9 rounded-full border border-white/[0.09] bg-white/[0.035] flex items-center justify-center text-[#C6CFC8] hover:border-[#D4AF37]/50 hover:text-white transition active:scale-95"
          >
            <History className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleOpenNotifications}
            aria-label="Notifications"
            className={`relative h-9 px-2.5 rounded-full border flex items-center gap-1.5 transition active:scale-95 ${
              hasUnreadNotifications
                ? 'border-emerald-400/60 bg-emerald-500/[0.12] text-white shadow-[0_0_18px_rgba(52,211,153,0.28)]'
                : 'border-white/[0.09] bg-white/[0.035] text-[#C6CFC8] hover:border-[#D4AF37]/50 hover:text-white'
            }`}
          >
            <Bell
              className={`w-4 h-4 ${hasUnreadNotifications ? 'text-emerald-300' : 'text-current'}`}
            />
            <span className="text-[10px] font-extrabold font-mono text-emerald-300">
              {notifications.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setIsRulesOpen(true);
            }}
            className="h-9 px-3 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/[0.08] text-[10px] font-bold text-[#F1D77A] hover:bg-[#D4AF37]/15 transition active:scale-95"
          >
            Rules
          </button>
        </div>
      </header>

      {/* 2. MAIN VIEWPORT */}
      <main className="flex-1 w-full max-w-md mx-auto px-4 flex flex-col justify-start pt-2 pb-2 overflow-y-auto relative z-10">
        {activeTab === 'dashboard' && (
          <div className="flex flex-col space-y-3 py-1">
            <section className="rounded-3xl border border-white/75 bg-gradient-to-br from-[#F8FAFC] via-[#E2E8F0] to-[#CBD5E1] p-5 shadow-[0_22px_50px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.95)] flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-center justify-between relative z-10">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-slate-600">
                  Net Growth
                </span>
                <span className="text-[10px] font-mono font-bold text-emerald-700">
                  5.00% / mo
                </span>
              </div>

              <div className="my-5 text-center relative z-10">
                <p className="font-mono text-[clamp(30px,9vw,40px)] font-black tracking-tight text-slate-950 leading-none tabular-nums">
                  +{formatINR(netLiveGrowth, 4)}
                </p>
              </div>
            </section>

            {/* REJECTED ORDERS NOTICE BANNER (BUG-04) */}
            {rejectedOrdersList.length > 0 && (
              <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold text-rose-300">
                    {rejectedOrdersList.length} Card Order(s) Rejected
                  </p>
                  <p className="text-[10px] text-rose-200/80 truncate">
                    Check UTR details or open Help &amp; Support for assistance.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openHelpAndSupport}
                  className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/30 text-[10px] font-bold text-rose-200 shrink-0"
                >
                  Support
                </button>
              </div>
            )}

            {/* OWNED CARDS LIST (ACTIVE & PENDING ONLY) */}
            {ownedCardsList.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                    Your Cards ({ownedCardsList.length})
                  </span>
                </div>

                <div className="space-y-2.5">
                  {ownedCardsList.map((card) => {
                    const isPending = card.status === 'pending';
                    const activeDateStr = isPending
                      ? 'Pending Activation'
                      : card.activatedAtMs
                        ? new Date(card.activatedAtMs).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : 'Active';

                    return (
                      <div
                        key={card.uid}
                        className={`rounded-2xl bg-gradient-to-br ${card.gradient} border ${card.border} p-3.5 shadow-lg space-y-2.5`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                style={{ color: card.accent }}
                                className="text-sm font-black tracking-wide"
                              >
                                {card.name}
                              </span>
                              <span
                                className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full border ${
                                  isPending
                                    ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                                    : 'bg-emerald-400/20 text-emerald-300 border-emerald-400/40'
                                }`}
                              >
                                {isPending ? 'Pending' : 'Active'}
                              </span>
                            </div>
                            <p className="text-base font-mono font-black text-white mt-0.5">
                              {formatINR(card.capital, 0)}
                            </p>
                          </div>

                          <div className="text-right text-[10px] font-mono">
                            <p className="text-[#E5C158] font-bold">
                              {(card.rate * 100).toFixed(0)}% p.m.
                            </p>
                            <p className="text-zinc-300">
                              {isPending ? 'Starts on Activation' : `${card.lockInDays} Days Lock-in`}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono text-zinc-400">
                            {isPending ? 'Status:' : 'Active Date:'}{' '}
                            <strong className="text-zinc-200">{activeDateStr}</strong>
                          </span>

                          {!isPending && (
                            <button
                              type="button"
                              disabled={!card.isUnlocked || returningOrderId === card.orderId}
                              onClick={() => handleCardReturnClick(card)}
                              className={`px-3 py-1.5 rounded-xl text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 transition ${
                                card.isUnlocked
                                  ? 'bg-[#E5C158] text-black hover:opacity-95 active:scale-95'
                                  : 'bg-white/[0.06] text-zinc-400 border border-white/10 opacity-75'
                              }`}
                            >
                              {!card.isUnlocked && <Lock className="w-3 h-3" />}
                              <span>
                                {card.returnRequested
                                  ? 'Return Requested'
                                  : returningOrderId === card.orderId
                                    ? 'Submitting...'
                                    : 'Return'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <button
              type="button"
              onClick={() => handleOpenCardOrder(inspectedCard)}
              className="w-full min-h-[46px] bg-gradient-to-r from-[#F1D77A] via-[#D8B342] to-[#B98513] text-[#17130A] font-extrabold py-3 px-4 rounded-xl text-xs shadow-[0_8px_25px_rgba(212,175,55,0.22),inset_0_1px_0_rgba(255,255,255,0.45)] active:scale-[0.98] transition flex items-center justify-center gap-2 shrink-0"
            >
              <CreditCard className="w-4 h-4" />
              <span>Buy Capital Card</span>
            </button>
          </div>
        )}

        {activeTab === 'cards' && (
          <div className="flex flex-col space-y-3 py-1">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-white">Capital Cards</h2>
                <p className="text-[10px] text-[#9AA69D]">
                  5% monthly growth • {LOCK_IN_DAYS}-day capital lock-in
                </p>
              </div>
              <span className="rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 py-0.5 text-[9px] font-bold text-[#F1D77A] font-mono">
                {activeOwnedCards.length} Active
              </span>
            </div>

            <div className="flex gap-2.5 overflow-x-auto pb-1 snap-x">
              {tiers.map((card) => {
                const isSelected = inspectedCard.id === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setSelectedCardId(card.id);
                    }}
                    className={`snap-start shrink-0 w-[132px] h-[144px] rounded-2xl bg-gradient-to-b ${card.gradient} border ${
                      isSelected ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/50' : card.border
                    } p-3 flex flex-col justify-between text-left transition active:scale-95`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        style={{ color: card.accent }}
                        className="text-[8px] font-black uppercase tracking-widest"
                      >
                        {card.badge}
                      </span>
                    </div>

                    <div>
                      <p className="text-sm font-extrabold text-white">{card.name}</p>
                      <p className="text-[11px] font-mono font-bold text-zinc-300 mt-0.5">
                        {formatINR(card.capital, 0)}
                      </p>
                    </div>

                    <div className="pt-1.5 border-t border-white/10 flex items-center justify-between text-[9px]">
                      <span className="text-zinc-400">Monthly</span>
                      <span style={{ color: card.accent }} className="font-extrabold">
                        {(card.rate * 100).toFixed(0)}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl border border-white/[0.09] bg-[#101714] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-extrabold text-white">
                    {inspectedCard.name} • {formatINR(inspectedCard.capital, 0)}
                  </p>
                  <p className="text-[10px] text-[#9AA69D] mt-0.5">{inspectedCard.note}</p>
                </div>
                <span
                  style={{ color: inspectedCard.accent }}
                  className="text-xs font-extrabold font-mono"
                >
                  {(inspectedCard.rate * 100).toFixed(0)}%/mo
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleOpenCardOrder(inspectedCard, true)}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F1D77A] via-[#D8B342] to-[#B98513] text-[#17130A] font-extrabold text-xs active:scale-[0.98] transition"
              >
                Select {inspectedCard.name} ({formatINR(inspectedCard.capital, 0)})
              </button>
            </div>
          </div>
        )}

        {activeTab === 'network' && (
          <div className="flex flex-col space-y-3 py-1">
            <div className="rounded-2xl border border-white/[0.09] bg-[#101714] p-4 space-y-3">
              <div>
                <h2 className="text-sm font-extrabold text-white">Referral Programme</h2>
                <p className="text-[10px] text-[#9AA69D]">
                  Per active card referral bonus (approved bonus adds to net growth)
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-[#090E0C] border border-white/[0.07] p-3">
                  <span className="text-[9px] text-[#9AA69D] block">Level 1 ({directJoins})</span>
                  <span className="text-base font-extrabold text-emerald-300 font-mono">
                    ₹{LEVEL_1_REFERRAL_BONUS}
                  </span>
                </div>
                <div className="rounded-xl bg-[#090E0C] border border-white/[0.07] p-3">
                  <span className="text-[9px] text-[#9AA69D] block">Level 2 ({secondaryJoins})</span>
                  <span className="text-base font-extrabold text-[#F1D77A] font-mono">
                    ₹{LEVEL_2_REFERRAL_BONUS}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#090E0C] border border-[#D4AF37]/30 p-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[8px] uppercase tracking-wider text-[#9AA69D] block">
                    Your Invite Code
                  </span>
                  <span className="font-mono text-xs font-extrabold text-[#F1D77A]">
                    {referralCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(referralCode, 'code')}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-[10px] font-bold text-white flex items-center gap-1 active:scale-95 transition"
                >
                  {copiedCode ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleTelegramShare}
                className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#F1D77A] via-[#D8B342] to-[#B98513] text-[#17130A] font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Invite Friends</span>
              </button>

              <button
                type="button"
                onClick={() => copyText(inviteUrl, 'link')}
                className="min-h-[44px] rounded-xl border border-white/15 bg-white/[0.04] text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* 3. BOTTOM 3-TAB BAR */}
      <nav className="w-full max-w-md mx-auto px-4 pt-2 pb-3 border-t border-white/[0.07] bg-[#090D0C]/95 backdrop-blur-xl relative z-30 shrink-0">
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'dashboard', label: 'Vault', icon: Wallet },
            { id: 'cards', label: 'Cards', icon: CreditCard },
            { id: 'network', label: 'Network', icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setActiveTab(item.id);
                }}
                className={`py-2 rounded-xl flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                  isActive
                    ? 'bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[#F1D77A]'
                    : 'border border-transparent text-[#8E9A92] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-bold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 4. CARD CART + 180-DAY LOCK-IN & RISK DISCLOSURE MODAL */}
      {isCardModalOpen && (
        <div
          onClick={() => setIsCardModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[#D4AF37]/35 bg-[#101714] p-5 space-y-3.5 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between border-b border-white/[0.08] pb-3">
              <div>
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#E5C158]">
                  Card Order • {cartSummary.totalItems} Card(s)
                </span>
                <h3 className="text-sm font-extrabold text-white mt-0.5">
                  Total Payable: {formatINR(cartSummary.totalAmount, 0)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCardModalOpen(false)}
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
                        onClick={() => updateCartQty(t.id, -1)}
                        className="w-6 h-6 rounded-lg bg-white/[0.07] text-white font-bold text-xs flex items-center justify-center active:scale-95"
                      >
                        −
                      </button>
                      <span className="w-5 text-center font-mono text-xs font-extrabold text-white">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(t.id, 1)}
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
                onClick={handleLaunchUpiIntent}
                className="w-full py-2.5 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-black font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Pay {formatINR(cartSummary.totalAmount, 0)} with UPI</span>
              </button>

              <div className="flex items-center justify-between text-[10px] text-zinc-400">
                <span className="truncate">
                  UPI: <strong className="font-mono text-zinc-200">{VYOM_PAYMENT_UPI}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => copyText(VYOM_PAYMENT_UPI, 'upi')}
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
                  onChange={(e) => setAgreedDisclosure(e.target.checked)}
                  className="accent-[#D4AF37] w-3.5 h-3.5"
                />
                <span>I Agree to the 180-day lock-in &amp; risk disclosure</span>
              </label>
            </div>

            <form onSubmit={handleSubmitCardOrder} className="space-y-3">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block mb-1">
                  Bank UTR / Transaction Reference
                </label>
                <input
                  type="text"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="Enter 12-digit UTR after payment"
                  required
                  minLength={6}
                  className="w-full bg-[#090E0C] border border-white/15 focus:border-[#D4AF37] rounded-xl px-3 py-2.5 text-xs text-white font-mono placeholder-zinc-500 focus:outline-none"
                />
              </div>

              {cardOrderError && (
                <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{cardOrderError}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={cardOrderLoading || !agreedDisclosure}
                className="w-full bg-gradient-to-r from-[#F1D77A] via-[#D8B342] to-[#B98513] text-[#17130A] font-extrabold py-2.5 rounded-xl text-xs active:scale-[0.98] transition disabled:opacity-50"
              >
                {cardOrderLoading ? 'Submitting Order...' : 'Submit Card Order'}
              </button>
            </form>
          </div>
        </div>
      )}

      {lockAlertModal && (
        <div
          onClick={() => setLockAlertModal(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-amber-400/40 bg-[#101714] p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
              <span className="text-xs font-extrabold text-amber-300">
                {lockAlertModal.cardName} • Lock-in Alert
              </span>
              <button
                type="button"
                onClick={() => setLockAlertModal(null)}
                className="w-7 h-7 rounded-full bg-white/[0.07] flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs font-semibold text-white">{lockAlertModal.oneLineInfo}</p>

            <p className="text-[11px] text-[#9AA69D]">
              {lockAlertModal.supportNote}{' '}
              <button
                type="button"
                onClick={openHelpAndSupport}
                className="text-[#E5C158] font-bold underline"
              >
                Open Help &amp; Support
              </button>
            </p>

            <button
              type="button"
              onClick={() => setLockAlertModal(null)}
              className="w-full py-2.5 rounded-xl bg-white text-black font-extrabold text-xs active:scale-95 transition"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {returnResultModal && (
        <div
          onClick={() => setReturnResultModal(null)}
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
                onClick={() => setReturnResultModal(null)}
                className="w-7 h-7 rounded-full bg-white/[0.07] flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-200 leading-relaxed">{returnResultModal.message}</p>
            <p className="text-[11px] font-mono text-[#E5C158]">
              Card: {returnResultModal.cardName} ({formatINR(returnResultModal.capital, 0)})
            </p>
            <button
              type="button"
              onClick={() => setReturnResultModal(null)}
              className="w-full py-2.5 rounded-xl bg-[#E5C158] text-black font-extrabold text-xs"
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {isLedgerOpen && (
        <div
          onClick={() => setIsLedgerOpen(false)}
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
                onClick={() => setIsLedgerOpen(false)}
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
                  onClick={() => setLedgerFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                    ledgerFilter === tab.id
                      ? 'bg-[#D4AF37] text-[#17130A]'
                      : 'bg-white/[0.05] text-[#9AA69D]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {filteredLedger.map((row) => (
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
      )}

      {isNotifOpen && (
        <div
          onClick={() => setIsNotifOpen(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-emerald-400/35 bg-[#101714] p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-sm font-extrabold text-white">Notifications</h3>
              <button
                type="button"
                onClick={() => setIsNotifOpen(false)}
                className="w-7 h-7 rounded-full bg-white/[0.07] flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {notifications.map((n, idx) => (
                <div
                  key={n.id || idx}
                  className="rounded-xl bg-[#090E0C] border border-white/[0.08] p-3 space-y-1"
                >
                  <p className="text-xs font-bold text-white">{n.title}</p>
                  <p className="text-[11px] text-[#A6B0AA]">{n.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {isProfileOpen && (
        <div
          onClick={() => setIsProfileOpen(false)}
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
                onClick={() => setIsProfileOpen(false)}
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
                onClick={() => {
                  setIsProfileOpen(false);
                  handleOpenWithdraw();
                }}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F1D77A] via-[#D8B342] to-[#B98513] text-[#17130A] font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Redeem &amp; Support</span>
                <LifeBuoy className="w-3.5 h-3.5 ml-0.5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-2">
              <input
                type="text"
                value={profileNameInput}
                onChange={(e) => setProfileNameInput(e.target.value)}
                placeholder="Full Name"
                className="w-full bg-[#090E0C] border border-white/10 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-xs text-white outline-none"
              />
              <input
                type="tel"
                value={profilePhoneInput}
                onChange={(e) => setProfilePhoneInput(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full bg-[#090E0C] border border-white/10 focus:border-[#D4AF37] rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
              />
              <input
                type="text"
                value={profileUpiInput}
                onChange={(e) => setProfileUpiInput(e.target.value)}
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

            {typeof logout === 'function' && (
              <button
                type="button"
                onClick={logout}
                className="w-full py-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-300 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      )}

      {isRulesOpen && (
        <div
          onClick={() => setIsRulesOpen(false)}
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
                onClick={() => setIsRulesOpen(false)}
                className="w-7 h-7 rounded-full bg-white/[0.07] flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#090E0C] border border-white/[0.08] p-3.5 space-y-1.5 text-[11px] text-zinc-300">
              <p>
                • Cards: Starter (₹2,000), Growth (₹5,000), Elite (₹10,000), Prime (₹50,000),
                Signature (₹1,00,000).
              </p>
              <p>
                • Every card gives 5% monthly per-second growth from activation and has a 180-day
                capital lock-in.
              </p>
              <p>
                • Growth &amp; approved referral bonus (₹200 L1 / ₹50 L2) can be withdrawn (min
                ₹100).
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}