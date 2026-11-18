import { File } from 'expo-file-system';
import { api, TIMEOUT_CADASTRO_MS } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { secureStorage } from '@core/storage/secureStore';
import {
  PersonalData, EmergencyContactData, PaymentPreferencesData, PendingCardData, ConsentsData,
} from '../types/passengerRegistration.types';
import { birthDateToIso } from '../validations/passengerRegistration.schema';

async function fileToBase64(uri: string): Promise<string> {
  return new File(uri).base64();
}

export interface RegisterPassengerPayload {
  tenantId: string;
  personal: PersonalData;
  selfieUri: string;
  password: string;
  biometricOptIn: boolean;
  emergencyContact: EmergencyContactData | null;
  paymentPreferences: PaymentPreferencesData;
  consents: ConsentsData;
  // RN-040 — versões dos documentos exibidos (GET /public/legal-terms).
  termos: Array<{ documentType: string; versao: string }>;
  // RN-038 — token de telefone verificado (PhoneOtpScreen).
  phoneVerificationToken: string;
  referralCode?: string;
}

export const passengerRegistrationService = {
  // `tenantId` — quando já resolvido pela tela de Localização (@store/app.store)
  // — garante que enabledPaymentMethods venha da franquia REAL, não do "1º
  // tenant ATIVO" que este endpoint devolve por padrão.
  // F0-06 — sempre o tenant escolhido na Localização (nunca "o 1º ATIVO").
  async fetchDefaultTenant(tenantId: string): Promise<{ id: string; name: string; enabledPaymentMethods: string[] | null }> {
    const { data } = await api.get(Endpoints.TENANT_PUBLIC_DEFAULT, { params: { tenantId } });
    return data.data;
  },

  async register(payload: RegisterPassengerPayload) {
    const body = {
      tenantId: payload.tenantId,
      name: payload.personal.name,
      lastName: payload.personal.lastName,
      email: payload.personal.email,
      phone: payload.personal.phone,
      cpf: payload.personal.cpf,
      birthDate: birthDateToIso(payload.personal.birthDate),
      zipCode: payload.personal.zipCode || undefined,
      country: payload.personal.country || undefined,
      address: payload.personal.address || undefined,
      addressNumber: payload.personal.addressNumber || undefined,
      addressComplement: payload.personal.addressComplement || undefined,
      neighborhood: payload.personal.neighborhood || undefined,
      city: payload.personal.city || undefined,
      state: payload.personal.state || undefined,
      selfieBase64: payload.selfieUri ? await fileToBase64(payload.selfieUri) : undefined,
      password: payload.password,
      biometricOptIn: payload.biometricOptIn,
      emergencyContact: payload.emergencyContact
        ? {
          nome: payload.emergencyContact.nome,
          parentesco: payload.emergencyContact.parentesco,
          telefone: payload.emergencyContact.telefone,
        }
        : undefined,
      // Cartão NUNCA entra aqui — ver passengerRegistrationService.saveCard,
      // chamado depois, já autenticado (mesmo raciocínio do DTO no backend).
      paymentPreferences: {
        aceitaDinheiro: payload.paymentPreferences.aceitaDinheiro,
        pixKeyType: payload.paymentPreferences.pixKeyType || undefined,
        pixKeyValue: payload.paymentPreferences.pixKeyValue || undefined,
      },
      consents: payload.consents,
      termos: payload.termos,
      phoneVerificationToken: payload.phoneVerificationToken,
      referralCode: payload.referralCode?.trim() ? payload.referralCode.trim().toUpperCase() : undefined,
    };

    // Prazo próprio: a selfie passa pelo antivírus no backend (até 15s por
    // tentativa, 2 tentativas). Com o padrão de 10s o app desistia, mostrava
    // "Não foi possível concluir o cadastro" e a conta era criada mesmo assim
    // — a nova tentativa caía em "e-mail já cadastrado".
    const { data } = await api.post(Endpoints.PASSENGER_REGISTER, body, { timeout: TIMEOUT_CADASTRO_MS });
    const result = data.data as { access_token: string; refresh_token: string; user: unknown; passageiro: unknown };

    // Login automático — o cadastro já retorna sessão válida, sem precisar
    // passar pela tela de Login nem por hack de dev.
    await secureStorage.setToken(result.access_token);
    await secureStorage.setRefreshToken(result.refresh_token);

    return result;
  },

  // Chamado só em TermsScreen.tsx, logo depois de register() (sessão real já
  // criada) — dados brutos do cartão trafegam nesta única requisição
  // autenticada e nunca são persistidos localmente.
  async saveCard(card: PendingCardData, holderDocument: string): Promise<void> {
    await api.post(Endpoints.PASSENGER_CARDS, {
      holderName: card.holderName,
      number: card.number.replace(/\D/g, ''),
      expiryMonth: card.expiryMonth.padStart(2, '0'),
      expiryYear: card.expiryYear,
      ccv: card.ccv,
      holderDocument: holderDocument.replace(/\D/g, ''),
    });
  },
};
