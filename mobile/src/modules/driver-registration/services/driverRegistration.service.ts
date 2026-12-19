import { File } from 'expo-file-system';
import { api, TIMEOUT_CADASTRO_MS } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { secureStorage } from '@core/storage/secureStore';
import {
  AddressData, BankingData, BillingModalitiesDto, DriverContractDto, DriverDocumentTypeDto,
  PersonalData, ServiceOptionDto, Sexo, VehicleCategoryDto, VehicleData,
} from '../types/driverRegistration.types';
import { birthDateToIso } from '../validations/driverRegistration.schema';

async function fileToBase64(uri: string): Promise<string> {
  return new File(uri).base64();
}

export interface RegisterDriverPayload {
  tenantId: string;
  personal: PersonalData;
  address: AddressData;
  selfieUri: string | null;
  vehicle: VehicleData;
  vehiclePhotos?: Record<string, string>;
  documents: Record<string, { uri: string; nome: string }>;
  selectedServiceOptions: string[];
  banking: BankingData;
  password: string;
  contractId: string;
  contractAccepted: boolean;
  lgpdAccepted: boolean;
  termos: Array<{ documentType: string; versao: string }>;
  // RN-038 — token de telefone verificado (PhoneOtpScreen).
  phoneVerificationToken: string;
  billingPlanId: string;
  referralCode?: string;
}

export const driverRegistrationService = {
  async fetchDocumentTypes(tenantId: string): Promise<DriverDocumentTypeDto[]> {
    const { data } = await api.get(Endpoints.DRIVER_REGISTRATION_DOCUMENT_TYPES, { params: { tenantId } });
    return data.data;
  },

  async fetchVehicleCategories(tenantId: string): Promise<VehicleCategoryDto[]> {
    const { data } = await api.get(Endpoints.DRIVER_REGISTRATION_VEHICLE_CATEGORIES, { params: { tenantId } });
    return data.data;
  },

  async fetchServiceOptions(tenantId: string): Promise<ServiceOptionDto[]> {
    const { data } = await api.get(Endpoints.DRIVER_REGISTRATION_SERVICE_OPTIONS, { params: { tenantId } });
    return data.data;
  },

  async fetchContract(tenantId: string): Promise<DriverContractDto | null> {
    try {
      const { data } = await api.get(Endpoints.DRIVER_REGISTRATION_CONTRACT, { params: { tenantId } });
      return data.data;
    } catch {
      return null; // nenhum contrato configurado ainda — tela trata como estado vazio
    }
  },

  async fetchBillingModalities(tenantId: string): Promise<BillingModalitiesDto> {
    const { data } = await api.get(Endpoints.DRIVER_REGISTRATION_MODALITIES, { params: { tenantId } });
    return data.data;
  },

  // RN-075 — mesma conta de passageiro (autenticada): sem e-mail/senha/tenant,
  // que o backend tira da conta. Não troca a sessão.
  async registerExistingAccount(payload: RegisterDriverPayload) {
    const body = await montarCorpo(payload);
    delete (body as any).email; delete (body as any).password; delete (body as any).tenantId;
    if (!body.phoneVerificationToken) delete (body as any).phoneVerificationToken;
    const { data } = await api.post(Endpoints.DRIVER_REGISTER_EXISTING, body, { timeout: TIMEOUT_CADASTRO_MS });
    return data.data as { motorista: { status: string } };
  },

  // "Completar cadastro" (motorista criado pelo painel): mesmo corpo do
  // autocadastro, sem e-mail/senha/tenant (vêm da conta). Sem veículo quando a
  // franquia já cadastrou um; sem token de OTP quando o telefone já estava
  // verificado na conta. Não troca a sessão.
  async completarCadastro(payload: RegisterDriverPayload, opcoes: { semVeiculo: boolean }) {
    const body = await montarCorpo(payload);
    delete (body as any).email; delete (body as any).password; delete (body as any).tenantId;
    if (!body.phoneVerificationToken) delete (body as any).phoneVerificationToken;
    if (opcoes.semVeiculo) { delete (body as any).vehicle; delete (body as any).vehiclePhotos; }
    const { data } = await api.post(Endpoints.DRIVER_REGISTER_COMPLETAR, body, { timeout: TIMEOUT_CADASTRO_MS });
    return data.data as { motorista: { status: string } };
  },

  async register(payload: RegisterDriverPayload) {
    const body = await montarCorpo(payload);
    // Fotos/documentos passam pelo antivírus no backend — ver TIMEOUT_CADASTRO_MS.
    const { data } = await api.post(Endpoints.DRIVER_REGISTER, body, { timeout: TIMEOUT_CADASTRO_MS });
    const result = data.data as { access_token: string; refresh_token: string; user: unknown; motorista: unknown };

    // Login automático — o cadastro já retorna sessão válida, sem precisar
    // passar pela tela de Login nem pelo hack devHomeRole.
    await secureStorage.setToken(result.access_token);
    await secureStorage.setRefreshToken(result.refresh_token);

    return result;
  },
};

async function montarCorpo(payload: RegisterDriverPayload) {
  {
    const documents = await Promise.all(
      Object.entries(payload.documents).map(async ([tipoDocumentoId, doc]) => ({
        tipoDocumentoId,
        arquivoNome: doc.nome,
        arquivoBase64: await fileToBase64(doc.uri),
      })),
    );

    const body = {
      tenantId: payload.tenantId,
      name: `${payload.personal.name} ${payload.personal.lastName}`.trim(),
      email: payload.personal.email,
      phone: payload.personal.phone,
      cpf: payload.personal.cpf,
      birthDate: birthDateToIso(payload.personal.birthDate),
      sexo: payload.personal.sexo as Sexo,
      cnhNumero: payload.personal.cnhNumero.replace(/\D/g, ''),
      cnhCategoria: payload.personal.cnhCategoria,
      cnhValidade: birthDateToIso(payload.personal.cnhValidade),
      zipCode: payload.address.zipCode || undefined,
      country: payload.address.country || undefined,
      address: payload.address.address || undefined,
      addressNumber: payload.address.addressNumber || undefined,
      addressComplement: payload.address.addressComplement || undefined,
      neighborhood: payload.address.neighborhood || undefined,
      city: payload.address.city || undefined,
      state: payload.address.state || undefined,
      selfieBase64: payload.selfieUri ? await fileToBase64(payload.selfieUri) : undefined,
      vehicle: {
        marca: payload.vehicle.marca,
        modelo: payload.vehicle.modelo,
        ano: payload.vehicle.ano,
        cor: payload.vehicle.cor,
        placa: payload.vehicle.placa,
        serviceCategoryId: payload.vehicle.serviceCategoryId,
      },
      documents,
      // F0-04 — fotos do veículo como data URL (o backend confere os bytes).
      vehiclePhotos: await Promise.all(Object.entries(payload.vehiclePhotos ?? {}).map(async ([tipo, uri]) => ({
        tipo, dataUrl: `data:image/jpeg;base64,${await fileToBase64(uri)}`,
      }))),
      selectedServiceOptions: payload.selectedServiceOptions,
      banking: {
        bank: payload.banking.bank,
        agency: payload.banking.agency,
        account: payload.banking.account,
        accountType: payload.banking.accountType,
        pixKeyType: payload.banking.pixKeyType,
        pixKeyValue: payload.banking.pixKeyValue,
      },
      password: payload.password,
      contractId: payload.contractId,
      contractAccepted: payload.contractAccepted,
      lgpdAccepted: payload.lgpdAccepted,
      termos: payload.termos,
      phoneVerificationToken: payload.phoneVerificationToken,
      billingPlanId: payload.billingPlanId,
      referralCode: payload.referralCode?.trim() ? payload.referralCode.trim().toUpperCase() : undefined,
    };

    return body;
  }
}
