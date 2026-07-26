export type PaymentMethod = 'card' | 'pix' | 'wallet';

export interface Card {
  id: string;
  brand: string;
  last4: string;
  expiryMonth: number;
  expiryYear: number;
}

export interface WalletBalance {
  available: number;
  currency: string;
}
