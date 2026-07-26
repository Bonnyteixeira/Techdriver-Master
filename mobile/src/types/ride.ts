export type RideStatus =
  | 'searching'
  | 'matched'
  | 'driver_en_route'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_drivers';

export type PaymentMethod = 'card' | 'pix' | 'wallet';

export type Coordinates = { latitude: number; longitude: number };

export type RideLocation = {
  address: string;
  coordinates: Coordinates;
};

export type Ride = {
  id: string;
  status: RideStatus;
  origin: RideLocation;
  destination: RideLocation;
  passengerId: string;
  driverId?: string;
  estimatedDurationSecs: number;
  estimatedDistanceMeters: number;
  fare: number;
  currency: string;
  paymentMethod: PaymentMethod;
  cancellationFeeBrl?: number;
  rating?: number;
  createdAt: string;
  completedAt?: string;
};

export type RideCategory = {
  id: string;
  name: string;
  description: string;
  iconUrl: string;
  estimatedFare: number;
  estimatedMinutes: number;
};
