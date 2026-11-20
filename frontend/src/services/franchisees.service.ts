import api from './api';

export type TenantType = "PROPRIA" | "FRANQUIA" | "WHITE_LABEL";
export type TenantStatus = "PENDENTE" | "EM_ANALISE" | "ATIVO" | "SUSPENSO" | "BLOQUEADO" | "ENCERRADO";

export interface Tenant {
  id: string;
  name: string;
  legalName?: string | null;
  slug: string;
  tenantType: TenantType;
  status: TenantStatus;
  document?: string | null;
  stateRegistration?: string | null;
  municipalRegistration?: string | null;
  contactEmail: string;
  contactPhone?: string | null;
  legalRepName?: string | null;
  legalRepCpf?: string | null;
  legalRepRg?: string | null;
  legalRepEmail?: string | null;
  legalRepPhone?: string | null;
  zipCode?: string | null;
  address?: string | null;
  addressNumber?: string | null;
  addressComplement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  country: string;
  enabledModules?: Record<string, { habilitado: boolean; itens: Record<string, boolean> }> | null;
  enabledPaymentMethods?: string[] | null;
  appName?: string | null;
  logoUrl?: string | null;
  iconUrl?: string | null;
  splashUrl?: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string | null;
  fontFamily: string;
  suspensionReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface CreateTenantPayload {
  name: string;
  legalName?: string;
  tenantType?: TenantType;
  document?: string;
  stateRegistration?: string;
  municipalRegistration?: string;
  codigoIndicacao?: string;
  contactEmail: string;
  contactPhone?: string;
  legalRepName?: string;
  legalRepCpf?: string;
  legalRepRg?: string;
  legalRepEmail?: string;
  legalRepPhone?: string;
  zipCode?: string;
  address?: string;
  addressNumber?: string;
  addressComplement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  country?: string;
  enabledModules?: Record<string, { habilitado: boolean; itens: Record<string, boolean> }>;
  enabledPaymentMethods?: string[];
  appName?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  fontFamily?: string;
  logoUrl?: string;
  iconUrl?: string;
  splashUrl?: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  status: string;
  tenantId?: string | null;
  lastLoginAt?: string | null;
  mfaEnabled: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  tenantId?: string | null;
  userId?: string | null;
  action: string;
  resource?: string | null;
  resourceId?: string | null;
  ip?: string | null;
  createdAt: string;
}

// ─── Tenants / Franquias (via /master, restrito a MASTER_ADMIN/SUPER_ADMIN/AUDITOR_ADMIN) ───

export async function listFranchises(params?: { page?: number; limit?: number }): Promise<PaginatedResponse<Tenant>> {
  const { data } = await api.get('/master/franchises', { params });
  return data as PaginatedResponse<Tenant>;
}

export async function getTenant(id: string): Promise<Tenant> {
  const { data } = await api.get(`/tenants/${id}`);
  return data.data as Tenant;
}

export async function createFranchise(payload: CreateTenantPayload): Promise<Tenant> {
  const { data } = await api.post('/master/franchises', payload);
  return data.data as Tenant;
}

// P6 (hardening): cadastro completo do wizard de franquia numa única chamada
// transacional — antes, o wizard fazia ~6 chamadas HTTP sequenciais
// (createFranchise → configurarRoyalty → billingPlansService.create × N →
// putTenantSettings → gateways → createFranchiseAdmin); uma falha no meio
// deixava tenant/royalty/planos órfãos no banco, sem administrador, e
// reenviar duplicava o tenant. Ver backend/src/master/master.service.ts.
export interface OnboardFranchisePayload {
  tenant: CreateTenantPayload;
  royalty?: {
    royaltyType: "PERCENTUAL" | "FIXED" | "HYBRID";
    percentual?: number;
    fixedAmount?: number;
    setupFee?: number;
    monthlyFee?: number;
    contractTerm?: string;
    startDate?: string;
    renewalDate?: string;
    autoRenew?: boolean;
  };
  billingPlans?: { name: string; billingType: string; value: number; secondaryValue?: number; paymentConfig?: Record<string, unknown>; active?: boolean }[];
  gateways?: { nome: string; fornecedor: string; ambiente?: "Sandbox" | "Produção"; publicKey?: string; secretKey?: string; accessToken?: string; webhookSecret?: string; certificado?: string; chavePix?: string }[];
  settings?: Record<string, string>;
  admin: { name: string; email: string; phone?: string; password: string };
}

export interface OnboardFranchiseResult {
  tenant: Tenant;
  royalty: FranchiseeRoyalty | null;
  billingPlans: { id: string }[];
  gateways: { id: string }[];
  adminUserId: string;
  painelUrl: string;
  adminEmail: string;
  welcomeEmailSent: boolean;
}

export async function onboardFranchise(payload: OnboardFranchisePayload): Promise<OnboardFranchiseResult> {
  const { data } = await api.post('/master/franchises/onboarding', payload);
  return data.data as OnboardFranchiseResult;
}

// null limpa o campo no backend (ex.: inscrição municipal removida na edição).
export async function updateTenant(id: string, payload: { [K in keyof CreateTenantPayload]?: CreateTenantPayload[K] | null }): Promise<Tenant> {
  const { data } = await api.patch(`/master/tenants/${id}`, payload);
  return data.data as Tenant;
}

// Transferência de titularidade (Matriz → novo proprietário): troca empresa +
// responsável legal, bloqueia os administradores atuais e cria o admin do novo
// dono, tudo numa transação. Royalty/mensalidade e operação continuam iguais.
export interface TransferOwnershipPayload {
  novoTitular: {
    legalName: string;
    document: string;
    stateRegistration?: string;
    municipalRegistration?: string;
    legalRepName: string;
    legalRepCpf: string;
    legalRepRg?: string;
    legalRepEmail: string;
    legalRepPhone?: string;
  };
  admin: { name: string; email: string; phone?: string; password: string };
  motivo?: string;
}

export interface TransferOwnershipResult {
  tenant: Tenant;
  adminUserId: string;
  adminEmail: string;
  administradoresBloqueados: { id: string; name: string; email: string; role: string }[];
  painelUrl: string;
  welcomeEmailSent: boolean;
}

// ─── RN-036 — prontidão da operação para o APP (passageiro/motorista) ───
// Mesma avaliação que o backend usa para recusar cadastro/login/corrida com
// 409 TENANT_NOT_PRODUCTION_READY ("serviço indisponível nesta cidade").
export interface ItemProntidaoApp {
  id: string;
  ok: boolean;
  descricao: string;
  bloqueiaPara: ("PASSAGEIRO" | "MOTORISTA")[];
}
export interface ProntidaoApp {
  tenantId: string;
  prontoPassageiro: boolean;
  prontoMotorista: boolean;
  itens: ItemProntidaoApp[];
}

export async function getProntidaoApp(tenantId: string): Promise<ProntidaoApp> {
  const { data } = await api.get(`/franchisees/${tenantId}/production-readiness`);
  return data.data as ProntidaoApp;
}

// ─── Wizard de cadastro em modo edição ───
export interface WizardBillingPlan {
  id: string;
  name: string;
  billingType: "COMMISSION" | "DAILY_FEE" | "MONTHLY_SUBSCRIPTION" | "HYBRID";
  value: number | string;
  secondaryValue: number | string | null;
  paymentConfig: Record<string, any> | null;
  active: boolean;
}

export interface WizardFranquiaDados {
  tenant: Tenant;
  royalty: FranchiseeRoyalty | null;
  billingPlans: WizardBillingPlan[];
  settings: Record<string, string>;
  administradores: { id: string; name: string; email: string; phone: string | null; role: string; status: string }[];
}

export async function carregarWizardFranquia(id: string): Promise<WizardFranquiaDados> {
  const { data } = await api.get(`/master/franchises/${id}/wizard`);
  return data.data as WizardFranquiaDados;
}

export interface SalvarWizardPayload {
  tenant?: { [K in keyof CreateTenantPayload]?: CreateTenantPayload[K] | null };
  royalty?: OnboardFranchisePayload["royalty"];
  billingPlans?: OnboardFranchisePayload["billingPlans"];
  gatewaysNovos?: OnboardFranchisePayload["gateways"];
  settings?: Record<string, string>;
  settingsRemover?: string[];
}

export async function salvarWizardFranquia(id: string, payload: SalvarWizardPayload): Promise<{ tenant: Tenant; gatewaysCriados: { id: string }[]; secoesAlteradas: string[] }> {
  const { data } = await api.put(`/master/franchises/${id}/wizard`, payload);
  return data.data;
}

export async function transferFranchiseOwnership(id: string, payload: TransferOwnershipPayload): Promise<TransferOwnershipResult> {
  const { data } = await api.post(`/master/tenants/${id}/transfer-ownership`, payload);
  return data.data as TransferOwnershipResult;
}

// A Matriz configura a marca de uma franquia pelo mesmo caminho auditado
// (RN-WL-005) que o franqueado usa em PATCH /branding — só muda o alvo.
export interface BrandingPayload {
  appName?: string; logoUrl?: string; iconUrl?: string; splashUrl?: string;
  primaryColor?: string; secondaryColor?: string; accentColor?: string; fontFamily?: string;
}
export async function updateTenantBranding(tenantId: string, payload: BrandingPayload) {
  const { data } = await api.patch(`/master/tenants/${tenantId}/branding`, payload);
  return data.data;
}

export async function activateTenant(id: string): Promise<Tenant> {
  const { data } = await api.patch(`/master/tenants/${id}/activate`);
  return data.data as Tenant;
}

export async function suspendTenant(id: string, reason: string): Promise<Tenant> {
  const { data } = await api.patch(`/master/tenants/${id}/suspend`, { reason });
  return data.data as Tenant;
}

export async function blockTenant(id: string, reason: string): Promise<Tenant> {
  const { data } = await api.patch(`/master/tenants/${id}/block`, { reason });
  return data.data as Tenant;
}

export async function deleteTenant(id: string): Promise<void> {
  await api.delete(`/master/tenants/${id}`);
}

// ─── Usuários administradores da franquia ───

export async function listTenantUsers(tenantId: string): Promise<AdminUser[]> {
  const { data } = await api.get('/users', { params: { tenantId, limit: 100 } });
  return (data.data ?? []) as AdminUser[];
}

// TENANT_ADMIN, não FRANCHISEE — este é o admin operacional completo do tenant
// (mesmo papel que RH atribui a um funcionário com acesso total), com acesso a
// motoristas/veículos/settings/etc. FRANCHISEE é um papel à parte, mais restrito,
// usado só nos endpoints de portal financeiro/royalties do franqueado.
export async function createFranchiseAdmin(payload: { name: string; email: string; phone?: string; password: string; tenantId: string }): Promise<AdminUser> {
  const { data } = await api.post('/users', { ...payload, role: 'TENANT_ADMIN' });
  return data.data as AdminUser;
}

// ─── Auditoria ───

export async function listAuditLogs(tenantId: string, page = 1, limit = 20): Promise<PaginatedResponse<AuditLogEntry>> {
  const { data } = await api.get('/audit-logs', { params: { tenantId, page, limit } });
  return data as PaginatedResponse<AuditLogEntry>;
}

export interface FranchiseeStats {
  tenantId: string;
  totalCorridas: number;
  corridasHoje: number;
  faturamento: number;
  faturamentoHoje: number;
  /** Royalty sobre o faturamento do mês corrente. */
  royaltyEstimado: number;
  /** Royalty acumulado sobre todo o faturamento histórico. */
  royaltyHistorico: number;
  motoristasAtivos: number;
  /** `null` quando ainda não há avaliações — nunca um 5.0 fabricado. */
  avaliacaoMedia: number | null;
}

export interface FranchiseeRoyalty {
  id: string;
  tenantId: string;
  royaltyType: string;
  percentual?: number;
  fixedAmount?: number;
  minAmount?: number;
  setupFee?: number;
  monthlyFee?: number;
  contractTerm?: string | null;
  startDate?: string | null;
  renewalDate?: string | null;
  autoRenew?: boolean;
  active: boolean;
}

export async function getDashboardFranqueado(tenantId: string): Promise<FranchiseeStats> {
  const { data } = await api.get(`/franchisees/${tenantId}/dashboard`);
  return data.data;
}

export async function getRoyaltyConfig(tenantId: string): Promise<FranchiseeRoyalty | null> {
  try {
    const { data } = await api.get(`/franchisees/royalty/${tenantId}`);
    return data.data;
  } catch {
    return null;
  }
}

export async function configurarRoyalty(tenantId: string, payload: {
  royaltyType: "PERCENTUAL" | "FIXED" | "HYBRID";
  percentual?: number;
  fixedAmount?: number;
  setupFee?: number;
  monthlyFee?: number;
  contractTerm?: string;
  startDate?: string;
  renewalDate?: string;
  autoRenew?: boolean;
  active?: boolean;
}): Promise<FranchiseeRoyalty> {
  const { data } = await api.patch(`/franchisees/royalty/${tenantId}`, payload);
  return data.data;
}

// ─── Configurações/integrações por franquia (Matriz configurando qualquer tenant) ───

export async function getTenantSettings(tenantId: string): Promise<Record<string, string>> {
  const { data } = await api.get(`/master/tenants/${tenantId}/settings`);
  return data.data ?? {};
}

export async function putTenantSettings(tenantId: string, updates: Record<string, string>): Promise<Record<string, string>> {
  const { data } = await api.put(`/master/tenants/${tenantId}/settings`, updates);
  return data.data ?? {};
}

export async function testGoogleMapsKey(apiKey: string): Promise<{ valid: boolean; message: string }> {
  const { data } = await api.post('/master/integrations/google-maps/test', { apiKey });
  return data.data;
}

export interface GoogleMapsApiCheck { name: string; status: 'ok' | 'error' | 'not_applicable'; message: string }

export async function testGoogleMapsApis(apiKey: string): Promise<GoogleMapsApiCheck[]> {
  const { data } = await api.post('/master/integrations/google-maps/test-apis', { apiKey });
  return data.data;
}

// Clima (OpenWeatherMap) — Plataforma & Integrações → Clima. Consumido pelo
// WeatherService da Central de Inteligência Urbana.
export async function testWeatherKey(apiKey: string): Promise<{ valid: boolean; message: string }> {
  const { data } = await api.post('/master/integrations/weather/test', { apiKey });
  return data.data;
}

export async function testGatewayKey(provider: string, apiKey: string, ambiente: string): Promise<{ valid: boolean; message: string }> {
  const { data } = await api.post('/master/integrations/gateway/test', { provider, apiKey, ambiente });
  return data.data;
}

export async function testAIKey(provider: string, apiKey: string): Promise<{ valid: boolean; message: string }> {
  const { data } = await api.post('/master/integrations/ai/test', { provider, apiKey });
  return data.data;
}

export async function testWhatsAppKey(provider: string, urlBase: string, apiKey: string): Promise<{ valid: boolean; message: string }> {
  const { data } = await api.post('/master/integrations/whatsapp/test', { provider, urlBase, apiKey });
  return data.data;
}

export async function gerarWhatsAppQr(provider: string, urlBase: string, apiKey: string, instanceName: string): Promise<{ available: boolean; qrCodeBase64?: string; message: string }> {
  const { data } = await api.post('/master/integrations/whatsapp/qr', { provider, urlBase, apiKey, instanceName });
  return data.data;
}

export async function statusWhatsAppQr(provider: string, urlBase: string, apiKey: string, instanceName: string): Promise<{ connected: boolean; state: string }> {
  const { data } = await api.get('/master/integrations/whatsapp/qr-status', { params: { provider, urlBase, apiKey, instanceName } });
  return data.data;
}

export async function listarCorridas(tenantId: string, page = 1, limit = 20, params?: Record<string, unknown>) {
  const { data } = await api.get(`/corridas`, { params: { tenantId, page, limit, ...params } });
  return data;
}

export async function listarMotoristasFranqueado(tenantId: string, page = 1, limit = 20) {
  const { data } = await api.get(`/motoristas`, { params: { tenantId, page, limit } });
  return data;
}

export async function getFinancialSummary(tenantId: string, month?: number, year?: number) {
  const { data } = await api.get(`/franchisees/${tenantId}/financial`, { params: { month, year } });
  return data.data;
}

export async function listarRoyalties(tenantId: string): Promise<FranchiseeRoyalty[]> {
  const { data } = await api.get(`/franchisees/${tenantId}/royalties`);
  return data.data ?? [];
}
