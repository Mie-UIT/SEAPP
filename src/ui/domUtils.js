export const COLORS = { danger: '#B3261E', warning: '#7A5200', safe: '#1B6B3A' };

export const $ = id => document.getElementById(id);

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

export function expiryText(days) {
    if (days === null || days === undefined) return '';
    if (days < 0) return `Quá hạn ${-days} ngày`;
    if (days === 0) return 'Hết hạn hôm nay';
    return `Còn ${days} ngày`;
}

export function toInputDate(ddmmyyyy) {
    if (!ddmmyyyy) return '';
    const [d, m, y] = String(ddmmyyyy).split('-');
    return `${y}-${m}-${d}`;
}

export function normalizeText(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
}