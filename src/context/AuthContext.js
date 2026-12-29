import React, { createContext, useContext, useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  buildInitialProfile,
  syncServerClockOffset,
  login,
  signup,
  loginWithGoogle,
  resetPassword,
  logout,
  updateProfile,
  submitCardOrder,
  approveCardOrder,
  requestCardReturn,
  requestWithdrawal,
  submitSupportTicket,
} from './authHelpers';
import { resetServerClockOffset } from '../utils/serverClock';

export {
  toEpochMs,
  getCardLockStatus,
  calculatePureCardGrowth,
  getLockedPendingWithdrawals,
  calculateLiveCardGrowth,
  calculateUnlockedCardProfit,
} from '../utils/growthMath';

export { getServerNowMs } from '../utils/serverClock';

export {
  LOCK_IN_DAYS,
  MONTHLY_RATE,
  LEVEL_1_REFERRAL_BONUS,
  LEVEL_2_REFERRAL_BONUS,
  MIN_WITHDRAWAL_AMOUNT,
  TIER_CONFIG,
} from '../utils/tierConfig';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubSnapshot = null;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubSnapshot) {
        unsubSnapshot();
        unsubSnapshot = null;
      }

      if (!fbUser) {
        setUser(null);
        setUserData(null);
        setLoading(false);
        resetServerClockOffset();
        return;
      }

      setUser(fbUser);
      const userRef = doc(db, 'users', fbUser.uid);

      try {
        const initialSnap = await getDoc(userRef);
        if (!initialSnap.exists()) {
          await setDoc(userRef, buildInitialProfile(fbUser));
        }
      } catch (err) {
        console.error('Error initializing user profile:', err);
      }

      syncServerClockOffset(fbUser.uid);

      unsubSnapshot = onSnapshot(
        userRef,
        (docSnap) => {
          if (docSnap.exists()) {
            setUserData({ id: docSnap.id, ...docSnap.data() });
          }
          setLoading(false);
        },
        (err) => {
          console.error('User snapshot listener error:', err);
          setLoading(false);
        }
      );
    });

    return () => {
      if (unsubSnapshot) unsubSnapshot();
      unsubAuth();
    };
  }, []);

  const value = {
    user,
    userData,
    loading,
    login,
    signup,
    loginWithGoogle,
    resetPassword,
    logout,
    updateProfile: (updates) => updateProfile(user, updates),
    submitCardOrder: (items, utr, agreed) => submitCardOrder(user, items, utr, agreed),
    approveCardOrder: (uid, oid) => approveCardOrder(user, uid, oid),
    requestCardReturn: (oid, upi) => requestCardReturn(user, userData, oid, upi),
    requestWithdrawal: (amt, m, d) => requestWithdrawal(user, amt, m, d),
    submitSupportTicket: (params) => submitSupportTicket(user, params),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export default AuthContext;