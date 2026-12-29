export const LOCK_IN_DAYS = 180;
export const MONTHLY_RATE = 0.05;
export const LEVEL_1_REFERRAL_BONUS = 200;
export const LEVEL_2_REFERRAL_BONUS = 50;
export const MIN_WITHDRAWAL_AMOUNT = 100;
export const SECONDS_IN_MONTH = 30 * 24 * 60 * 60;
export const MS_IN_DAY = 24 * 60 * 60 * 1000;
export const MAX_PENDING_ORDERS = 10;
export const MAX_PENDING_REDEEMS = 5;
export const MAX_SUPPORT_TICKETS = 50;

export const TIER_CONFIG = {
  starter: { id: 'starter', name: 'Starter', capital: 2000, monthlyRate: 0.05, lockInDays: 180 },
  growth: { id: 'growth', name: 'Growth', capital: 5000, monthlyRate: 0.05, lockInDays: 180 },
  elite: { id: 'elite', name: 'Elite', capital: 10000, monthlyRate: 0.05, lockInDays: 180 },
  prime: { id: 'prime', name: 'Prime', capital: 50000, monthlyRate: 0.05, lockInDays: 180 },
  signature: { id: 'signature', name: 'Signature', capital: 100000, monthlyRate: 0.05, lockInDays: 180 },
};