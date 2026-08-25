import { create } from 'zustand';
import {
  PersonalData, EmergencyContactData, PaymentPreferencesData, PendingCardData, ConsentsData,
} from './types/passengerRegistration.types';

const emptyPersonal: PersonalData = {
  name: '', lastName: '', email: '', phone: '', cpf: '', birthDate: '',
  zipCode: '', country: '', address: '', addressNumber: '', addressComplement: '', neighborhood: '', city: '', state: '',
};

const emptyEmergencyContact: EmergencyContactData = { nome: '', parentesco: '', telefone: '' };

const emptyPaymentPreferences: PaymentPreferencesData = { aceitaDinheiro: true, pixKeyType: '', pixKeyValue: '' };

const emptyConsents: ConsentsData = {
  termosUso: false, politicaPrivacidade: false, lgpd: false, regrasUso: false, marketing: false,
};

interface PassengerRegistrationStore {
  personal: PersonalData;
  selfieUri: string;
  password: string;
  confirmPassword: string;
  biometricOptIn: boolean;
  emergencyContact: EmergencyContactData;
  emergencyContactSkipped: boolean;
  paymentPreferences: PaymentPreferencesData;
  // Cartão nunca é persistido — fica só na store (memória) até TermsScreen
  // chamar saveCard() com a sessão já criada (dentro de handleSubmit).
  pendingCard: PendingCardData | null;
  consents: ConsentsData;
  referralCode: string;

  setPersonal: (fields: Partial<PersonalData>) => void;
  setSelfieUri: (uri: string) => void;
  setCredentials: (password: string, confirmPassword: string) => void;
  setBiometricOptIn: (value: boolean) => void;
  setEmergencyContact: (fields: Partial<EmergencyContactData>) => void;
  setEmergencyContactSkipped: (skipped: boolean) => void;
  setPaymentPreferences: (fields: Partial<PaymentPreferencesData>) => void;
  setPendingCard: (card: PendingCardData | null) => void;
  setConsents: (fields: Partial<ConsentsData>) => void;
  setReferralCode: (code: string) => void;
  reset: () => void;
}

export const usePassengerRegistrationStore = create<PassengerRegistrationStore>((set) => ({
  personal: { ...emptyPersonal },
  selfieUri: '',
  password: '',
  confirmPassword: '',
  biometricOptIn: false,
  emergencyContact: { ...emptyEmergencyContact },
  emergencyContactSkipped: false,
  paymentPreferences: { ...emptyPaymentPreferences },
  pendingCard: null,
  consents: { ...emptyConsents },
  referralCode: '',

  setPersonal: (fields) => set((s) => ({ personal: { ...s.personal, ...fields } })),
  setSelfieUri: (selfieUri) => set({ selfieUri }),
  setCredentials: (password, confirmPassword) => set({ password, confirmPassword }),
  setBiometricOptIn: (biometricOptIn) => set({ biometricOptIn }),
  setEmergencyContact: (fields) => set((s) => ({ emergencyContact: { ...s.emergencyContact, ...fields } })),
  setEmergencyContactSkipped: (emergencyContactSkipped) => set({ emergencyContactSkipped }),
  setPaymentPreferences: (fields) => set((s) => ({ paymentPreferences: { ...s.paymentPreferences, ...fields } })),
  setPendingCard: (pendingCard) => set({ pendingCard }),
  setConsents: (fields) => set((s) => ({ consents: { ...s.consents, ...fields } })),
  setReferralCode: (referralCode) => set({ referralCode }),
  reset: () => set({
    personal: { ...emptyPersonal },
    selfieUri: '',
    password: '',
    confirmPassword: '',
    biometricOptIn: false,
    emergencyContact: { ...emptyEmergencyContact },
    emergencyContactSkipped: false,
    paymentPreferences: { ...emptyPaymentPreferences },
    pendingCard: null,
    consents: { ...emptyConsents },
    referralCode: '',
  }),
}));
