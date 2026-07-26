export interface EarningsSummary {
  today: number;
  week: number;
  month: number;
  currency: string;
}

export interface EarningsEntry {
  id: string;
  rideId: string;
  amount: number;
  date: string;
  type: 'ride' | 'bonus' | 'referral';
}
