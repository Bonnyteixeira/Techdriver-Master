export const APP_NAME = 'TechDriver';
export const APP_VERSION = '1.0.0';

export const RIDE_STATUS = {
  SEARCHING: 'searching',
  MATCHED: 'matched',
  DRIVER_EN_ROUTE: 'driver_en_route',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  NO_DRIVERS: 'no_drivers',
} as const;

export const DRIVER_STATUS = {
  PENDING: 'pending',
  UNDER_REVIEW: 'under_review',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  BLOCKED: 'blocked',
} as const;

export const PAYMENT_METHOD = {
  CARD: 'card',
  PIX: 'pix',
  WALLET: 'wallet',
} as const;

export const CHARGING_MODEL = {
  COMMISSION: 'commission',
  SUBSCRIPTION: 'subscription',
  HYBRID: 'hybrid',
} as const;

export const USER_ROLE = {
  PASSENGER: 'passenger',
  DRIVER: 'driver',
} as const;

export const SPLASH_DURATION_MS = 3000;
export const RIDE_SEARCH_TIMEOUT_MS = 60000;
export const LOCATION_UPDATE_INTERVAL_MS = 5000;
export const API_RETRY_ATTEMPTS = 3;
