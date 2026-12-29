export function formatINR(val, decimals = 2) {
  const num = Number(val) || 0;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatDate(isoOrDate, style = 'short') {
  if (!isoOrDate) return '';
  try {
    const d = new Date(isoOrDate);
    if (Number.isNaN(d.getTime())) return '';
    return style === 'long' ? d.toLocaleString('en-IN') : d.toLocaleDateString('en-IN');
  } catch {
    return '';
  }
}