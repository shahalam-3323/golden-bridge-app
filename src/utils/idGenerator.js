export function generateUniqueId(prefix) {
  const ts = Date.now().toString(36).toUpperCase();
  let rand = '';
  try {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const buf = new Uint32Array(2);
      window.crypto.getRandomValues(buf);
      rand = Array.from(buf).map((n) => n.toString(36).toUpperCase().padStart(6, '0')).join('').slice(0, 8);
    }
  } catch {}
  if (!rand) rand = Math.random().toString(36).slice(2, 10).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

export function generateReferralCode(uid) {
  const clean = String(uid || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
  const suffix = Math.floor(100 + Math.random() * 900);
  return `VYOM-${clean || 'USER'}${suffix}`;
}