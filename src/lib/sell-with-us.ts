// src/lib/sell-with-us.ts — shared by the storefront form, the API and the settings tab.

export const SELL_DEFAULTS = {
  title: 'Sell with us',
  text: 'Grow with us. Supply us products, or open an online shop of your own.',
};

export interface SellWithUsConfig {
  title: string;
  text: string;
  suppliers: boolean; // accept applications to supply this store
  merchants: boolean; // invite people to open their own shop (links to sign-up)
}

export const SELL_LIMITS = { name: 80, businessName: 100, location: 120, offering: 1500, quantity: 200, priceNote: 200, message: 1000, email: 120 };

export type SellerInquiryInput = {
  name: string; phone: string; email: string; businessName: string; location: string;
  offering: string; quantity: string; priceNote: string; message: string; consent: boolean;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9\s-]{9,15}$/;

export function validateInquiry(i: SellerInquiryInput): string | null {
  const L = SELL_LIMITS;
  if (i.name.trim().length < 2 || i.name.length > L.name) return 'Enter your name';
  if (!PHONE_RE.test(i.phone.trim())) return 'Enter a phone number we can reach you on';
  if (i.email && (!EMAIL_RE.test(i.email.trim()) || i.email.length > L.email)) return 'That email address does not look right';
  if (i.businessName.length > L.businessName) return 'The business or farm name is too long';
  if (i.location.trim().length < 2 || i.location.length > L.location) return 'Tell us where you are based';
  if (i.offering.trim().length < 5) return 'Tell us what you would like to sell';
  if (i.offering.length > L.offering) return 'The list of products is too long';
  if (i.quantity.length > L.quantity || i.priceNote.length > L.priceNote) return 'One of the answers is too long';
  if (i.message.length > L.message) return 'The message is too long';
  if (!i.consent) return 'Please tick the box to say we may contact you';
  return null;
}

/** Normalises a Kenyan-style number for comparing duplicates: 0712 345 678 / +254712345678 → 254712345678 */
export function normalisePhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.startsWith('0')) return '254' + d.slice(1);
  return d;
}
