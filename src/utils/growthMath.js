import { LOCK_IN_DAYS, MONTHLY_RATE, MS_IN_DAY, SECONDS_IN_MONTH } from './tierConfig';
import { getServerNowMs } from './serverClock';

export function toEpochMs(value) {
  if (!value) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6);
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function getCardLockStatus(order, rawNowMs = Date.now()) {
  const effectiveNowMs = getServerNowMs(rawNowMs);
  const lockDays = Number(order?.lockInDays) || LOCK_IN_DAYS;
  if (!order || order.status !== 'approved') return { isUnlocked: false, elapsedDays: 0, remainingDays: lockDays, unlockTimestampMs: null };
  const startMs = toEpochMs(order.activatedAt) ?? toEpochMs(order.reviewedAt);
  if (!startMs) return { isUnlocked: false, elapsedDays: 0, remainingDays: lockDays, unlockTimestampMs: null };
  const unlockTimestampMs = startMs + lockDays * MS_IN_DAY;
  const elapsedMs = Math.max(0, effectiveNowMs - startMs);
  const elapsedDays = Math.floor(elapsedMs / MS_IN_DAY);
  const remainingDays = Math.max(0, Math.ceil((unlockTimestampMs - effectiveNowMs) / MS_IN_DAY));
  return { isUnlocked: effectiveNowMs >= unlockTimestampMs, elapsedDays, remainingDays, unlockTimestampMs };
}

export function calculatePureCardGrowth(profile, rawNowMs = Date.now()) {
  if (!profile) return 0;
  const effectiveNowMs = getServerNowMs(rawNowMs);
  const purchases = Array.isArray(profile.pendingPurchases) ? profile.pendingPurchases : [];
  let totalGrowth = 0;
  for (const ord of purchases) {
    if (!ord || ord.status !== 'approved') continue;
    if (ord.returnRequested || ord.capitalReturned) continue;
    const startMs = toEpochMs(ord.activatedAt) ?? toEpochMs(ord.reviewedAt);
    if (!startMs || effectiveNowMs <= startMs) continue;
    const principal = Number(ord.amount) || 0;
    const rate = Number(ord.lockedRate) || MONTHLY_RATE;
    totalGrowth += (Math.max(0, (effectiveNowMs - startMs) / 1000)) * ((principal * rate) / SECONDS_IN_MONTH);
  }
  return Number(totalGrowth.toFixed(6));
}

export function getLockedPendingWithdrawals(profile) {
  if (!profile || !Array.isArray(profile.pendingRedeems)) return 0;
  return profile.pendingRedeems
    .filter((item) => item && item.status === 'pending')
    .reduce((sum, item) => sum + (Number(item?.amount ?? item?.grossAmount) || 0), 0);
}

export function calculateLiveCardGrowth(profile, rawNowMs = Date.now()) {
  if (!profile) return 0;
  const pureGrowth = calculatePureCardGrowth(profile, rawNowMs);
  const referralAndSettled = Number(profile.availableFund) || 0;
  const redeemedSoFar = Number(profile.redeemedGross) || 0;
  const lockedPending = getLockedPendingWithdrawals(profile);
  return Math.max(0, Number((pureGrowth + referralAndSettled - redeemedSoFar - lockedPending).toFixed(4)));
}

export function calculateUnlockedCardProfit(profile, rawNowMs = Date.now()) {
  if (!profile) return 0;
  const effectiveNowMs = getServerNowMs(rawNowMs);
  const purchases = Array.isArray(profile.pendingPurchases) ? profile.pendingPurchases : [];
  let profit = 0;
  for (const ord of purchases) {
    if (!ord || ord.status !== 'approved') continue;
    if (ord.returnRequested || ord.capitalReturned) continue;
    const startMs = toEpochMs(ord.activatedAt) ?? toEpochMs(ord.reviewedAt);
    if (!startMs || effectiveNowMs <= startMs) continue;
    const principal = Number(ord.amount) || 0;
    const rate = Number(ord.lockedRate) || MONTHLY_RATE;
    profit += (Math.max(0, (effectiveNowMs - startMs) / 1000)) * ((principal * rate) / SECONDS_IN_MONTH);
  }
  return Number(profit.toFixed(2));
}