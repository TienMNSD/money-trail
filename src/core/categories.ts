import type { Category, Rule, Source } from './types';

export const WITHDRAW_CATEGORY = 'rut-tien-mat';
export const DEPOSIT_CATEGORY = 'nop-tien-mat';
/** Money collected/paid on behalf of others: not personal income or spending. */
export const SHARED_CATEGORY = 'thu-chi-ho';
/** Lending/borrowing; each transaction names a person. */
export const LOAN_CATEGORY = 'vay-no';
/** Money moved between two of your own accounts (auto-paired on import). */
export const INTERNAL_CATEGORY = 'chuyen-noi-bo';

/** Which transfer categories fit a transaction's direction and source. */
export function transferAllowed(categoryId: string, amount: number, source: Source): boolean {
  if (categoryId === WITHDRAW_CATEGORY) return source === 'bank' && amount < 0;
  if (categoryId === DEPOSIT_CATEGORY) return source === 'bank' && amount >= 0;
  if (categoryId === INTERNAL_CATEGORY) return source === 'bank';
  return true;
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'an-uong', name: 'Ăn uống', icon: '🍜', kind: 'expense', color: '#e8833a', order: 1 },
  { id: 'cafe', name: 'Cà phê', icon: '☕', kind: 'expense', color: '#a0673f', order: 2 },
  { id: 'di-chuyen', name: 'Đi lại', icon: '🛵', kind: 'expense', color: '#3a8de8', order: 3 },
  { id: 'mua-sam', name: 'Mua sắm', icon: '🛍️', kind: 'expense', color: '#c2559e', order: 4 },
  { id: 'hoa-don', name: 'Hoá đơn', icon: '💡', kind: 'expense', color: '#d6b02c', order: 5 },
  { id: 'nha-cua', name: 'Nhà cửa', icon: '🏠', kind: 'expense', color: '#6a6fd6', order: 6 },
  { id: 'suc-khoe', name: 'Sức khoẻ', icon: '💊', kind: 'expense', color: '#3cae8e', order: 7 },
  { id: 'giai-tri', name: 'Giải trí', icon: '🎬', kind: 'expense', color: '#8e5fd6', order: 8 },
  { id: 'gia-dinh', name: 'Gia đình', icon: '👪', kind: 'expense', color: '#d65f6a', order: 9 },
  { id: 'chuyen-khoan-di', name: 'Chuyển khoản', icon: '↗️', kind: 'expense', color: '#7d8794', order: 10 },
  { id: 'chi-khac', name: 'Chi khác', icon: '📦', kind: 'expense', color: '#9aa3ad', order: 11 },
  { id: 'luong', name: 'Lương', icon: '💼', kind: 'income', color: '#2e9e5b', order: 20 },
  { id: 'nhan-tien', name: 'Nhận tiền', icon: '↙️', kind: 'income', color: '#4cbf7a', order: 21 },
  { id: 'thu-khac', name: 'Thu khác', icon: '➕', kind: 'income', color: '#7fcf9c', order: 22 },
  { id: WITHDRAW_CATEGORY, name: 'Rút tiền mặt', icon: '🏧', kind: 'transfer', color: '#5f8fa8', order: 30 },
  { id: DEPOSIT_CATEGORY, name: 'Nộp tiền mặt', icon: '📥', kind: 'transfer', color: '#5f8fa8', order: 31 },
  { id: SHARED_CATEGORY, name: 'Thu chi hộ', icon: '🤝', kind: 'transfer', color: '#8a7fb8', order: 32 },
  { id: LOAN_CATEGORY, name: 'Vay nợ', icon: '📒', kind: 'transfer', color: '#b88a5f', order: 33 },
  { id: INTERNAL_CATEGORY, name: 'Chuyển giữa tài khoản', icon: '🔁', kind: 'transfer', color: '#5f8fa8', order: 34 },
];

const r = (pattern: string, categoryId: string): Rule => ({ pattern, categoryId, learned: false, updatedAt: 0 });

/** Built-in keyword rules (diacritics-free, lower-case). Learned rules take priority. */
export const DEFAULT_RULES: Rule[] = [
  r('rut tien', WITHDRAW_CATEGORY),
  r('nop tien', DEPOSIT_CATEGORY),
  r('atm', WITHDRAW_CATEGORY),
  r('luong', 'luong'),
  r('salary', 'luong'),
  r('grab', 'di-chuyen'),
  r('be group', 'di-chuyen'),
  r('xanh sm', 'di-chuyen'),
  r('xang', 'di-chuyen'),
  r('petrolimex', 'di-chuyen'),
  r('gui xe', 'di-chuyen'),
  r('vetc', 'di-chuyen'),
  r('cafe', 'cafe'),
  r('coffee', 'cafe'),
  r('highlands', 'cafe'),
  r('phuc long', 'cafe'),
  r('tra sua', 'cafe'),
  r('an trua', 'an-uong'),
  r('an toi', 'an-uong'),
  r('an sang', 'an-uong'),
  r('tien an', 'an-uong'),
  r('com', 'an-uong'),
  r('pho', 'an-uong'),
  r('bun', 'an-uong'),
  r('shopee', 'mua-sam'),
  r('lazada', 'mua-sam'),
  r('tiki', 'mua-sam'),
  r('tiktok', 'mua-sam'),
  r('winmart', 'mua-sam'),
  r('bach hoa xanh', 'mua-sam'),
  r('tien dien', 'hoa-don'),
  r('evn', 'hoa-don'),
  r('tien nuoc', 'hoa-don'),
  r('internet', 'hoa-don'),
  r('fpt', 'hoa-don'),
  r('viettel', 'hoa-don'),
  r('vnpt', 'hoa-don'),
  r('mobifone', 'hoa-don'),
  r('nap tien', 'hoa-don'),
  r('tien nha', 'nha-cua'),
  r('thue nha', 'nha-cua'),
  r('nha thuoc', 'suc-khoe'),
  r('benh vien', 'suc-khoe'),
  r('long chau', 'suc-khoe'),
  r('cgv', 'giai-tri'),
  r('netflix', 'giai-tri'),
  r('spotify', 'giai-tri'),
];
