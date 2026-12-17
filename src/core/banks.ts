import { parseVcbText, type ParsedTx } from './vcbParser';
import { parseBidvText } from './bidvParser';
import { parseTcbText } from './tcbParser';

export interface Bank {
  /** Stable id stored on accounts: never change an existing id. */
  id: string;
  name: string;
  /** Short brand shown in the UI. */
  short: string;
  group: 'popular' | 'other' | 'wallet';
}

/**
 * Banks serving individuals in Vietnam + common e-wallets (checked against the State Bank of
 * Vietnam list of 30/6/2026, incl. recent renames). Order = order in the picker: popular banks,
 * other banks A-Z, e-wallets. Ids are stored on accounts: never change or reuse an id.
 */
export const BANKS: Bank[] = [
  { id: 'vcb', name: 'Ngân hàng TMCP Ngoại thương Việt Nam', short: 'Vietcombank', group: 'popular' },
  { id: 'bidv', name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam', short: 'BIDV', group: 'popular' },
  { id: 'vietinbank', name: 'Ngân hàng TMCP Công Thương Việt Nam', short: 'VietinBank', group: 'popular' },
  { id: 'agribank', name: 'Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam', short: 'Agribank', group: 'popular' },
  { id: 'techcombank', name: 'Ngân hàng TMCP Kỹ thương Việt Nam', short: 'Techcombank', group: 'popular' },
  { id: 'mb', name: 'Ngân hàng TMCP Quân đội', short: 'MB', group: 'popular' },
  { id: 'vpbank', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng', short: 'VPBank', group: 'popular' },
  { id: 'acb', name: 'Ngân hàng TMCP Á Châu', short: 'ACB', group: 'popular' },
  { id: 'tpbank', name: 'Ngân hàng TMCP Tiên Phong', short: 'TPBank', group: 'popular' },
  { id: 'sacombank', name: 'Ngân hàng TMCP Sài Gòn Tài Lộc', short: 'Sacombank', group: 'popular' },
  { id: 'hdbank', name: 'Ngân hàng TMCP Phát triển TP. Hồ Chí Minh', short: 'HDBank', group: 'popular' },
  { id: 'vib', name: 'Ngân hàng TMCP Quốc tế Việt Nam', short: 'VIB', group: 'popular' },
  { id: 'abbank', name: 'Ngân hàng TMCP An Bình', short: 'ABBank', group: 'other' },
  { id: 'bacabank', name: 'Ngân hàng TMCP Bắc Á', short: 'BacABank', group: 'other' },
  { id: 'baoviet-bank', name: 'Ngân hàng TMCP Bảo Việt', short: 'BaoViet Bank', group: 'other' },
  { id: 'bvbank', name: 'Ngân hàng TMCP Bản Việt', short: 'BVBank', group: 'other' },
  { id: 'cimb', name: 'CIMB Bank Vietnam', short: 'CIMB', group: 'other' },
  { id: 'eximbank', name: 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam', short: 'Eximbank', group: 'other' },
  { id: 'gpbank', name: 'Ngân hàng TNHH MTV Kỷ Nguyên Thịnh Vượng', short: 'GPBank', group: 'other' },
  { id: 'hong-leong', name: 'Hong Leong Bank Vietnam', short: 'Hong Leong', group: 'other' },
  { id: 'hsbc', name: 'HSBC Việt Nam', short: 'HSBC', group: 'other' },
  { id: 'kienlongbank', name: 'Ngân hàng TMCP Kiên Long', short: 'KienlongBank', group: 'other' },
  { id: 'lpbank', name: 'Ngân hàng TMCP Lộc Phát Việt Nam', short: 'LPBank', group: 'other' },
  { id: 'mbv', name: 'Ngân hàng TNHH MTV Việt Nam Hiện đại (trước là OceanBank)', short: 'MBV', group: 'other' },
  { id: 'msb', name: 'Ngân hàng TMCP Hàng Hải Việt Nam', short: 'MSB', group: 'other' },
  { id: 'nam-a-bank', name: 'Ngân hàng TMCP Nam Á', short: 'Nam A Bank', group: 'other' },
  { id: 'ncb', name: 'Ngân hàng TMCP Quốc Dân', short: 'NCB', group: 'other' },
  { id: 'ocb', name: 'Ngân hàng TMCP Phương Đông', short: 'OCB', group: 'other' },
  { id: 'pgbank', name: 'Ngân hàng TMCP Thịnh vượng và Phát triển', short: 'PGBank', group: 'other' },
  { id: 'public-bank', name: 'Public Bank Vietnam', short: 'Public Bank', group: 'other' },
  { id: 'pvcombank', name: 'Ngân hàng TMCP Đại Chúng Việt Nam', short: 'PVcomBank', group: 'other' },
  { id: 'saigonbank', name: 'Ngân hàng TMCP Sài Gòn Công Thương', short: 'Saigonbank', group: 'other' },
  { id: 'scb', name: 'Ngân hàng TMCP Sài Gòn', short: 'SCB', group: 'other' },
  { id: 'seabank', name: 'Ngân hàng TMCP Đông Nam Á', short: 'SeABank', group: 'other' },
  { id: 'shb', name: 'Ngân hàng TMCP Sài Gòn - Hà Nội', short: 'SHB', group: 'other' },
  { id: 'shinhan', name: 'Shinhan Bank Vietnam', short: 'Shinhan Bank', group: 'other' },
  { id: 'standard-chartered', name: 'Standard Chartered Việt Nam', short: 'Standard Chartered', group: 'other' },
  { id: 'uob', name: 'UOB Việt Nam', short: 'UOB', group: 'other' },
  { id: 'vcbneo', name: 'Ngân hàng TNHH MTV Ngoại thương Công nghệ số (trước là CBBank)', short: 'VCBNeo', group: 'other' },
  { id: 'vietbank', name: 'Ngân hàng TMCP Việt Nam Thương Tín', short: 'Vietbank', group: 'other' },
  { id: 'vieta-bank', name: 'Ngân hàng TMCP Việt Á', short: 'VIETA Bank', group: 'other' },
  { id: 'vikki-bank', name: 'Vikki Bank (trước là DongA Bank)', short: 'Vikki Bank', group: 'other' },
  { id: 'woori', name: 'Woori Bank Vietnam', short: 'Woori Bank', group: 'other' },
  { id: 'other-bank', name: 'Ngân hàng khác', short: 'Ngân hàng khác', group: 'other' },
  { id: 'momo', name: 'Ví MoMo', short: 'MoMo', group: 'wallet' },
  { id: 'zalopay', name: 'Ví ZaloPay', short: 'ZaloPay', group: 'wallet' },
  { id: 'shopeepay', name: 'Ví ShopeePay', short: 'ShopeePay', group: 'wallet' },
  { id: 'viettel-money', name: 'Viettel Money (ViettelPay)', short: 'Viettel Money', group: 'wallet' },
  { id: 'vnpay', name: 'Ví VNPAY', short: 'VNPAY', group: 'wallet' },
  { id: 'vnpt-money', name: 'VNPT Money (VNPT Pay)', short: 'VNPT Money', group: 'wallet' },
  { id: 'payoo', name: 'Ví Payoo', short: 'Payoo', group: 'wallet' },
  { id: 'other-wallet', name: 'Ví điện tử khác', short: 'Ví khác', group: 'wallet' },
];

/** Screenshot readers per bank. A bank without one can only be entered by hand (for now). */
const PARSERS: Record<string, (ocrText: string) => ParsedTx[]> = {
  vcb: parseVcbText,
  bidv: parseBidvText,
  techcombank: (text) => parseTcbText(text),
};

export function bankById(id: string | undefined): Bank | undefined {
  return BANKS.find((b) => b.id === id);
}

export function canReadScreenshots(bankId: string | undefined): boolean {
  return !!bankId && bankId in PARSERS;
}

export function parserFor(bankId: string | undefined): ((ocrText: string) => ParsedTx[]) | undefined {
  return bankId ? PARSERS[bankId] : undefined;
}

/** "Vietcombank, BIDV, Techcombank": banks whose screenshots the app can read, for UI texts. */
export function readableBankNames(): string {
  return BANKS.filter((b) => canReadScreenshots(b.id)).map((b) => b.short).join(', ');
}
