import { create } from 'zustand';

export type PassengerDraft = {
  selfieUri: string;
  name: string;
  lastName: string;
  cpf: string;
  birthDate: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
};

const emptyPassenger: PassengerDraft = {
  selfieUri: '', name: '', lastName: '', cpf: '',
  birthDate: '', phone: '', email: '',
  password: '', confirmPassword: '',
};

interface RegisterStore {
  passenger: PassengerDraft;
  setPassenger: (fields: Partial<PassengerDraft>) => void;
  resetPassenger: () => void;
}

// O rascunho do cadastro de motorista tem store própria e persistida —
// ver mobile/src/modules/driver-registration/driverRegistration.store.ts.
export const useRegisterStore = create<RegisterStore>((set) => ({
  passenger: { ...emptyPassenger },
  setPassenger: (fields) =>
    set((s) => ({ passenger: { ...s.passenger, ...fields } })),
  resetPassenger: () => set({ passenger: { ...emptyPassenger } }),
}));
