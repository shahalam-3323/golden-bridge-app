import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth, TIER_CONFIG } from './context/AuthContext';
import AdminPanel from './AdminPanel';
import WelcomePage from './components/WelcomePage';
import HomePage from './components/HomePage';

function DashboardContent() {
  const {
    user,
    userData,
    loading,
    logout,
    signup,
    login,
    loginWithGoogle,
    resetPassword,
    submitCardOrder,
    requestWithdrawal,
    requestCardReturn,
    submitSupportTicket,
    updateProfile,
  } = useAuth();

  const [refCode, setRefCode] = useState('');

  useEffect(() => {
    try {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      let ref = (params.get('ref') || params.get('startapp') || '').trim();

      if (!ref && window.Telegram?.WebApp?.initDataUnsafe?.start_param) {
        ref = String(window.Telegram.WebApp.initDataUnsafe.start_param).trim();
      }

      if (ref) setRefCode(ref);
    } catch {
      // Ignore URL parsing issues
    }
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090D0C] flex items-center justify-center text-[#A6B0AA] text-sm font-medium">
        Loading...
      </div>
    );
  }

  if (user && (userData?.role === 'admin' || user.email === 'admin@vyom.network')) {
    return <AdminPanel />;
  }

  const authObject = {
    user,
    userData,
    userProfile: userData,
    logout,
    signup,
    login,
    loginWithGoogle,
    resetPassword,
    submitCardOrder,
    requestWithdrawal,
    requestCardReturn,
    submitSupportTicket,
    updateProfile,
    TIER_CONFIG,
    PROFIT_SPLIT: 0.5,
  };

  if (!user) {
    return <WelcomePage authContext={authObject} refCode={refCode} />;
  }

  return <HomePage authContext={authObject} />;
}

export default function App() {
  return (
    <AuthProvider>
      <DashboardContent />
    </AuthProvider>
  );
}