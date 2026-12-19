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
  // F0-04 — fotos do veículo (opcional): posição → uri local.
  vehiclePhotos: Record<string, string>;
  documents: Record<string, DocumentDraft>;
  selectedServiceOptions: string[];
  banking: BankingData;
  password: string;
  confirmPassword: string;
  biometricOptIn: boolean;
  contractId: string | null;
  contractAccepted: boolean;
  // P0-23 — aceite do tratamento de dados (LGPD), enviado ao backend.
  lgpdAccepted: boolean;
  // RN-040 — versões dos documentos legais aceitos (vindas do backend).
  termos: Array<{ documentType: string; versao: string }>;
  billingPlanId: string | null;
  referralCode: string;
  // "Completar cadastro" (motorista criado pelo painel): o wizard roda logado,
  // pré-preenchido, e o envio final atualiza o cadastro existente.
  completar: CompletarCadastroContexto | null;

  setHasHydrated: (done: boolean) => void;
  setStep: (step: number) => void;
  setSelfie: (uri: string | null) => void;
  setPersonal: (fields: Partial<PersonalData>) => void;
  setAddress: (fields: Partial<AddressData>) => void;
  setVehicle: (fields: Partial<VehicleData>) => void;
  setVehiclePhoto: (tipo: string, uri: string | null) => void;
  setDocument: (tipoDocumentoId: string, doc: DocumentDraft) => void;
  removeDocument: (tipoDocumentoId: string) => void;
  toggleServiceOption: (serviceOptionId: string) => void;
  setBanking: (fields: Partial<BankingData>) => void;
  setCredentials: (password: string, confirmPassword: string) => void;
  setBiometricOptIn: (optIn: boolean) => void;
  setContract: (contractId: string, accepted: boolean, lgpdAccepted: boolean, termos?: Array<{ documentType: string; versao: string }>) => void;
  setBillingPlan: (billingPlanId: string) => void;
  setReferralCode: (referralCode: string) => void;
  iniciarCompletar: (ctx: CompletarCadastroContexto, rascunho: { personal: PersonalData; address: AddressData; banking: BankingData }) => void;
  reset: () => void;
}

export interface CompletarCadastroContexto {
  tenantId: string;
  telefoneVerificado: boolean;
  telefoneConta: string;
  temFoto: boolean;
  veiculo: { placa: string; marca: string; modelo: string } | null;
  documentosEntregues: string[];
}

const emptyPersonal: PersonalData = { name: '', lastName: '', email: '', phone: '', cpf: '', birthDate: '', sexo: null, cnhNumero: '', cnhCategoria: null, cnhValidade: '' };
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
//
// Achado real de auditoria de segurança (2026-09): pelo mesmo motivo,
// `banking` (conta bancária + valor da chave PIX, Etapa 06) e o CPF dentro de
// `personal` (Etapa 01) também não podem ir para o AsyncStorage em texto
// puro — é armazenamento não criptografado no aparelho (ao contrário do
// SecureStore usado pro token de sessão, ver core/storage/secureStore.ts) e,
// pra CPF+dados bancários, exposto a qualquer extração de backup/root, é
// dado sensível demais pra ficar em disco sem cifra. Mesmo tratamento:
// stripBankingAndCpf() abaixo remove os dois do que é persistido (o resto do
// rascunho continua salvo normalmente); quem fechar o app com esses campos
// já preenchidos precisa redigitá-los ao retomar — o `banking`/`personal.cpf`
// em memória durante a sessão atual não é afetado, só o snapshot em disco.
export const useDriverRegistrationStore = create<DriverRegistrationState>()(
  persist(
    (set) => ({
      hasHydrated: false,
      currentStep: 1,
      selfieUri: null,
      personal: emptyPersonal,
      address: emptyAddress,
      vehicle: emptyVehicle,
      vehiclePhotos: {},
      documents: {},
      selectedServiceOptions: [],
      banking: emptyBanking,
      password: '',
      confirmPassword: '',
      biometricOptIn: false,
      contractId: null,
      contractAccepted: false,
      lgpdAccepted: false,
      termos: [],
      billingPlanId: null,
      referralCode: '',
      completar: null,

      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
      setStep: (currentStep) => set({ currentStep }),
      setSelfie: (selfieUri) => set({ selfieUri }),
      setPersonal: (fields) => set((s) => ({ personal: { ...s.personal, ...fields } })),
      setAddress: (fields) => set((s) => ({ address: { ...s.address, ...fields } })),
      setVehicle: (fields) => set((s) => ({ vehicle: { ...s.vehicle, ...fields } })),
      setVehiclePhoto: (tipo, uri) => set((s) => {
        const next = { ...s.vehiclePhotos };
        if (uri) next[tipo] = uri; else delete next[tipo];
        return { vehiclePhotos: next };
      }),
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
      setContract: (contractId, contractAccepted, lgpdAccepted, termos = []) => set({ contractId, contractAccepted, lgpdAccepted, termos }),
      setBillingPlan: (billingPlanId) => set({ billingPlanId }),
      setReferralCode: (referralCode) => set({ referralCode }),
      iniciarCompletar: (completar, rascunho) => set({
        currentStep: 1, selfieUri: null, personal: rascunho.personal, address: rascunho.address, vehicle: emptyVehicle, vehiclePhotos: {},
        documents: {}, selectedServiceOptions: [], banking: rascunho.banking, password: '', confirmPassword: '',
        biometricOptIn: false, contractId: null, contractAccepted: false, lgpdAccepted: false, termos: [], billingPlanId: null, referralCode: '',
        completar,
      }),
      reset: () => set({
        currentStep: 1, selfieUri: null, personal: emptyPersonal, address: emptyAddress, vehicle: emptyVehicle, vehiclePhotos: {},
        documents: {}, selectedServiceOptions: [], banking: emptyBanking, password: '', confirmPassword: '',
        biometricOptIn: false, contractId: null, contractAccepted: false, lgpdAccepted: false, termos: [], billingPlanId: null, referralCode: '',
        completar: null,
      }),
    }),
    {
      name: '@techdriver:driver-registration',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        currentStep: s.currentStep, selfieUri: s.selfieUri, personal: { ...s.personal, cpf: '', cnhNumero: '' }, address: s.address, vehicle: s.vehicle, vehiclePhotos: s.vehiclePhotos,
        documents: s.documents, selectedServiceOptions: s.selectedServiceOptions, contractId: s.contractId,
        contractAccepted: s.contractAccepted, lgpdAccepted: s.lgpdAccepted, termos: s.termos, billingPlanId: s.billingPlanId, referralCode: s.referralCode, completar: s.completar,
        // banking fica de fora de propósito — ver comentário acima do store.
      }),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
    },
  ),
);
