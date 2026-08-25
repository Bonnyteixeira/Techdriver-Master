import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AddressData, BankingData, DocumentDraft, PersonalData, VehicleData } from './types/driverRegistration.types';

interface DriverRegistrationState {
  hasHydrated: boolean;
  currentStep: number;
  selfieUri: string | null;
  personal: PersonalData;
  address: AddressData;
  vehicle: VehicleData;
  documents: Record<string, DocumentDraft>;
  selectedServiceOptions: string[];
  banking: BankingData;
  password: string;
  confirmPassword: string;
  biometricOptIn: boolean;
  contractId: string | null;
  contractAccepted: boolean;
  billingPlanId: string | null;
  referralCode: string;

  setHasHydrated: (done: boolean) => void;
  setStep: (step: number) => void;
  setSelfie: (uri: string | null) => void;
  setPersonal: (fields: Partial<PersonalData>) => void;
  setAddress: (fields: Partial<AddressData>) => void;
  setVehicle: (fields: Partial<VehicleData>) => void;
  setDocument: (tipoDocumentoId: string, doc: DocumentDraft) => void;
  removeDocument: (tipoDocumentoId: string) => void;
  toggleServiceOption: (serviceOptionId: string) => void;
  setBanking: (fields: Partial<BankingData>) => void;
  setCredentials: (password: string, confirmPassword: string) => void;
  setBiometricOptIn: (optIn: boolean) => void;
  setContract: (contractId: string, accepted: boolean) => void;
  setBillingPlan: (billingPlanId: string) => void;
  setReferralCode: (referralCode: string) => void;
  reset: () => void;
}

const emptyPersonal: PersonalData = { name: '', lastName: '', email: '', phone: '', cpf: '', birthDate: '', sexo: null };
const emptyAddress: AddressData = {
  zipCode: '', country: '', address: '', addressNumber: '', addressComplement: '', neighborhood: '', city: '', state: '',
};
const emptyVehicle: VehicleData = { marca: '', modelo: '', ano: null, cor: '', placa: '', serviceCategoryId: null };
const emptyBanking: BankingData = { bank: '', agency: '', account: '', accountType: null, pixKeyType: null, pixKeyValue: '' };

// Wizard de cadastro de motorista — persiste o rascunho pra permitir retomar
// depois de fechar o app (mesmo padrão exato de mobile/src/store/app.store.ts:
// persist + AsyncStorage + partialize + hasHydrated). `password`/`confirmPassword`
// ficam de fora do partialize de propósito — nunca gravamos senha em texto no
// AsyncStorage; quem retomar o cadastro precisa redigitar a partir da Etapa 07.
export const useDriverRegistrationStore = create<DriverRegistrationState>()(
  persist(
    (set) => ({
      hasHydrated: false,
      currentStep: 1,
      selfieUri: null,
      personal: emptyPersonal,
      address: emptyAddress,
      vehicle: emptyVehicle,
      documents: {},
      selectedServiceOptions: [],
      banking: emptyBanking,
      password: '',
      confirmPassword: '',
      biometricOptIn: false,
      contractId: null,
      contractAccepted: false,
      billingPlanId: null,
      referralCode: '',

      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
      setStep: (currentStep) => set({ currentStep }),
      setSelfie: (selfieUri) => set({ selfieUri }),
      setPersonal: (fields) => set((s) => ({ personal: { ...s.personal, ...fields } })),
      setAddress: (fields) => set((s) => ({ address: { ...s.address, ...fields } })),
      setVehicle: (fields) => set((s) => ({ vehicle: { ...s.vehicle, ...fields } })),
      setDocument: (tipoDocumentoId, doc) => set((s) => ({ documents: { ...s.documents, [tipoDocumentoId]: doc } })),
      removeDocument: (tipoDocumentoId) => set((s) => {
        const next = { ...s.documents };
        delete next[tipoDocumentoId];
        return { documents: next };
      }),
      toggleServiceOption: (serviceOptionId) => set((s) => ({
        selectedServiceOptions: s.selectedServiceOptions.includes(serviceOptionId)
          ? s.selectedServiceOptions.filter((id) => id !== serviceOptionId)
          : [...s.selectedServiceOptions, serviceOptionId],
      })),
      setBanking: (fields) => set((s) => ({ banking: { ...s.banking, ...fields } })),
      setCredentials: (password, confirmPassword) => set({ password, confirmPassword }),
      setBiometricOptIn: (biometricOptIn) => set({ biometricOptIn }),
      setContract: (contractId, contractAccepted) => set({ contractId, contractAccepted }),
      setBillingPlan: (billingPlanId) => set({ billingPlanId }),
      setReferralCode: (referralCode) => set({ referralCode }),
      reset: () => set({
        currentStep: 1, selfieUri: null, personal: emptyPersonal, address: emptyAddress, vehicle: emptyVehicle,
        documents: {}, selectedServiceOptions: [], banking: emptyBanking, password: '', confirmPassword: '',
        biometricOptIn: false, contractId: null, contractAccepted: false, billingPlanId: null, referralCode: '',
      }),
    }),
    {
      name: '@techdriver:driver-registration',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        currentStep: s.currentStep, selfieUri: s.selfieUri, personal: s.personal, address: s.address, vehicle: s.vehicle,
        documents: s.documents, selectedServiceOptions: s.selectedServiceOptions, banking: s.banking, contractId: s.contractId,
        contractAccepted: s.contractAccepted, billingPlanId: s.billingPlanId, referralCode: s.referralCode,
      }),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
    },
  ),
);
