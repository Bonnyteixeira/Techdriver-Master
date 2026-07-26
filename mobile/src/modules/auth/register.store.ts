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

export type DriverDraft = {
  selfieUri: string;
  name: string;
  lastName: string;
  cpf: string;
  birthDate: string;
  phone: string;
  email: string;
  documents: Record<string, string>;
  bank: string;
  agency: string;
  account: string;
  pix: string;
  password: string;
  confirmPassword: string;
};

const emptyPassenger: PassengerDraft = {
  selfieUri: '', name: '', lastName: '', cpf: '',
  birthDate: '', phone: '', email: '',
  password: '', confirmPassword: '',
};

const emptyDriver: DriverDraft = {
  selfieUri: '', name: '', lastName: '', cpf: '',
  birthDate: '', phone: '', email: '',
  documents: {}, bank: '', agency: '', account: '', pix: '',
  password: '', confirmPassword: '',
};

interface RegisterStore {
  passenger: PassengerDraft;
  driver: DriverDraft;
  setPassenger: (fields: Partial<PassengerDraft>) => void;
  setDriver: (fields: Partial<DriverDraft>) => void;
  setDriverDocument: (type: string, uri: string) => void;
  resetPassenger: () => void;
  resetDriver: () => void;
}

export const useRegisterStore = create<RegisterStore>((set) => ({
  passenger: { ...emptyPassenger },
  driver: { ...emptyDriver },
  setPassenger: (fields) =>
    set((s) => ({ passenger: { ...s.passenger, ...fields } })),
  setDriver: (fields) =>
    set((s) => ({ driver: { ...s.driver, ...fields } })),
  setDriverDocument: (type, uri) =>
    set((s) => ({
      driver: {
        ...s.driver,
        documents: { ...s.driver.documents, [type]: uri },
      },
    })),
  resetPassenger: () => set({ passenger: { ...emptyPassenger } }),
  resetDriver: () => set({ driver: { ...emptyDriver } }),
}));
