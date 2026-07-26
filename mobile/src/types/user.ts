export type UserRole = 'passenger' | 'driver';

export type DriverStatus = 'pending' | 'under_review' | 'approved' | 'rejected' | 'blocked';

export type ChargingModel = 'commission' | 'subscription' | 'hybrid';

export type User = {
  id: string;
  name: string;
  lastName: string;
  email: string;
  phone: string;
  cpf: string;
  birthDate: string;
  role: UserRole;
  avatarUrl?: string;
  createdAt: string;
};

export type DriverProfile = User & {
  driverStatus: DriverStatus;
  franchiseId: string;
  franchiseName: string;
  chargingModel: ChargingModel;
  commissionRate?: number;
  subscriptionAmount?: number;
  vehicleInfo?: VehicleInfo;
  bankInfo?: BankInfo;
};

export type VehicleInfo = {
  brand: string;
  model: string;
  year: number;
  plate: string;
  color: string;
};

export type BankInfo = {
  bank: string;
  agency: string;
  account: string;
  pix?: string;
};
