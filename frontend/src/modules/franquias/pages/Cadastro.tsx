import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle, AlertCircle, XCircle, Loader2, ChevronDown, Store } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../components/ui/select";
import { Progress } from "../../../components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";
import GlobalHelp from "../../../components/help/GlobalHelp";
import { MODULOS_E_ITENS } from "../../../lib/modulosPermissao";
import type { ModuloDef } from "../../../lib/modulosPermissao";
import { COUNTRIES, DEFAULT_COUNTRY } from "../../../lib/countries";
import {
  onboardFranchise, testGoogleMapsKey,
  testGatewayKey, testAIKey, testWhatsAppKey, gerarWhatsAppQr, statusWhatsAppQr,
  carregarWizardFranquia, salvarWizardFranquia,
} from "../../../services/franchisees.service";
import type { CreateTenantPayload, TenantType, WizardBillingPlan, WizardFranquiaDados } from "../../../services/franchisees.service";
import type { BillingType } from "../../../services/billing-plans.service";
import { roteamentoFinanceiroService, catalogoProvedores, gatewaysService } from "../../../services/payment-providers.service";
import type { CatalogoProvedor, ServicoGateway, ContextoNegocio, MetodoPagamento, Gateway, RegraRoteamento } from "../../../services/payment-providers.service";
import { SERVICOS_GATEWAY } from "../../../services/payment-providers.service";

const estados = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

type MeiosPagamento = {
  pix: boolean;
  credito: boolean;
  debito: boolean;
  boleto: boolean;
};

// Rascunho local de um gateway — materializado como tenant_payment_provider
// real (POST /payment-providers/gateways) só depois que a franquia é criada
// e um tenantId real existe.
interface GatewayDraft {
  tempId: string;
  nome: string;
  fornecedor: string;
  ambiente: "Sandbox" | "Produção";
  publicKey: string;
  secretKey: string;
  accessToken: string;
  webhookSecret: string;
  descricao: string;
  servicos: ServicoGateway[];
  testado: "NAO_TESTADA" | "TESTANDO" | "CONECTADA" | "ERRO";
  // Modo edição: gateway que já existe no banco (tempId === idReal). As
  // credenciais dele não voltam para o wizard — continuam guardadas e são
  // trocadas em Pagamentos/Plataforma; aqui ele pode ser testado ou removido.
  idReal?: string;
}

// Payment Routing Engine (Fase 1): cada combinação contexto+método é uma
// regra independente — o wizard só configura a prioridade 1 de um conjunto
// inicial de combos comuns; prioridades 2-4 (failover) e outros contextos
// ficam pra tela completa de Roteamento Financeiro depois da franquia criada.
// MEN-09 / D3 — boleto só na mensalidade do motorista, nunca na corrida
// (o servidor recusa CORRIDA/BOLETO, CAP-13).
const OPERACOES_FINANCEIRAS: { key: string; contexto: ContextoNegocio; metodoPagamento: MetodoPagamento; label: string }[] = [
  { key: "corrida-pix", contexto: "CORRIDA", metodoPagamento: "PIX", label: "Corrida — PIX" },
  { key: "corrida-cartao", contexto: "CORRIDA", metodoPagamento: "CARTAO_CREDITO", label: "Corrida — Cartão de Crédito" },
  { key: "royalty-boleto", contexto: "ROYALTY", metodoPagamento: "BOLETO", label: "Royalty — Boleto" },
  { key: "mensalidade-pix", contexto: "MENSALIDADE", metodoPagamento: "PIX", label: "Mensalidade — PIX" },
  { key: "mensalidade-boleto", contexto: "MENSALIDADE", metodoPagamento: "BOLETO", label: "Mensalidade — Boleto" },
  { key: "assinatura-pix", contexto: "ASSINATURA", metodoPagamento: "PIX", label: "Assinatura — PIX" },
];

const METODOS_PAGAMENTO_LABELS: Record<keyof MeiosPagamento, string> = {
  pix: "PIX",
  credito: "Cartão de Crédito",
  debito: "Cartão de Débito",
  boleto: "Boleto Bancário",
};

const GATEWAY_METODOS_SUPORTADOS: Record<string, (keyof MeiosPagamento)[]> = {
  "Mercado Pago": ["pix", "credito", "debito", "boleto"],
  "Asaas": ["pix", "credito", "boleto"],
  "Pagar.me": ["pix", "credito", "debito"],
  "Stripe": ["credito", "debito"],
  "Outro": ["pix", "credito", "debito", "boleto"],
};

type ParcelasOpcao = "1" | "2" | "3" | "4";

const PARCELAS_OPCOES: ParcelasOpcao[] = ["1", "2", "3", "4"];

const parseValor = (valor: string): number => Number(valor.replace(",", ".")) || 0;

const calcularSemanal = (valorMensal: string, parcelas: ParcelasOpcao): number => {
  const valor = parseValor(valorMensal);
  const n = Number(parcelas);
  return n > 0 ? valor / n : 0;
};

const formatarMoeda = (valor: number): string =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const resumoMeiosPagamento = (
  meios: MeiosPagamento,
  creditoParcelas: ParcelasOpcao,
  boletoParcelas: ParcelasOpcao
): string => {
  const partes: string[] = [];
  if (meios.pix) partes.push("PIX");
  if (meios.credito) partes.push(`Crédito até ${creditoParcelas}x`);
  if (meios.debito) partes.push("Débito");
  if (meios.boleto) partes.push(`Boleto até ${boletoParcelas}x`);
  return partes.length > 0 ? partes.join(" · ") : "Nenhum meio selecionado";
};

const ParcelasSelect: React.FC<{
  label: string;
  value: ParcelasOpcao;
  onChange: (value: ParcelasOpcao) => void;
}> = ({ label, value, onChange }) => (
  <Select value={value} onValueChange={(v) => onChange(v as ParcelasOpcao)}>
    <SelectTrigger label={label}>
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      {PARCELAS_OPCOES.map((p) => (
        <SelectItem key={p} value={p}>{p}x</SelectItem>
      ))}
    </SelectContent>
  </Select>
);

const MeiosPagamentoBloco: React.FC<{
  meios: MeiosPagamento;
  onToggleMeio: (meio: keyof MeiosPagamento, value: boolean) => void;
  creditoMaxParcelas: ParcelasOpcao;
  onCreditoMaxParcelas: (value: ParcelasOpcao) => void;
  creditoJuros: boolean;
  onCreditoJuros: (value: boolean) => void;
  boletoMaxParcelas: ParcelasOpcao;
  onBoletoMaxParcelas: (value: ParcelasOpcao) => void;
  boletoRepasse: boolean;
  onBoletoRepasse: (value: boolean) => void;
}> = ({
  meios, onToggleMeio,
  creditoMaxParcelas, onCreditoMaxParcelas, creditoJuros, onCreditoJuros,
  boletoMaxParcelas, onBoletoMaxParcelas, boletoRepasse, onBoletoRepasse,
}) => (
  <div className="space-y-4">
    <p className="text-sm font-medium text-neutral-300">Meios de Pagamento Aceitos</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {([
        { key: "pix", label: "PIX" },
        { key: "credito", label: "Cartão de Crédito" },
        { key: "debito", label: "Cartão de Débito" },
        { key: "boleto", label: "Boleto Bancário" },
      ] as { key: keyof MeiosPagamento; label: string }[]).map((item) => (
        <label key={item.key} className="flex items-center gap-3 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm">
          <input
            type="checkbox"
            checked={meios[item.key]}
            onChange={(event) => onToggleMeio(item.key, event.target.checked)}
            className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
          />
          {item.label}
        </label>
      ))}
    </div>

    {meios.pix && (
      <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4 text-sm text-neutral-400">
        Pagamento à vista via PIX. Sem parcelamento.
      </div>
    )}

    {meios.credito && (
      <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4 space-y-3">
        <p className="text-sm font-medium text-neutral-300">Cartão de Crédito</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <ParcelasSelect label="Parcelamento Máximo" value={creditoMaxParcelas} onChange={onCreditoMaxParcelas} />
          <label className="flex items-center gap-3 self-end rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-3 text-sm">
            <input type="checkbox" checked={creditoJuros} onChange={(e) => onCreditoJuros(e.target.checked)} className="h-4 w-4 rounded border-neutral-700 bg-neutral-800" />
            Repassar juros ao motorista
          </label>
        </div>
        <p className="text-xs text-neutral-500">Todas as taxas e juros do parcelamento serão adicionados ao valor cobrado do motorista.</p>
      </div>
    )}

    {meios.debito && (
      <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4 text-sm text-neutral-400">
        Pagamento à vista no débito. Sem parcelamento.
      </div>
    )}

    {meios.boleto && (
      <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4 space-y-3">
        <p className="text-sm font-medium text-neutral-300">Boleto Bancário</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <ParcelasSelect label="Permitir Parcelamento" value={boletoMaxParcelas} onChange={onBoletoMaxParcelas} />
          <label className="flex items-center gap-3 self-end rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-3 text-sm">
            <input type="checkbox" checked={boletoRepasse} onChange={(e) => onBoletoRepasse(e.target.checked)} className="h-4 w-4 rounded border-neutral-700 bg-neutral-800" />
            Repassar custos operacionais
          </label>
        </div>
        <p className="text-xs text-neutral-500">Custos de emissão e parcelamento do boleto serão repassados ao motorista.</p>
      </div>
    )}
  </div>
);

type StatusIntegracao = "NAO_TESTADA" | "TESTANDO" | "CONECTADA" | "ERRO" | "INDISPONIVEL";
type StatusWhatsApp = "Desconectado" | "Conectando" | "Conectado";

const maskApiKey = (chave: string): string => {
  const valor = chave.trim();
  if (valor.length <= 8) return "*".repeat(valor.length || 8);
  return `${valor.slice(0, 4)}${"*".repeat(Math.max(valor.length - 7, 4))}${valor.slice(-3)}`;
};

const STATUS_INTEGRACAO_CFG: Record<StatusIntegracao, { label: string; cls: string; icon: React.ReactNode }> = {
  NAO_TESTADA: { label: "Não Testada", cls: "text-neutral-400 bg-neutral-800 border-neutral-700", icon: <AlertCircle size={12} /> },
  TESTANDO: { label: "Testando...", cls: "text-blue-400 bg-blue-900/20 border-blue-800/40", icon: <Loader2 size={12} className="animate-spin" /> },
  CONECTADA: { label: "Conectada", cls: "text-green-400 bg-green-900/20 border-green-800/40", icon: <CheckCircle size={12} /> },
  ERRO: { label: "Erro de Conexão", cls: "text-red-400 bg-red-900/20 border-red-800/40", icon: <XCircle size={12} /> },
  INDISPONIVEL: { label: "Teste automático indisponível", cls: "text-amber-400 bg-amber-900/20 border-amber-800/40", icon: <AlertCircle size={12} /> },
};

const StatusIntegracaoBadge: React.FC<{ status: StatusIntegracao }> = ({ status }) => {
  const cfg = STATUS_INTEGRACAO_CFG[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${cfg.cls}`}>
      {cfg.icon} {cfg.label}
    </span>
  );
};

const STATUS_WHATSAPP_CFG: Record<StatusWhatsApp, { label: string; cls: string; icon: React.ReactNode }> = {
  Desconectado: { label: "Desconectado", cls: "text-neutral-400 bg-neutral-800 border-neutral-700", icon: <AlertCircle size={12} /> },
  Conectando: { label: "Conectando", cls: "text-blue-400 bg-blue-900/20 border-blue-800/40", icon: <Loader2 size={12} className="animate-spin" /> },
  Conectado: { label: "Conectado", cls: "text-green-400 bg-green-900/20 border-green-800/40", icon: <CheckCircle size={12} /> },
};

const StatusWhatsAppBadge: React.FC<{ status: StatusWhatsApp }> = ({ status }) => {
  const cfg = STATUS_WHATSAPP_CFG[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${cfg.cls}`}>
      {cfg.icon} {cfg.label}
    </span>
  );
};

const IntegracaoCardHeader: React.FC<{ titulo: string; subtitulo: string }> = ({ titulo, subtitulo }) => (
  <div>
    <p className="text-sm font-semibold text-white">{titulo}</p>
    <p className="mt-0.5 text-xs text-neutral-500">{subtitulo}</p>
  </div>
);

const IntegracaoFeedback: React.FC<{ status: StatusIntegracao; mensagem?: string }> = ({ status, mensagem }) => {
  if (status === "TESTANDO") return <p className="text-xs text-blue-400">Testando conexão...</p>;
  if (status === "CONECTADA") return <p className="text-xs text-emerald-400">{mensagem ?? "Integração conectada com sucesso."}</p>;
  if (status === "ERRO") return <p className="text-xs text-red-400">{mensagem ?? "Falha ao conectar. Verifique as credenciais informadas."}</p>;
  if (status === "INDISPONIVEL") return <p className="text-xs text-amber-400">Validação automática ainda não implementada para este provedor — a chave será salva sem teste de conectividade.</p>;
  return null;
};

const ChaveSalva: React.FC<{ label: string; valorMascarado: string; onEditar: () => void }> = ({ label, valorMascarado, onEditar }) => (
  <div className="w-full">
    <label className="mb-1.5 block text-sm font-medium text-neutral-400">{label}</label>
    <div className="flex items-center gap-2">
      <div className="flex h-9 w-full items-center rounded-lg border border-neutral-700 bg-neutral-800 px-3 font-mono text-sm text-neutral-300">
        {valorMascarado}
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={onEditar}>Atualizar</Button>
    </div>
  </div>
);

const STEPS = [
  "Tipo de Unidade",
  "Dados Empresariais",
  "Responsável Legal",
  "Endereço",
  "Contrato Comercial",
  "Modelo de Operação",
  "Integrações",
  "Roteamento Financeiro",
  "Módulos & Permissões",
  "White Label",
  "Administrador da Franquia",
  "Revisão e Ativação",
];

type ModuloPermissaoDef = ModuloDef;

// Taxonomia única do sistema (lib/modulosPermissao.ts) — TODOS os módulos do
// painel aparecem aqui. Os `exclusivoMatriz` (Franquias, Usuários
// Administrativos, Site Institucional) aparecem travados: administram a rede,
// nunca são liberados para uma franquia.
const MODULOS_PERMISSOES: ModuloPermissaoDef[] = MODULOS_E_ITENS;
const MODULOS_LIBERAVEIS = MODULOS_PERMISSOES.filter((m) => !m.exclusivoMatriz);

const PERMISSOES_ADMINISTRATIVAS = [
  "Criar Funcionários",
  "Gerenciar Permissões",
  "Gerenciar Categorias",
  "Gerenciar Tarifas",
  "Gerenciar Serviços",
  "Gerenciar Empresas",
  "Gerenciar Integrações Locais",
];

type PresetModelo = "BASICA" | "PROFISSIONAL" | "PREMIUM" | "PERSONALIZADO";

const MODULOS_CORPORATIVOS_APENAS = ["corporativo", "contabilidade", "analytics", "recursos-humanos", "ia-insights", "juridico-contratos"];

const PRESET_IDS: Record<Exclude<PresetModelo, "PERSONALIZADO">, string[]> = {
  // `categorias` é obrigatório em qualquer operação: a homologação da franquia é
  // bloqueada sem "≥1 categoria de corrida ativa" (backend TenantsService
  // .getActivationReadiness). Fica no preset mais enxuto também.
  // Dashboard e Gestão Operacional entram também: antes eram sempre visíveis
  // (fora do wizard); agora são liberáveis, e uma franquia básica precisa deles.
  BASICA: ["dashboard-corporativo", "categorias", "motoristas", "passageiros", "veiculos", "corridas", "financeiro", "gestao-operacional"],
  PROFISSIONAL: MODULOS_LIBERAVEIS.filter((m) => !MODULOS_CORPORATIVOS_APENAS.includes(m.id)).map((m) => m.id),
  PREMIUM: MODULOS_LIBERAVEIS.map((m) => m.id),
};

const PRESET_LABEL: Record<PresetModelo, string> = {
  BASICA: "Franquia Básica",
  PROFISSIONAL: "Franquia Profissional",
  PREMIUM: "Franquia Premium",
  PERSONALIZADO: "Personalizado",
};

const PRESET_DESCRICAO: Record<PresetModelo, string> = {
  BASICA: "Somente o essencial para operar: Dashboard, Categorias, Motoristas, Passageiros, Veículos, Corridas, Financeiro e Gestão Operacional.",
  PROFISSIONAL: "Todos os módulos operacionais da plataforma, sem os módulos corporativos (Corporativo, Contabilidade, Analytics, RH, IA, Jurídico).",
  PREMIUM: "Todos os módulos liberáveis para uma franquia, com todas as subpáginas. Os exclusivos da Matriz continuam travados.",
  PERSONALIZADO: "Configuração manual — marque módulo a módulo conforme a necessidade desta franquia.",
};

function montarModulosPermissoes(idsHabilitados: string[]): FormState["modulosPermissoes"] {
  const resultado: FormState["modulosPermissoes"] = {};
  MODULOS_PERMISSOES.forEach((mod) => {
    const habilitado = !mod.exclusivoMatriz && idsHabilitados.includes(mod.id);
    const itens: Record<string, boolean> = {};
    mod.itens.forEach((item) => { itens[item] = habilitado; });
    resultado[mod.id] = { habilitado, itens };
  });
  return resultado;
}

type FormState = {
  unitType: "Franquia" | "Unidade Própria" | "White Label" | "";
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  inscricaoEstadual: string;
  inscricaoMunicipal: string;
  codigoIndicacao: string;
  responsavelNome: string;
  responsavelCPF: string;
  responsavelRG: string;
  responsavelEmail: string;
  responsavelTelefone: string;
  pais: string;
  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  estado: string;
  valorSetup: string;
  valorMensalidade: string;
  percentualRoyalties: string;
  prazoContratual: string;
  dataInicio: string;
  dataRenovacao: string;
  renovacaoAutomatica: boolean;
  modelosOperacao: ("Assinatura" | "Porcentagem" | "Diária" | "Híbrido")[];
  modeloPrincipal: "Assinatura" | "Porcentagem" | "Diária" | "Híbrido" | "";
  assinaturaValorMensal: string;
  assinaturaMaxParcelas: ParcelasOpcao;
  assinaturaMeios: MeiosPagamento;
  assinaturaCreditoMaxParcelas: ParcelasOpcao;
  assinaturaCreditoJurosMotorista: boolean;
  assinaturaBoletoMaxParcelas: ParcelasOpcao;
  assinaturaBoletoRepasseCustos: boolean;
  diariaValor: string;
  diariaLiberacaoAutomatica: boolean;
  percentualPlataforma: string;
  hibridoValorMensal: string;
  hibridoPercentual: string;
  hibridoMaxParcelas: ParcelasOpcao;
  hibridoMeios: MeiosPagamento;
  hibridoCreditoMaxParcelas: ParcelasOpcao;
  hibridoCreditoJurosMotorista: boolean;
  hibridoBoletoMaxParcelas: ParcelasOpcao;
  hibridoBoletoRepasseCustos: boolean;
  mapsApiKey: string;
  mapsStatus: StatusIntegracao;
  mapsSalvo: boolean;
  gatewayProvedor: "Mercado Pago" | "Asaas" | "Pagar.me" | "Stripe" | "Outro" | "";
  gatewayApiKeyProducao: string;
  gatewayApiKeySandbox: string;
  gatewayAmbiente: "Sandbox" | "Produção";
  gatewayMeiosPagamento: MeiosPagamento;
  gatewayStatus: StatusIntegracao;
  gatewaySalvo: boolean;
  // Arquitetura multi-gateway: a franquia pode cadastrar quantos gateways
  // quiser (não só o campo único gatewayProvedor acima, mantido por
  // compatibilidade da aba Integrações) — materializados como
  // tenant_payment_providers reais só depois que a franquia é criada
  // (tenantId só existe ao final do wizard), daí o id temporário local.
  gatewaysDraft: GatewayDraft[];
  roteamentoDraft: Record<string, string | null>;
  whatsappMetodo: "API Key" | "QR Code";
  whatsappProvedor: "Evolution API" | "Z-API" | "Meta Cloud API" | "Outro" | "";
  whatsappUrlBase: string;
  whatsappApiKey: string;
  whatsappNumero: string;
  whatsappStatusApiKey: StatusIntegracao;
  whatsappSalvo: boolean;
  whatsappQrGerado: boolean;
  whatsappStatusQr: StatusWhatsApp;
  iaProvedor: "OpenAI" | "Anthropic" | "Google Gemini" | "OpenRouter" | "Outro" | "";
  iaApiKey: string;
  iaModelo: string;
  iaLimiteMensal: string;
  iaStatus: StatusIntegracao;
  iaSalvo: boolean;
  modulosPermissoes: Record<string, { habilitado: boolean; itens: Record<string, boolean> }>;
  presetAtivo: PresetModelo;
  permissoesAdministrativas: Record<string, boolean>;
  whiteLabelAppName: string;
  whiteLabelLogo: string;
  whiteLabelIcon: string;
  whiteLabelSplash: string;
  whiteLabelPrimaryColor: string;
  whiteLabelSecondaryColor: string;
  adminNome: string;
  adminEmail: string;
  adminTelefone: string;
  adminSenha: string;
  adminConfirmarSenha: string;
};

const initialState: FormState = {
  unitType: "",
  razaoSocial: "",
  nomeFantasia: "",
  codigoIndicacao: "",
  cnpj: "",
  inscricaoEstadual: "",
  inscricaoMunicipal: "",
  responsavelNome: "",
  responsavelCPF: "",
  responsavelRG: "",
  responsavelEmail: "",
  responsavelTelefone: "",
  pais: DEFAULT_COUNTRY,
  cep: "",
  rua: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  estado: "",
  valorSetup: "",
  valorMensalidade: "",
  percentualRoyalties: "",
  prazoContratual: "",
  dataInicio: "",
  dataRenovacao: "",
  renovacaoAutomatica: true,
  modelosOperacao: [],
  modeloPrincipal: "",
  assinaturaValorMensal: "",
  assinaturaMaxParcelas: "1",
  assinaturaMeios: { pix: false, credito: false, debito: false, boleto: false },
  assinaturaCreditoMaxParcelas: "1",
  assinaturaCreditoJurosMotorista: true,
  assinaturaBoletoMaxParcelas: "1",
  assinaturaBoletoRepasseCustos: true,
  diariaValor: "",
  diariaLiberacaoAutomatica: true,
  percentualPlataforma: "",
  hibridoValorMensal: "",
  hibridoPercentual: "",
  hibridoMaxParcelas: "1",
  hibridoMeios: { pix: false, credito: false, debito: false, boleto: false },
  hibridoCreditoMaxParcelas: "1",
  hibridoCreditoJurosMotorista: true,
  hibridoBoletoMaxParcelas: "1",
  hibridoBoletoRepasseCustos: true,
  mapsApiKey: "",
  mapsStatus: "NAO_TESTADA",
  mapsSalvo: false,
  gatewayProvedor: "",
  gatewayApiKeyProducao: "",
  gatewayApiKeySandbox: "",
  gatewayAmbiente: "Sandbox",
  gatewayMeiosPagamento: { pix: false, credito: false, debito: false, boleto: false },
  gatewayStatus: "NAO_TESTADA",
  gatewaySalvo: false,
  gatewaysDraft: [],
  roteamentoDraft: Object.fromEntries(OPERACOES_FINANCEIRAS.map((op) => [op.key, null])),
  whatsappMetodo: "API Key",
  whatsappProvedor: "",
  whatsappUrlBase: "",
  whatsappApiKey: "",
  whatsappNumero: "",
  whatsappStatusApiKey: "NAO_TESTADA",
  whatsappSalvo: false,
  whatsappQrGerado: false,
  whatsappStatusQr: "Desconectado",
  iaProvedor: "",
  iaApiKey: "",
  iaModelo: "",
  iaLimiteMensal: "",
  iaStatus: "NAO_TESTADA",
  iaSalvo: false,
  modulosPermissoes: montarModulosPermissoes(PRESET_IDS.BASICA),
  presetAtivo: "BASICA",
  permissoesAdministrativas: Object.fromEntries(PERMISSOES_ADMINISTRATIVAS.map((p) => [p, false])),
  whiteLabelAppName: "",
  whiteLabelLogo: "",
  whiteLabelIcon: "",
  whiteLabelSplash: "",
  whiteLabelPrimaryColor: "#0055FF",
  whiteLabelSecondaryColor: "#F59E0B",
  adminNome: "",
  adminEmail: "",
  adminTelefone: "",
  adminSenha: "",
  adminConfirmarSenha: "",
};

const STORAGE_KEY = "techdriver-franquias-cadastro-draft";

// Dados do tenant que o wizard grava — mesmo mapeamento na criação e na edição.
const UNIDADE_PARA_TIPO: Record<FormState["unitType"], TenantType | undefined> = {
  "Franquia": "FRANQUIA",
  "Unidade Própria": "PROPRIA",
  "White Label": "WHITE_LABEL",
  "": undefined,
};

function construirTenantPayloadDe(form: FormState): CreateTenantPayload {
  return {
    name: form.nomeFantasia,
    legalName: form.razaoSocial,
    tenantType: UNIDADE_PARA_TIPO[form.unitType],
    document: form.cnpj,
    stateRegistration: form.inscricaoEstadual || undefined,
    municipalRegistration: form.inscricaoMunicipal || undefined,
    contactEmail: form.responsavelEmail,
    contactPhone: form.responsavelTelefone,
    legalRepName: form.responsavelNome,
    legalRepCpf: form.responsavelCPF,
    legalRepRg: form.responsavelRG,
    legalRepEmail: form.responsavelEmail,
    legalRepPhone: form.responsavelTelefone,
    zipCode: form.cep,
    address: form.rua,
    addressNumber: form.numero,
    addressComplement: form.complemento || undefined,
    neighborhood: form.bairro,
    city: form.cidade,
    state: form.estado,
    // País/estado/cidade da operação — é exatamente o que a tela de
    // Localização do app usa (GET /public/franchise-locations) pra listar
    // onde o passageiro pode pedir corrida. `country` é código ISO (BR, US…).
    country: form.pais || "BR",
    enabledModules: form.modulosPermissoes,
    appName: form.whiteLabelAppName || undefined,
    primaryColor: form.whiteLabelPrimaryColor,
    secondaryColor: form.whiteLabelSecondaryColor,
    logoUrl: form.whiteLabelLogo || undefined,
    iconUrl: form.whiteLabelIcon || undefined,
    splashUrl: form.whiteLabelSplash || undefined,
  };
}

// ─── Modo edição: dados salvos → estado do wizard ───────────────────────────
const TIPO_PARA_UNIDADE: Record<TenantType, FormState["unitType"]> = {
  FRANQUIA: "Franquia",
  PROPRIA: "Unidade Própria",
  WHITE_LABEL: "White Label",
};

const BILLING_PARA_MODELO: Record<WizardBillingPlan["billingType"], FormState["modelosOperacao"][number]> = {
  MONTHLY_SUBSCRIPTION: "Assinatura",
  DAILY_FEE: "Diária",
  COMMISSION: "Porcentagem",
  HYBRID: "Híbrido",
};

const numTexto = (v: unknown): string => (v === null || v === undefined || v === "" ? "" : String(Number(v)));
const parcelas = (v: unknown): ParcelasOpcao => (["1", "2", "3", "4"].includes(String(v)) ? (String(v) as ParcelasOpcao) : "1");
const meios = (v: any): MeiosPagamento => ({ pix: !!v?.pix, credito: !!v?.credito, debito: !!v?.debito, boleto: !!v?.boleto });

function formDoWizard(
  dados: WizardFranquiaDados,
  gateways: Gateway[],
  regras: RegraRoteamento[],
): FormState {
  const t = dados.tenant;
  const r = dados.royalty;
  const s = dados.settings;
  const plano = (tipo: WizardBillingPlan["billingType"]) => dados.billingPlans.find((p) => p.billingType === tipo);
  const ass = plano("MONTHLY_SUBSCRIPTION");
  const dia = plano("DAILY_FEE");
  const com = plano("COMMISSION");
  const hib = plano("HYBRID");
  const principal = dados.billingPlans.find((p) => p.active) ?? dados.billingPlans[0];

  // enabledModules ausente/vazio = franquia sem restrição (ModuleAccessGuard
  // libera tudo) → o wizard mostra tudo marcado, que é o efeito real.
  const em = t.enabledModules && Object.keys(t.enabledModules).length > 0 ? (t.enabledModules as FormState["modulosPermissoes"]) : null;
  const base = montarModulosPermissoes(em ? [] : MODULOS_PERMISSOES.map((m) => m.id));
  const modulosPermissoes: FormState["modulosPermissoes"] = {};
  for (const mod of MODULOS_PERMISSOES) {
    const salvo = mod.exclusivoMatriz ? undefined : em?.[mod.id];
    modulosPermissoes[mod.id] = salvo
      ? { habilitado: !!salvo.habilitado, itens: Object.fromEntries(mod.itens.map((i) => [i, salvo.itens?.[i] ?? !!salvo.habilitado])) }
      : base[mod.id];
  }

  const roteamentoDraft: Record<string, string | null> = {};
  for (const op of OPERACOES_FINANCEIRAS) {
    const regra = regras.find((x) => x.contexto === op.contexto && x.metodoPagamento === op.metodoPagamento);
    roteamentoDraft[op.key] = regra?.gatewayPrioridade1 && gateways.some((g) => g.id === regra.gatewayPrioridade1) ? regra.gatewayPrioridade1 : null;
  }

  return {
    ...initialState,
    unitType: TIPO_PARA_UNIDADE[t.tenantType] ?? "Franquia",
    razaoSocial: t.legalName ?? "",
    nomeFantasia: t.name ?? "",
    cnpj: t.document ?? "",
    inscricaoEstadual: t.stateRegistration ?? "",
    inscricaoMunicipal: t.municipalRegistration ?? "",
    responsavelNome: t.legalRepName ?? "",
    responsavelCPF: t.legalRepCpf ?? "",
    responsavelRG: t.legalRepRg ?? "",
    responsavelEmail: t.legalRepEmail ?? t.contactEmail ?? "",
    responsavelTelefone: t.legalRepPhone ?? t.contactPhone ?? "",
    pais: t.country || DEFAULT_COUNTRY,
    cep: t.zipCode ?? "",
    rua: t.address ?? "",
    numero: t.addressNumber ?? "",
    complemento: t.addressComplement ?? "",
    bairro: t.neighborhood ?? "",
    cidade: t.city ?? "",
    estado: t.state ?? "",
    valorSetup: numTexto(r?.setupFee),
    valorMensalidade: numTexto(r?.monthlyFee),
    percentualRoyalties: numTexto(r?.percentual),
    prazoContratual: r?.contractTerm ?? "",
    dataInicio: r?.startDate ? String(r.startDate).slice(0, 10) : "",
    dataRenovacao: r?.renewalDate ? String(r.renewalDate).slice(0, 10) : "",
    renovacaoAutomatica: r?.autoRenew ?? true,
    modelosOperacao: dados.billingPlans.map((p) => BILLING_PARA_MODELO[p.billingType]).filter(Boolean),
    modeloPrincipal: principal ? BILLING_PARA_MODELO[principal.billingType] : "",
    assinaturaValorMensal: numTexto(ass?.value),
    assinaturaMaxParcelas: parcelas(ass?.paymentConfig?.maxParcelas),
    assinaturaMeios: meios(ass?.paymentConfig?.meios),
    assinaturaCreditoMaxParcelas: parcelas(ass?.paymentConfig?.creditoMaxParcelas),
    assinaturaCreditoJurosMotorista: ass?.paymentConfig?.creditoJurosMotorista ?? true,
    assinaturaBoletoMaxParcelas: parcelas(ass?.paymentConfig?.boletoMaxParcelas),
    assinaturaBoletoRepasseCustos: ass?.paymentConfig?.boletoRepasseCustos ?? true,
    diariaValor: numTexto(dia?.value),
    diariaLiberacaoAutomatica: dia?.paymentConfig?.liberacaoAutomatica ?? true,
    percentualPlataforma: numTexto(com?.value),
    hibridoValorMensal: numTexto(hib?.value),
    hibridoPercentual: numTexto(hib?.secondaryValue),
    hibridoMaxParcelas: parcelas(hib?.paymentConfig?.maxParcelas),
    hibridoMeios: meios(hib?.paymentConfig?.meios),
    hibridoCreditoMaxParcelas: parcelas(hib?.paymentConfig?.creditoMaxParcelas),
    hibridoCreditoJurosMotorista: hib?.paymentConfig?.creditoJurosMotorista ?? true,
    hibridoBoletoMaxParcelas: parcelas(hib?.paymentConfig?.boletoMaxParcelas),
    hibridoBoletoRepasseCustos: hib?.paymentConfig?.boletoRepasseCustos ?? true,
    mapsApiKey: s.GOOGLE_MAPS_API_KEY ?? "",
    mapsSalvo: !!s.GOOGLE_MAPS_API_KEY,
    gatewayProvedor: (s.PAYMENT_GATEWAY_PROVIDER ?? "") as FormState["gatewayProvedor"],
    gatewayAmbiente: (s.PAYMENT_GATEWAY_ENVIRONMENT as FormState["gatewayAmbiente"]) || "Sandbox",
    gatewayApiKeyProducao: s.PAYMENT_GATEWAY_API_KEY_PRODUCTION ?? "",
    gatewayApiKeySandbox: s.PAYMENT_GATEWAY_API_KEY_SANDBOX ?? "",
    gatewaySalvo: !!s.PAYMENT_GATEWAY_PROVIDER,
    gatewaysDraft: gateways.map((g) => ({
      tempId: g.id,
      idReal: g.id,
      nome: g.nome,
      fornecedor: g.fornecedor,
      ambiente: g.ambiente,
      publicKey: "", secretKey: "", accessToken: "", webhookSecret: "",
      descricao: g.descricao ?? "",
      servicos: (g.servicos ?? []) as ServicoGateway[],
      testado: g.status === "ATIVO" ? "CONECTADA" : g.status === "ERRO" ? "ERRO" : "NAO_TESTADA",
    })),
    roteamentoDraft,
    whatsappMetodo: (s.WHATSAPP_METHOD as FormState["whatsappMetodo"]) || "API Key",
    whatsappProvedor: (s.WHATSAPP_PROVIDER ?? "") as FormState["whatsappProvedor"],
    whatsappUrlBase: s.WHATSAPP_BASE_URL ?? "",
    whatsappApiKey: s.WHATSAPP_API_KEY ?? "",
    whatsappNumero: s.WHATSAPP_NUMBER ?? "",
    whatsappSalvo: !!s.WHATSAPP_PROVIDER,
    iaProvedor: (s.AI_PROVIDER ?? "") as FormState["iaProvedor"],
    iaApiKey: s.AI_API_KEY ?? "",
    iaModelo: s.AI_MODEL ?? "",
    iaLimiteMensal: s.AI_MONTHLY_TOKEN_LIMIT ?? "",
    iaSalvo: !!s.AI_PROVIDER,
    modulosPermissoes,
    presetAtivo: em ? "PERSONALIZADO" : "PREMIUM",
    whiteLabelAppName: t.appName ?? "",
    whiteLabelLogo: t.logoUrl ?? "",
    whiteLabelIcon: t.iconUrl ?? "",
    whiteLabelSplash: t.splashUrl ?? "",
    whiteLabelPrimaryColor: t.primaryColor ?? initialState.whiteLabelPrimaryColor,
    whiteLabelSecondaryColor: t.secondaryColor ?? initialState.whiteLabelSecondaryColor,
  };
}

// Mesma regra do backend (CreateUserDto): mín. 8, maiúscula, minúscula, número e símbolo.
const senhaValida = (senha: string): boolean =>
  senha.length >= 8 && /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/.test(senha);

const stepFields: Record<number, (state: FormState) => boolean> = {
  0: (state) => !!state.unitType,
  1: (state) => !!state.razaoSocial && !!state.nomeFantasia && state.cnpj.length >= 18,
  2: (state) => !!state.responsavelNome && state.responsavelCPF.length >= 14 && !!state.responsavelEmail,
  3: (state) => !!state.pais && !!state.rua && !!state.numero && !!state.bairro && !!state.cidade && !!state.estado
    && (state.pais !== "BR" || !!state.cep), // CEP só é obrigatório no Brasil (busca ViaCEP); fora do BR é opcional
  4: (state) => !!state.valorSetup && !!state.valorMensalidade && !!state.percentualRoyalties && !!state.prazoContratual && !!state.dataInicio && !!state.dataRenovacao,
  5: (state) => state.modelosOperacao.length > 0 && !!state.modeloPrincipal && state.modelosOperacao.every((modelo) =>
    (modelo === "Assinatura" && !!state.assinaturaValorMensal) ||
    (modelo === "Diária" && !!state.diariaValor) ||
    (modelo === "Porcentagem" && !!state.percentualPlataforma) ||
    (modelo === "Híbrido" && !!state.hibridoValorMensal && !!state.hibridoPercentual)
  ),
  6: () => true,
  7: () => true,
  8: (state) => true,
  9: (state) => state.unitType !== "Franquia" ? true : true,
  10: (state) =>
    !!state.adminNome && !!state.adminEmail && !!state.adminTelefone &&
    senhaValida(state.adminSenha) && state.adminSenha === state.adminConfirmarSenha,
  11: () => true,
};

const CadastroFranquia: React.FC = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(initialState);
  const [activeStep, setActiveStep] = useState(0);
  const [saved, setSaved] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  // Rascunho salvo é lido uma vez, na criação do estado — não precisa de effect.
  const [draftFound, setDraftFound] = useState(() => !!localStorage.getItem(STORAGE_KEY));
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ tenantId: string; tenantName: string; adminEmail: string; painelUrl: string; welcomeEmailSent: boolean } | null>(null);
  const [linkCopiado, setLinkCopiado] = useState(false);

  // ─── Modo edição (/franquias/:id/editar) — o mesmo wizard, preenchido ───
  const { id: editId } = useParams<{ id: string }>();
  const modoEdicao = !!editId;
  const [carregandoEdicao, setCarregandoEdicao] = useState(modoEdicao);
  const [erroCarregamento, setErroCarregamento] = useState<string | null>(null);
  const [original, setOriginal] = useState<{
    nome: string;
    tenantPayload: Record<string, unknown>;
    settingsKeys: string[];
    gatewayIds: string[];
    regras: RegraRoteamento[];
    instanciaWhatsapp: string | null;
    administradores: WizardFranquiaDados["administradores"];
  } | null>(null);

  useEffect(() => {
    if (!editId) return;
    let cancelado = false;
    setCarregandoEdicao(true);
    setErroCarregamento(null);
    Promise.all([
      carregarWizardFranquia(editId),
      gatewaysService.list(editId).catch(() => [] as Gateway[]),
      roteamentoFinanceiroService.list(editId).catch(() => [] as RegraRoteamento[]),
    ])
      .then(([dados, gateways, regras]) => {
        if (cancelado) return;
        const proprios = gateways.filter((g) => g.tenantId === editId);
        const regrasProprias = regras.filter((r) => r.tenantId === editId);
        const estado = formDoWizard(dados, proprios, regrasProprias);
        setForm(estado);
        setOriginal({
          nome: dados.tenant.name,
          tenantPayload: { ...construirTenantPayloadDe(estado) },
          settingsKeys: Object.keys(dados.settings),
          gatewayIds: proprios.map((g) => g.id),
          regras: regrasProprias,
          instanciaWhatsapp: dados.settings.WHATSAPP_INSTANCE_NAME ?? null,
          administradores: dados.administradores,
        });
      })
      .catch((err: any) => {
        if (!cancelado) setErroCarregamento(err?.response?.status === 404 ? "Franquia não encontrada." : (err?.response?.data?.message ?? "Não foi possível carregar os dados da franquia."));
      })
      .finally(() => { if (!cancelado) setCarregandoEdicao(false); });
    return () => { cancelado = true; };
  }, [editId]);

  const handleChange = (field: keyof FormState, value: string | boolean) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  // A franquia pode oferecer várias formas de cobrança simultaneamente na sua cidade (ex.: Assinatura
  // + Diária, pro motorista escolher). O cálculo automático de comissão por corrida continua olhando
  // um único plano "ativo" do tenant (RN-MON-002), por isso sempre existe um "Plano Principal" entre
  // os selecionados — os demais ficam disponíveis para atribuição manual por motorista depois, em
  // Financeiro > Assinaturas.
  const toggleModeloOperacao = (modelo: FormState["modelosOperacao"][number]) => {
    setForm((current) => {
      const jaSelecionado = current.modelosOperacao.includes(modelo);
      const modelosOperacao = jaSelecionado
        ? current.modelosOperacao.filter((m) => m !== modelo)
        : [...current.modelosOperacao, modelo];
      const modeloPrincipal = current.modeloPrincipal && modelosOperacao.includes(current.modeloPrincipal)
        ? current.modeloPrincipal
        : (modelosOperacao[0] ?? "");
      return { ...current, modelosOperacao, modeloPrincipal };
    });
  };

  const [modulosExpandidos, setModulosExpandidos] = useState<Set<string>>(new Set());

  const toggleExpandidoModulo = (moduloId: string) => {
    setModulosExpandidos((current) => {
      const novo = new Set(current);
      if (novo.has(moduloId)) novo.delete(moduloId); else novo.add(moduloId);
      return novo;
    });
  };

  const contarSelecionadosModulo = (moduloId: string): { selecionados: number; total: number } => {
    const mod = form.modulosPermissoes[moduloId];
    const itens = Object.values(mod?.itens ?? {});
    return { selecionados: itens.filter(Boolean).length, total: itens.length };
  };

  const exclusivoMatriz = (moduloId: string) => !!MODULOS_PERMISSOES.find((m) => m.id === moduloId)?.exclusivoMatriz;

  const toggleModulo = (moduloId: string, habilitado: boolean) => {
    if (exclusivoMatriz(moduloId)) return;
    setForm((current) => {
      const def = MODULOS_PERMISSOES.find((m) => m.id === moduloId);
      const itens: Record<string, boolean> = {};
      def?.itens.forEach((item) => { itens[item] = habilitado; });
      return {
        ...current,
        presetAtivo: "PERSONALIZADO",
        modulosPermissoes: { ...current.modulosPermissoes, [moduloId]: { habilitado, itens } },
      };
    });
  };

  const toggleItemModulo = (moduloId: string, item: string, value: boolean) => {
    if (exclusivoMatriz(moduloId)) return;
    setForm((current) => {
      const atual = current.modulosPermissoes[moduloId];
      const novosItens = { ...atual.itens, [item]: value };
      const habilitado = Object.values(novosItens).some(Boolean);
      return {
        ...current,
        presetAtivo: "PERSONALIZADO",
        modulosPermissoes: { ...current.modulosPermissoes, [moduloId]: { habilitado, itens: novosItens } },
      };
    });
  };

  const togglePermissaoAdmin = (permissao: string, value: boolean) => {
    setForm((current) => ({
      ...current,
      permissoesAdministrativas: { ...current.permissoesAdministrativas, [permissao]: value },
    }));
  };

  const aplicarModelo = (modelo: PresetModelo) => {
    if (modelo === "PERSONALIZADO") {
      setForm((current) => ({ ...current, presetAtivo: "PERSONALIZADO" }));
      return;
    }
    setForm((current) => ({
      ...current,
      presetAtivo: modelo,
      modulosPermissoes: montarModulosPermissoes(PRESET_IDS[modelo]),
    }));
  };

  const totalModulosHabilitados = useMemo(
    () => MODULOS_LIBERAVEIS.filter((m) => form.modulosPermissoes[m.id]?.habilitado).length,
    [form.modulosPermissoes]
  );

  const totalSubpaginas = useMemo(() => {
    let habilitadas = 0;
    let total = 0;
    MODULOS_LIBERAVEIS.forEach((m) => {
      m.itens.forEach((item) => {
        total += 1;
        if (form.modulosPermissoes[m.id]?.itens?.[item]) habilitadas += 1;
      });
    });
    return { habilitadas, total };
  }, [form.modulosPermissoes]);

  const marcarTodosModulos = (habilitado: boolean) => {
    setForm((current) => {
      const modulosPermissoes: FormState["modulosPermissoes"] = {};
      MODULOS_PERMISSOES.forEach((m) => {
        const liberar = habilitado && !m.exclusivoMatriz;
        const itens: Record<string, boolean> = {};
        m.itens.forEach((item) => { itens[item] = liberar; });
        modulosPermissoes[m.id] = { habilitado: liberar, itens };
      });
      return { ...current, presetAtivo: "PERSONALIZADO", modulosPermissoes };
    });
  };

  const updateMeioPagamento = (
    campo: "assinaturaMeios" | "hibridoMeios" | "gatewayMeiosPagamento",
    meio: keyof MeiosPagamento,
    value: boolean
  ) => {
    setForm((current) => ({
      ...current,
      [campo]: { ...current[campo], [meio]: value },
    }));
  };

  const [mapsMensagem, setMapsMensagem] = useState<string | undefined>(undefined);
  const [gatewayMensagem, setGatewayMensagem] = useState<string | undefined>(undefined);
  const [iaMensagem, setIaMensagem] = useState<string | undefined>(undefined);
  const [whatsappMensagem, setWhatsappMensagem] = useState<string | undefined>(undefined);
  const [whatsappQrImagem, setWhatsappQrImagem] = useState<string | null>(null);
  const [whatsappQrMensagem, setWhatsappQrMensagem] = useState<string | null>(null);
  const [gerandoQr, setGerandoQr] = useState(false);

  // Em edição, a instância já pareada é mantida — renomear a franquia não
  // pode trocar o nome da instância e desconectar o WhatsApp dela.
  const whatsappInstanceName = useMemo(
    () => original?.instanciaWhatsapp || (form.nomeFantasia || form.razaoSocial || "techdriver")
      .toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "techdriver",
    [form.nomeFantasia, form.razaoSocial, original?.instanciaWhatsapp]
  );

  const handleWhatsAppNumero = (value: string) => {
    const formatted = value
      .replace(/\D/g, "")
      .slice(0, 11)
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4,5})(\d{4})$/, "$1-$2");
    handleChange("whatsappNumero", formatted);
  };

  const testarGoogleMaps = async () => {
    handleChange("mapsStatus", "TESTANDO");
    try {
      const resultado = await testGoogleMapsKey(form.mapsApiKey.trim());
      setMapsMensagem(resultado.message);
      handleChange("mapsStatus", resultado.valid ? "CONECTADA" : "ERRO");
    } catch {
      setMapsMensagem("Não foi possível validar a chave agora. Ela ainda será salva.");
      handleChange("mapsStatus", "ERRO");
    }
  };
  const salvarGoogleMaps = () => handleChange("mapsSalvo", true);
  const editarGoogleMaps = () => {
    handleChange("mapsSalvo", false);
    handleChange("mapsApiKey", "");
    handleChange("mapsStatus", "NAO_TESTADA");
  };

  const gatewayChaveAtual = form.gatewayAmbiente === "Produção" ? form.gatewayApiKeyProducao : form.gatewayApiKeySandbox;
  const testarGateway = async () => {
    handleChange("gatewayStatus", "TESTANDO");
    try {
      const resultado = await testGatewayKey(form.gatewayProvedor, gatewayChaveAtual.trim(), form.gatewayAmbiente);
      setGatewayMensagem(resultado.message);
      handleChange("gatewayStatus", resultado.valid ? "CONECTADA" : (form.gatewayProvedor === "Outro" ? "INDISPONIVEL" : "ERRO"));
    } catch {
      setGatewayMensagem("Não foi possível validar agora. A chave ainda será salva.");
      handleChange("gatewayStatus", "ERRO");
    }
  };
  const salvarGateway = () => handleChange("gatewaySalvo", true);
  const editarGateway = () => {
    handleChange("gatewaySalvo", false);
    handleChange("gatewayApiKeyProducao", "");
    handleChange("gatewayApiKeySandbox", "");
    handleChange("gatewayStatus", "NAO_TESTADA");
  };

  // Roteamento Financeiro — grade de gateways da franquia (multi-gateway real,
  // materializado em backend/src/payment-providers só depois que o tenant
  // existe, ver handleSubmit). Reaproveita o mesmo catálogo real de provedores
  // e testGatewayKey já usados na aba Integrações.
  const [catalogoGateways, setCatalogoGateways] = useState<CatalogoProvedor[]>([]);
  useEffect(() => { catalogoProvedores().then(setCatalogoGateways).catch(() => setCatalogoGateways([])); }, []);

  const [novoGatewayDraft, setNovoGatewayDraft] = useState<Omit<GatewayDraft, "tempId" | "testado">>({
    nome: "", fornecedor: "", ambiente: "Sandbox", publicKey: "", secretKey: "", accessToken: "", webhookSecret: "", descricao: "", servicos: [],
  });
  const [gatewayDraftAberto, setGatewayDraftAberto] = useState(false);

  const adicionarGatewayDraft = () => {
    if (!novoGatewayDraft.nome.trim() || !novoGatewayDraft.fornecedor) return;
    const draft: GatewayDraft = { ...novoGatewayDraft, tempId: `draft-${Date.now().toString(36)}`, testado: "NAO_TESTADA" };
    setForm((prev) => ({ ...prev, gatewaysDraft: [...prev.gatewaysDraft, draft] }));
    setNovoGatewayDraft({ nome: "", fornecedor: "", ambiente: "Sandbox", publicKey: "", secretKey: "", accessToken: "", webhookSecret: "", descricao: "", servicos: [] });
    setGatewayDraftAberto(false);
  };

  const removerGatewayDraft = (tempId: string) => {
    setForm((prev) => ({
      ...prev,
      gatewaysDraft: prev.gatewaysDraft.filter((g) => g.tempId !== tempId),
      roteamentoDraft: Object.fromEntries(Object.entries(prev.roteamentoDraft).map(([k, v]) => [k, v === tempId ? null : v])),
    }));
  };

  const testarGatewayDraft = async (tempId: string) => {
    const draft = form.gatewaysDraft.find((g) => g.tempId === tempId);
    if (!draft) return;
    setForm((prev) => ({ ...prev, gatewaysDraft: prev.gatewaysDraft.map((g) => (g.tempId === tempId ? { ...g, testado: "TESTANDO" } : g)) }));
    const chave = draft.secretKey || draft.accessToken || "";
    try {
      // Gateway já salvo: testa com as credenciais guardadas no servidor.
      const resultado = draft.idReal
        ? (await gatewaysService.testar(draft.idReal)).teste
        : await testGatewayKey(draft.fornecedor, chave.trim(), draft.ambiente);
      setForm((prev) => ({ ...prev, gatewaysDraft: prev.gatewaysDraft.map((g) => (g.tempId === tempId ? { ...g, testado: resultado.valid ? "CONECTADA" : "ERRO" } : g)) }));
    } catch {
      setForm((prev) => ({ ...prev, gatewaysDraft: prev.gatewaysDraft.map((g) => (g.tempId === tempId ? { ...g, testado: "ERRO" } : g)) }));
    }
  };

  const updateRoteamentoDraft = (key: string, value: string | null) => {
    setForm((prev) => ({ ...prev, roteamentoDraft: { ...prev.roteamentoDraft, [key]: value } }));
  };

  const testarWhatsAppApiKey = async () => {
    handleChange("whatsappStatusApiKey", "TESTANDO");
    try {
      const resultado = await testWhatsAppKey(form.whatsappProvedor, form.whatsappUrlBase.trim(), form.whatsappApiKey.trim());
      setWhatsappMensagem(resultado.message);
      handleChange("whatsappStatusApiKey", resultado.valid ? "CONECTADA" : "ERRO");
    } catch {
      setWhatsappMensagem("Não foi possível validar agora. A chave ainda será salva.");
      handleChange("whatsappStatusApiKey", "ERRO");
    }
  };
  const salvarWhatsApp = () => handleChange("whatsappSalvo", true);
  const editarWhatsApp = () => {
    handleChange("whatsappSalvo", false);
    handleChange("whatsappApiKey", "");
    handleChange("whatsappStatusApiKey", "NAO_TESTADA");
  };

  const gerarQrCode = async () => {
    setGerandoQr(true);
    setWhatsappQrImagem(null);
    setWhatsappQrMensagem(null);
    handleChange("whatsappStatusQr", "Conectando");
    try {
      const resultado = await gerarWhatsAppQr(form.whatsappProvedor, form.whatsappUrlBase.trim(), form.whatsappApiKey.trim(), whatsappInstanceName);
      setWhatsappQrMensagem(resultado.message);
      if (resultado.available && resultado.qrCodeBase64) {
        handleChange("whatsappQrGerado", true);
        setWhatsappQrImagem(resultado.qrCodeBase64);
      } else {
        handleChange("whatsappStatusQr", "Desconectado");
      }
    } catch {
      setWhatsappQrMensagem("Não foi possível gerar o QR Code agora.");
      handleChange("whatsappStatusQr", "Desconectado");
    } finally {
      setGerandoQr(false);
    }
  };

  // Enquanto há um QR pendente de leitura, consulta o status real da sessão a cada 4s.
  useEffect(() => {
    if (form.whatsappStatusQr !== "Conectando" || !whatsappQrImagem) return;
    const interval = setInterval(() => {
      void statusWhatsAppQr(form.whatsappProvedor, form.whatsappUrlBase.trim(), form.whatsappApiKey.trim(), whatsappInstanceName)
        .then((status) => {
          if (status.connected) {
            handleChange("whatsappStatusQr", "Conectado");
            setWhatsappQrImagem(null);
          }
        })
        .catch(() => undefined);
    }, 4000);
    return () => clearInterval(interval);
  }, [form.whatsappStatusQr, whatsappQrImagem, form.whatsappProvedor, form.whatsappUrlBase, form.whatsappApiKey, whatsappInstanceName]);

  const testarIA = async () => {
    handleChange("iaStatus", "TESTANDO");
    try {
      const resultado = await testAIKey(form.iaProvedor, form.iaApiKey.trim());
      setIaMensagem(resultado.message);
      handleChange("iaStatus", resultado.valid ? "CONECTADA" : (form.iaProvedor === "Outro" ? "INDISPONIVEL" : "ERRO"));
    } catch {
      setIaMensagem("Não foi possível validar agora. A chave ainda será salva.");
      handleChange("iaStatus", "ERRO");
    }
  };
  const salvarIA = () => handleChange("iaSalvo", true);
  const editarIA = () => {
    handleChange("iaSalvo", false);
    handleChange("iaApiKey", "");
    handleChange("iaStatus", "NAO_TESTADA");
  };

  const canAdvance = useMemo(() => stepFields[activeStep]?.(form), [activeStep, form]);
  const progress = useMemo(() => ((activeStep + 1) / STEPS.length) * 100, [activeStep]);

  const saveDraft = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  const restoreDraft = () => {
    const draft = localStorage.getItem(STORAGE_KEY);
    if (draft) {
      setForm(JSON.parse(draft));
      setDraftFound(true);
    }
  };

  const clearDraft = () => {
    localStorage.removeItem(STORAGE_KEY);
    setDraftFound(false);
  };

  const construirPlanosCobranca = (): { billingType: BillingType; value: number; secondaryValue?: number; name: string; paymentConfig: Record<string, unknown>; active: boolean }[] => {
    const nomeBase = form.nomeFantasia || form.razaoSocial || "Franquia";
    const construirPorModelo = (modelo: FormState["modelosOperacao"][number]): { billingType: BillingType; value: number; secondaryValue?: number; name: string; paymentConfig: Record<string, unknown> } | null => {
      switch (modelo) {
        case "Assinatura":
          return {
            billingType: "MONTHLY_SUBSCRIPTION",
            value: parseValor(form.assinaturaValorMensal),
            name: `${nomeBase} — Assinatura`,
            paymentConfig: {
              maxParcelas: form.assinaturaMaxParcelas, meios: form.assinaturaMeios,
              creditoMaxParcelas: form.assinaturaCreditoMaxParcelas, creditoJurosMotorista: form.assinaturaCreditoJurosMotorista,
              boletoMaxParcelas: form.assinaturaBoletoMaxParcelas, boletoRepasseCustos: form.assinaturaBoletoRepasseCustos,
            },
          };
        case "Diária":
          return {
            billingType: "DAILY_FEE",
            value: parseValor(form.diariaValor),
            name: `${nomeBase} — Diária`,
            paymentConfig: { liberacaoAutomatica: form.diariaLiberacaoAutomatica },
          };
        case "Porcentagem":
          return {
            billingType: "COMMISSION",
            value: parseValor(form.percentualPlataforma),
            name: `${nomeBase} — Comissão`,
            paymentConfig: {},
          };
        case "Híbrido":
          return {
            billingType: "HYBRID",
            value: parseValor(form.hibridoValorMensal),
            secondaryValue: parseValor(form.hibridoPercentual),
            name: `${nomeBase} — Híbrido`,
            paymentConfig: {
              maxParcelas: form.hibridoMaxParcelas, meios: form.hibridoMeios,
              creditoMaxParcelas: form.hibridoCreditoMaxParcelas, creditoJurosMotorista: form.hibridoCreditoJurosMotorista,
              boletoMaxParcelas: form.hibridoBoletoMaxParcelas, boletoRepasseCustos: form.hibridoBoletoRepasseCustos,
            },
          };
        default:
          return null;
      }
    };

    return form.modelosOperacao
      .map((modelo) => {
        const base = construirPorModelo(modelo);
        return base ? { ...base, active: modelo === form.modeloPrincipal } : null;
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);
  };

  const construirSettings = (): Record<string, string> => {
    const settings: Record<string, string> = {};
    if (form.mapsApiKey.trim()) settings.GOOGLE_MAPS_API_KEY = form.mapsApiKey.trim();
    if (form.gatewayProvedor) {
      settings.PAYMENT_GATEWAY_PROVIDER = form.gatewayProvedor;
      settings.PAYMENT_GATEWAY_ENVIRONMENT = form.gatewayAmbiente;
      if (form.gatewayApiKeyProducao.trim()) settings.PAYMENT_GATEWAY_API_KEY_PRODUCTION = form.gatewayApiKeyProducao.trim();
      if (form.gatewayApiKeySandbox.trim()) settings.PAYMENT_GATEWAY_API_KEY_SANDBOX = form.gatewayApiKeySandbox.trim();
    }
    if (form.whatsappProvedor) {
      settings.WHATSAPP_METHOD = form.whatsappMetodo;
      settings.WHATSAPP_PROVIDER = form.whatsappProvedor;
      if (form.whatsappApiKey.trim()) settings.WHATSAPP_API_KEY = form.whatsappApiKey.trim();
      if (form.whatsappNumero.trim()) settings.WHATSAPP_NUMBER = form.whatsappNumero.trim();
      if (form.whatsappUrlBase.trim()) settings.WHATSAPP_BASE_URL = form.whatsappUrlBase.trim();
      if (form.whatsappMetodo === "QR Code") settings.WHATSAPP_INSTANCE_NAME = whatsappInstanceName;
    }
    if (form.iaProvedor) {
      settings.AI_PROVIDER = form.iaProvedor;
      if (form.iaApiKey.trim()) settings.AI_API_KEY = form.iaApiKey.trim();
      if (form.iaModelo.trim()) settings.AI_MODEL = form.iaModelo.trim();
      if (form.iaLimiteMensal.trim()) settings.AI_MONTHLY_TOKEN_LIMIT = form.iaLimiteMensal.trim();
    }
    return settings;
  };

  // P6 (hardening): antes, este método fazia ~6 chamadas HTTP sequenciais
  // independentes (createFranchise → configurarRoyalty → billingPlansService.create
  // × N → putTenantSettings → gateways → createFranchiseAdmin) — uma falha no
  // meio deixava tenant/royalty/planos órfãos no banco, sem administrador, e
  // reenviar o formulário duplicava o tenant. Agora tudo (exceto as regras de
  // roteamento financeiro, que dependem do ID real do gateway já criado) vai
  // num único POST transacional — falha em qualquer parte reverte tudo no
  // banco (ver backend/src/master/master.service.ts).
  const ativarFranquia = async () => {
    setEnviando(true);
    setErroEnvio(null);
    try {
      const tenantPayload: CreateTenantPayload = {
        ...construirTenantPayloadDe(form),
        codigoIndicacao: form.codigoIndicacao || undefined,
      };

      const gatewaysPayload = form.gatewaysDraft.map(({ tempId, testado, ...resto }) => resto);

      const onboardResult = await onboardFranchise({
        tenant: tenantPayload,
        royalty: {
          royaltyType: "PERCENTUAL",
          percentual: Number(form.percentualRoyalties) || 0,
          setupFee: parseValor(form.valorSetup),
          monthlyFee: parseValor(form.valorMensalidade),
          contractTerm: form.prazoContratual,
          startDate: form.dataInicio || undefined,
          renewalDate: form.dataRenovacao || undefined,
          autoRenew: form.renovacaoAutomatica,
        },
        billingPlans: construirPlanosCobranca(),
        gateways: gatewaysPayload,
        settings: construirSettings(),
        admin: { name: form.adminNome, email: form.adminEmail, phone: form.adminTelefone, password: form.adminSenha },
      });

      const tenant = onboardResult.tenant;

      // Regras de roteamento financeiro dependem do ID real de cada gateway
      // recém-criado — único passo que ainda acontece depois do onboarding
      // atômico (a criação do próprio gateway já está garantida na transação
      // acima; isto só mapeia "qual gateway atende qual operação").
      if (form.gatewaysDraft.length > 0 && onboardResult.gateways.length === form.gatewaysDraft.length) {
        const idReal = new Map<string, string>();
        form.gatewaysDraft.forEach((draft, i) => idReal.set(draft.tempId, onboardResult.gateways[i].id));
        for (const op of OPERACOES_FINANCEIRAS) {
          const tempId = form.roteamentoDraft[op.key];
          const gatewayId = tempId ? idReal.get(tempId) : null;
          if (!gatewayId) continue;
          await roteamentoFinanceiroService.upsert({ contexto: op.contexto, metodoPagamento: op.metodoPagamento, gatewayPrioridade1: gatewayId }, tenant.id);
        }
      }

      setResultado({
        tenantId: tenant.id,
        tenantName: tenant.name,
        adminEmail: onboardResult.adminEmail ?? form.adminEmail,
        painelUrl: onboardResult.painelUrl,
        welcomeEmailSent: onboardResult.welcomeEmailSent,
      });
      clearDraft();
      setSubmitted(true);
    } catch (err: any) {
      setErroEnvio(err?.response?.data?.message || err?.message || "Não foi possível concluir o cadastro da franquia. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  };

  // Na edição o administrador não é recriado (usuários ficam na aba Usuários
  // dos Detalhes; troca de dono em "Transferir franquia") — etapa sempre ok.
  const etapaValida = (etapa: number): boolean => (modoEdicao && etapa === 10 ? true : !!stepFields[etapa]?.(form));

  const salvarEdicao = async () => {
    if (!editId || !original) return;
    const invalida = STEPS.findIndex((_, i) => !etapaValida(i));
    if (invalida >= 0) {
      setActiveStep(invalida);
      setErroEnvio(`Complete a etapa "${STEPS[invalida]}" antes de salvar.`);
      return;
    }
    setEnviando(true);
    setErroEnvio(null);
    try {
      // Só os campos do tenant que mudaram (a trilha de auditoria fica fiel).
      const atual: Record<string, unknown> = { ...construirTenantPayloadDe(form) };
      const tenant: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(atual)) {
        if (JSON.stringify(v ?? null) !== JSON.stringify(original.tenantPayload[k] ?? null)) tenant[k] = v === undefined ? null : v;
      }

      const settings = construirSettings();
      const settingsRemover = original.settingsKeys.filter((k) => !(k in settings));
      const gatewaysNovos = form.gatewaysDraft.filter((g) => !g.idReal);
      const gatewaysRemovidos = original.gatewayIds.filter((id) => !form.gatewaysDraft.some((g) => g.idReal === id));

      const r = await salvarWizardFranquia(editId, {
        tenant: Object.keys(tenant).length > 0 ? (tenant as any) : undefined,
        royalty: {
          royaltyType: "PERCENTUAL",
          percentual: Number(form.percentualRoyalties) || 0,
          setupFee: parseValor(form.valorSetup),
          monthlyFee: parseValor(form.valorMensalidade),
          contractTerm: form.prazoContratual,
          startDate: form.dataInicio || undefined,
          renewalDate: form.dataRenovacao || undefined,
          autoRenew: form.renovacaoAutomatica,
        },
        billingPlans: construirPlanosCobranca(),
        gatewaysNovos: gatewaysNovos.map(({ tempId, testado, idReal, ...resto }) => resto),
        settings,
        settingsRemover,
      });

      // Gateways removidos e roteamento — dependem de ids reais, mesmo
      // esquema do cadastro (feitos logo depois do salvamento transacional).
      const idReal = new Map<string, string>();
      form.gatewaysDraft.forEach((g) => { if (g.idReal) idReal.set(g.tempId, g.idReal); });
      gatewaysNovos.forEach((g, i) => { if (r.gatewaysCriados[i]) idReal.set(g.tempId, r.gatewaysCriados[i].id); });

      const pendencias: string[] = [];
      for (const op of OPERACOES_FINANCEIRAS) {
        const alvo = form.roteamentoDraft[op.key] ? idReal.get(form.roteamentoDraft[op.key] as string) ?? null : null;
        const regra = original.regras.find((x) => x.contexto === op.contexto && x.metodoPagamento === op.metodoPagamento);
        try {
          if (alvo && regra?.gatewayPrioridade1 !== alvo) {
            await roteamentoFinanceiroService.upsert({ contexto: op.contexto, metodoPagamento: op.metodoPagamento, gatewayPrioridade1: alvo }, editId);
          } else if (!alvo && regra?.gatewayPrioridade1 && original.gatewayIds.includes(regra.gatewayPrioridade1)) {
            // limpou no wizard uma regra que apontava pra gateway desta franquia
            await roteamentoFinanceiroService.remove(regra.id);
          }
        } catch {
          pendencias.push(`roteamento "${op.label}"`);
        }
      }
      for (const id of gatewaysRemovidos) {
        try { await gatewaysService.remove(id); } catch (err: any) {
          pendencias.push(`remover gateway ${id}: ${err?.response?.data?.message ?? "falhou"}`);
        }
      }

      if (pendencias.length > 0) {
        setErroEnvio(`Dados da franquia salvos, mas falhou: ${pendencias.join("; ")}. Ajuste em Pagamentos › Roteamento.`);
      } else {
        navigate(`/franquias/${editId}?salvo=1`);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setErroEnvio(Array.isArray(msg) ? msg.join(" · ") : msg || err?.message || "Não foi possível salvar as alterações da franquia.");
    } finally {
      setEnviando(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!etapaValida(activeStep)) {
      return;
    }
    if (activeStep < STEPS.length - 1) {
      setActiveStep((current) => current + 1);
      return;
    }
    if (modoEdicao) void salvarEdicao();
    else void ativarFranquia();
  };

  const formatDocument = (value: string, mask: string) => {
    const digits = value.replace(/\D/g, "");
    let result = "";
    let index = 0;
    for (const char of mask) {
      if (index >= digits.length) break;
      if (char === "#") {
        result += digits[index];
        index += 1;
      } else {
        result += char;
      }
    }
    return result;
  };

  const handleCNPJ = (value: string) => {
    handleChange("cnpj", formatDocument(value, "##.###.###/####-##"));
  };

  const handleCPF = (value: string) => {
    handleChange("responsavelCPF", formatDocument(value, "###.###.###-##"));
  };

  const handleCEP = async (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 8);
    const formatted = digits.replace(/^(\d{5})(\d)/, "$1-$2");
    handleChange("cep", formatted);
    setCepError("");

    // ViaCEP é Brasil-only; fora do BR o campo é só "Código Postal" livre.
    if (form.pais !== "BR" || digits.length !== 8) return;

    setCepLoading(true);
    try {
      const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await response.json();
      if (data.erro) {
        setCepError("CEP não encontrado.");
      } else {
        setForm((current) => ({
          ...current,
          rua: data.logradouro || current.rua,
          bairro: data.bairro || current.bairro,
          cidade: data.localidade || current.cidade,
          estado: data.uf || current.estado,
        }));
      }
    } catch {
      setCepError("Não foi possível buscar o CEP. Preencha o endereço manualmente.");
    } finally {
      setCepLoading(false);
    }
  };

  const handleTelefone = (field: "responsavelTelefone" | "adminTelefone", value: string) => {
    const formatted = value
      .replace(/\D/g, "")
      .slice(0, 11)
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4,5})(\d{4})$/, "$1-$2");
    handleChange(field, formatted);
  };

  if (modoEdicao && (carregandoEdicao || erroCarregamento || !original)) {
    return (
      <div className="px-6 pb-6 pt-2 text-white">
        {carregandoEdicao ? (
          <div className="flex items-center justify-center gap-2 py-24 text-neutral-400">
            <Loader2 size={18} className="animate-spin" /> Carregando dados da franquia...
          </div>
        ) : (
          <div className="space-y-4">
            <Button variant="secondary" size="sm" onClick={() => navigate("/franquias")}><ArrowLeft size={16} /> Voltar</Button>
            <div className="rounded-2xl border border-red-700 bg-red-950/30 p-6 text-red-200">{erroCarregamento ?? "Não foi possível carregar a franquia."}</div>
          </div>
        )}
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="flex flex-col gap-4 px-6 pb-6 pt-2 text-white">
        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft size={16} /> Voltar
          </Button>
        </div>
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-8 text-center">
          <CheckCircle size={48} className="mx-auto text-emerald-400" />
          <h1 className="mt-4 text-2xl font-bold">Franquia criada com sucesso</h1>
          <p className="mt-3 text-sm text-neutral-300 max-w-2xl mx-auto">
            O tenant, o contrato de royalty, o plano de cobrança dos motoristas e o usuário administrador foram criados. A franquia entra com status <strong>"Pendente"</strong>: o franqueado já pode acessar o painel e configurar a operação. Depois ele solicita a homologação e a Matriz ativa.
          </p>

          {/* Endereço do painel do franqueado + status do e-mail */}
          <div className="mx-auto mt-8 max-w-2xl rounded-2xl border border-blue-500/30 bg-blue-500/10 p-5 text-left">
            <p className="text-xs uppercase tracking-[0.24em] text-blue-300">Painel do Franqueado</p>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
              <code className="flex-1 break-all rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white">
                {resultado?.painelUrl ?? "—"}
              </code>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (!resultado?.painelUrl) return;
                  navigator.clipboard?.writeText(resultado.painelUrl);
                  setLinkCopiado(true);
                  window.setTimeout(() => setLinkCopiado(false), 2000);
                }}
              >
                {linkCopiado ? "Copiado!" : "Copiar link"}
              </Button>
            </div>
            <p className="mt-3 text-sm text-neutral-300">
              {resultado?.welcomeEmailSent ? (
                <>✅ Enviamos este link e as credenciais para <strong>{resultado?.adminEmail}</strong>. O franqueado já pode iniciar a configuração.</>
              ) : (
                <>⚠️ O envio de e-mail não está configurado nesta instalação. Copie o link acima e envie ao franqueado ({resultado?.adminEmail}) junto com a senha definida no cadastro.</>
              )}
            </p>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              { label: "Tenant ID", value: resultado?.tenantId ?? "—" },
              { label: "Franquia", value: resultado?.tenantName ?? "—" },
              { label: "Administrador", value: resultado?.adminEmail ?? form.adminEmail },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 text-left">
                <p className="text-xs uppercase tracking-[0.24em] text-neutral-400">{item.label}</p>
                <p className="mt-3 text-lg font-semibold text-white break-all">{item.value}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Button variant="default" size="lg" onClick={() => navigate("/franquias")}>Ir para Lista de Franquias</Button>
            <Button variant="secondary" size="lg" onClick={() => navigate("/franquias/novo")}>Cadastrar outra franquia</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 pb-6 pt-2 text-white space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: "#3C82FF1A", color: "#3C82FF", boxShadow: "0 0 16px #3C82FF33" }}>
            <Store size={20} />
          </span>
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-neutral-400">{modoEdicao ? "Editar franquia" : "Novo cadastro"}</p>
            <h1 className="text-2xl font-bold tracking-tight">{modoEdicao ? original?.nome : "Wizard de Cadastro de Franquia"}</h1>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={() => navigate(modoEdicao ? `/franquias/${editId}` : "/franquias")}>Cancelar</Button>
      </div>

      {modoEdicao && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4 text-sm text-neutral-300">
          Todas as etapas do cadastro, já preenchidas. Clique numa etapa para ir direto a ela; ao terminar, use
          <strong className="text-white"> Salvar alterações</strong>. Habilitar/desabilitar módulos tem efeito imediato no painel da franquia.
          <div className="mt-3 flex flex-wrap gap-2">
            {STEPS.map((etapa, i) => (
              <button
                key={etapa}
                type="button"
                onClick={() => { setErroEnvio(null); setActiveStep(i); }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  i === activeStep
                    ? "border-blue-500 bg-blue-500/20 text-white"
                    : etapaValida(i)
                      ? "border-neutral-700 bg-neutral-950 text-neutral-300 hover:border-neutral-500"
                      : "border-red-500/50 bg-red-950/30 text-red-300"
                }`}
              >
                {i + 1}. {etapa}
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        className="relative mt-4 overflow-hidden rounded-2xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-5"
        style={{ boxShadow: "0 16px 40px -28px #3C82FF55" }}
      >
        <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: "linear-gradient(90deg, transparent, #3C82FF, transparent)" }} />
        <span className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full opacity-[0.16] blur-3xl" style={{ background: "#3C82FF" }} />
        <div className="relative mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-neutral-400">Etapa {activeStep + 1} de {STEPS.length}</p>
            <h2 className="text-xl font-semibold text-white">{STEPS[activeStep]}</h2>
          </div>
          <p className="text-sm text-neutral-400">Use o botão Avançar para continuar ou salvar rascunho a qualquer momento.</p>
        </div>
        <Progress value={progress} className="relative h-3 rounded-full" />
      </div>

      {draftFound && !modoEdicao && (
        <div className="mt-4 rounded-xl border border-yellow-600/30 bg-yellow-600/10 p-4 text-sm text-yellow-100">
          Cadastro incompleto encontrado em rascunho. <button className="font-semibold text-white hover:underline" onClick={restoreDraft}>Recuperar rascunho</button> ou <button className="font-semibold text-white hover:underline" onClick={clearDraft}>limpar rascunho</button>.
        </div>
      )}

      <form className="mt-8 space-y-8" onSubmit={handleSubmit}>
        {activeStep === 0 && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Select value={form.unitType} onValueChange={(value) => handleChange("unitType", value as FormState["unitType"])}>
              <SelectTrigger>
                <SelectValue placeholder="Tipo de Unidade" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Franquia">Franquia</SelectItem>
                <SelectItem value="Unidade Própria">Unidade Própria</SelectItem>
                <SelectItem value="White Label">White Label</SelectItem>
              </SelectContent>
            </Select>
            <div className="sm:col-span-2 rounded-2xl border border-neutral-800 bg-neutral-950 p-4">
              <p className="text-sm text-neutral-400">Escolha entre franquia, unidade própria ou White Label. Esse tipo determina o modelo de onboarding, permissões e identidade da operação.</p>
            </div>
          </div>
        )}

        {activeStep === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Razão Social" value={form.razaoSocial} onChange={(event) => handleChange("razaoSocial", event.target.value)} required />
            <Input label="Nome Fantasia" value={form.nomeFantasia} onChange={(event) => handleChange("nomeFantasia", event.target.value)} required />
            <Input label="CNPJ" value={form.cnpj} onChange={(event) => handleCNPJ(event.target.value)} placeholder="00.000.000/0000-00" required />
            <Input label="Inscrição Estadual" value={form.inscricaoEstadual} onChange={(event) => handleChange("inscricaoEstadual", event.target.value)} />
            <Input label="Inscrição Municipal" value={form.inscricaoMunicipal} onChange={(event) => handleChange("inscricaoMunicipal", event.target.value)} />
            {!modoEdicao && (
              <Input
                label="Código de Indicação (opcional)"
                value={form.codigoIndicacao}
                onChange={(event) => handleChange("codigoIndicacao", event.target.value.toUpperCase())}
                placeholder="Código de outra franquia que indicou esta"
              />
            )}
          </div>
        )}

        {activeStep === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Nome Completo" value={form.responsavelNome} onChange={(event) => handleChange("responsavelNome", event.target.value)} required />
            <Input label="CPF" value={form.responsavelCPF} onChange={(event) => handleCPF(event.target.value)} placeholder="000.000.000-00" required />
            <Input label="RG" value={form.responsavelRG} onChange={(event) => handleChange("responsavelRG", event.target.value)} required />
            <Input label="E-mail" type="email" value={form.responsavelEmail} onChange={(event) => handleChange("responsavelEmail", event.target.value)} required />
            <Input label="Telefone" value={form.responsavelTelefone} onChange={(event) => handleTelefone("responsavelTelefone", event.target.value)} placeholder="(17) 98806-3384" required />
          </div>
        )}

        {activeStep === 3 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3.5 text-xs text-neutral-300">
              <strong className="text-white">País, estado e cidade definem onde a franquia vai operar.</strong> É
              exatamente essa localização que aparece na seleção de cidade do app do passageiro — mas só depois que
              a Matriz ativar (homologar) a franquia.
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-neutral-300">País da operação</label>
                <Select value={form.pais} onValueChange={(value) => {
                  handleChange("pais", value as string);
                  // Trocar de país zera o estado/UF (a lista de UFs é do Brasil).
                  handleChange("estado", "");
                }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o país" />
                  </SelectTrigger>
                  <SelectContent>
                    {COUNTRIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>{c.flag} {c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Input
                  label={form.pais === "BR" ? "CEP" : "Código Postal"}
                  value={form.cep}
                  onChange={(event) => void handleCEP(event.target.value)}
                  placeholder={form.pais === "BR" ? "00000-000" : "código postal"}
                  error={cepError}
                  required={form.pais === "BR"}
                />
                {cepLoading && <p className="mt-1.5 text-xs text-blue-400">Buscando endereço...</p>}
              </div>
              <Input label="Rua" value={form.rua} onChange={(event) => handleChange("rua", event.target.value)} required />
              <Input label="Número" value={form.numero} onChange={(event) => handleChange("numero", event.target.value)} required />
              <Input label="Complemento" value={form.complemento} onChange={(event) => handleChange("complemento", event.target.value)} />
              <Input label="Bairro" value={form.bairro} onChange={(event) => handleChange("bairro", event.target.value)} required />
              <Input label="Cidade" value={form.cidade} onChange={(event) => handleChange("cidade", event.target.value)} required />
              {form.pais === "BR" ? (
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-neutral-300">Estado (UF)</label>
                  <Select value={form.estado} onValueChange={(value) => handleChange("estado", value as string)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Estado" />
                    </SelectTrigger>
                    <SelectContent>
                      {estados.map((uf) => (
                        <SelectItem key={uf} value={uf}>{uf}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <Input label="Estado / Província / Região" value={form.estado} onChange={(event) => handleChange("estado", event.target.value)} required />
              )}
            </div>
          </div>
        )}

        {activeStep === 4 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Valor de Setup" type="number" value={form.valorSetup} onChange={(event) => handleChange("valorSetup", event.target.value)} required helpKey="franquias.valor_setup" />
            <Input label="Valor da Mensalidade" type="number" value={form.valorMensalidade} onChange={(event) => handleChange("valorMensalidade", event.target.value)} required />
            <Input label="Percentual de Royalties" type="number" value={form.percentualRoyalties} onChange={(event) => handleChange("percentualRoyalties", event.target.value)} required helpKey="franquias.royalties" />
            <Input label="Prazo Contratual" value={form.prazoContratual} onChange={(event) => handleChange("prazoContratual", event.target.value)} required />
            <Input label="Data de Início" type="date" value={form.dataInicio} onChange={(event) => handleChange("dataInicio", event.target.value)} required />
            <Input label="Data de Renovação" type="date" value={form.dataRenovacao} onChange={(event) => handleChange("dataRenovacao", event.target.value)} required />
            <div className="sm:col-span-2 flex items-center gap-3 rounded-2xl border border-neutral-800 bg-neutral-950 p-4">
              <input
                id="autoRenew"
                type="checkbox"
                checked={form.renovacaoAutomatica}
                onChange={(event) => handleChange("renovacaoAutomatica", event.target.checked)}
                className="h-4 w-4 rounded border-neutral-700 bg-neutral-800 text-blue-500"
              />
              <label htmlFor="autoRenew" className="text-sm text-neutral-300">Renovação automática</label>
            </div>
          </div>
        )}

        {activeStep === 5 && (
          <div className="space-y-6">
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-sm text-neutral-400">
                Formas de Cobrança Aceitas nesta Cidade
                <GlobalHelp helpKey="franquias.modelo_operacional" />
              </p>
              <p className="text-xs text-neutral-500">Marque uma ou mais formas — o motorista escolhe entre as habilitadas ao ser cadastrado.</p>
              <div className="grid gap-3 sm:grid-cols-4">
                {(["Assinatura", "Porcentagem", "Diária", "Híbrido"] as const).map((modelo) => (
                  <label
                    key={modelo}
                    className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm cursor-pointer transition ${
                      form.modelosOperacao.includes(modelo)
                        ? "border-blue-500 bg-blue-500/10 text-white"
                        : "border-neutral-700 bg-neutral-950 text-neutral-300"
                    }`}
                  >
                    <input
                      type="checkbox"
                      name="modelosOperacao"
                      value={modelo}
                      checked={form.modelosOperacao.includes(modelo)}
                      onChange={() => toggleModeloOperacao(modelo)}
                      className="h-4 w-4 rounded border-neutral-700 bg-neutral-800 text-blue-500"
                    />
                    {modelo}
                  </label>
                ))}
              </div>
            </div>

            {form.modelosOperacao.length > 1 && (
              <div className="space-y-2 rounded-xl border border-amber-800/40 bg-amber-500/10 p-4">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-300">
                  Plano Principal
                  <GlobalHelp helpKey="franquias.plano_principal" />
                </p>
                <p className="text-xs text-amber-200/70">
                  Usado no cálculo automático de comissão da corrida para o tenant. As demais formas ficam disponíveis para atribuir a motoristas específicos depois, em Financeiro &gt; Assinaturas.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  {form.modelosOperacao.map((modelo) => (
                    <label key={modelo} className="flex items-center gap-2 text-sm text-neutral-200">
                      <input
                        type="radio"
                        name="modeloPrincipal"
                        checked={form.modeloPrincipal === modelo}
                        onChange={() => handleChange("modeloPrincipal", modelo)}
                        className="h-4 w-4 border-neutral-700 bg-neutral-800 text-amber-500"
                      />
                      {modelo}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {form.modelosOperacao.includes("Assinatura") && (
              <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
                <p className="text-sm font-semibold text-white">Configuração da Assinatura</p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Valor Mensal da Assinatura (R$)" type="number" value={form.assinaturaValorMensal} onChange={(event) => handleChange("assinaturaValorMensal", event.target.value)} required />
                  <ParcelasSelect label="Quantidade Máxima de Parcelas" value={form.assinaturaMaxParcelas} onChange={(value) => handleChange("assinaturaMaxParcelas", value)} />
                </div>

                {parseValor(form.assinaturaValorMensal) > 0 && (
                  <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4">
                    <p className="mb-2 text-xs uppercase tracking-[0.15em] text-neutral-500">Simulação de Parcelamento Semanal</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {PARCELAS_OPCOES.map((p) => (
                        <div key={p} className="rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm">
                          <span className="text-neutral-400">{p}x = </span>
                          <span className="font-semibold text-white">{formatarMoeda(calcularSemanal(form.assinaturaValorMensal, p))}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4 text-sm text-neutral-400">
                  O parcelamento representa a divisão da mensalidade em cobranças semanais dentro do mesmo mês operacional.
                </div>

                <MeiosPagamentoBloco
                  meios={form.assinaturaMeios}
                  onToggleMeio={(meio, value) => updateMeioPagamento("assinaturaMeios", meio, value)}
                  creditoMaxParcelas={form.assinaturaCreditoMaxParcelas}
                  onCreditoMaxParcelas={(value) => handleChange("assinaturaCreditoMaxParcelas", value)}
                  creditoJuros={form.assinaturaCreditoJurosMotorista}
                  onCreditoJuros={(value) => handleChange("assinaturaCreditoJurosMotorista", value)}
                  boletoMaxParcelas={form.assinaturaBoletoMaxParcelas}
                  onBoletoMaxParcelas={(value) => handleChange("assinaturaBoletoMaxParcelas", value)}
                  boletoRepasse={form.assinaturaBoletoRepasseCustos}
                  onBoletoRepasse={(value) => handleChange("assinaturaBoletoRepasseCustos", value)}
                />

                <div className="rounded-2xl border border-emerald-800/40 bg-emerald-950/20 p-4">
                  <p className="mb-2 text-xs uppercase tracking-[0.15em] text-emerald-400">Resumo</p>
                  <ul className="space-y-1 text-sm text-neutral-300">
                    <li>Modelo: <span className="font-semibold text-white">Assinatura</span></li>
                    <li>Valor Mensal: <span className="font-semibold text-white">{formatarMoeda(parseValor(form.assinaturaValorMensal))}</span></li>
                    <li>Parcelamento Máximo: <span className="font-semibold text-white">{form.assinaturaMaxParcelas}x</span></li>
                    <li>Valor Semanal: <span className="font-semibold text-white">{formatarMoeda(calcularSemanal(form.assinaturaValorMensal, form.assinaturaMaxParcelas))}</span></li>
                    <li>Pagamentos: <span className="font-semibold text-white">{resumoMeiosPagamento(form.assinaturaMeios, form.assinaturaCreditoMaxParcelas, form.assinaturaBoletoMaxParcelas)}</span></li>
                    <li>Juros: <span className="font-semibold text-white">{form.assinaturaCreditoJurosMotorista ? "Repassados ao motorista" : "Absorvidos pela franquia"}</span></li>
                  </ul>
                </div>
              </div>
            )}

            {form.modelosOperacao.includes("Diária") && (
              <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
                <p className="text-sm font-semibold text-white">Configuração da Diária</p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Valor da Diária (R$)" type="number" value={form.diariaValor} onChange={(event) => handleChange("diariaValor", event.target.value)} required />
                  <div className="w-full">
                    <label className="mb-1.5 block text-sm font-medium text-neutral-400">Forma de Pagamento</label>
                    <div className="flex h-9 w-full items-center rounded-lg border border-neutral-700 bg-neutral-800 px-3 text-sm text-neutral-400">PIX (fixo)</div>
                  </div>
                </div>

                <label className="flex items-center gap-3 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form.diariaLiberacaoAutomatica}
                    onChange={(event) => handleChange("diariaLiberacaoAutomatica", event.target.checked)}
                    className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
                  />
                  Liberar motorista automaticamente após confirmação do PIX
                </label>

                <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4 text-sm text-neutral-400">
                  O motorista somente poderá operar após a confirmação automática do pagamento da diária.
                </div>
              </div>
            )}

            {form.modelosOperacao.includes("Porcentagem") && (
              <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
                <p className="text-sm font-semibold text-white">Configuração de Porcentagem</p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Percentual da Plataforma (%)" type="number" value={form.percentualPlataforma} onChange={(event) => handleChange("percentualPlataforma", event.target.value)} required helpKey="franquias.percentual_plataforma" />
                  <Input label="Método de Cobrança" value="Desconto automático por corrida concluída." readOnly disabled />
                </div>

                <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4 text-sm text-neutral-400">
                  O percentual será descontado automaticamente do valor de cada corrida finalizada.
                </div>
              </div>
            )}

            {form.modelosOperacao.includes("Híbrido") && (
              <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
                <p className="text-sm font-semibold text-white">Configuração Híbrida</p>

                <div className="grid gap-4 sm:grid-cols-3">
                  <Input label="Valor Mensal da Assinatura (R$)" type="number" value={form.hibridoValorMensal} onChange={(event) => handleChange("hibridoValorMensal", event.target.value)} required />
                  <Input label="Percentual da Plataforma (%)" type="number" value={form.hibridoPercentual} onChange={(event) => handleChange("hibridoPercentual", event.target.value)} required helpKey="franquias.percentual_plataforma" />
                  <ParcelasSelect label="Parcelamento da Assinatura" value={form.hibridoMaxParcelas} onChange={(value) => handleChange("hibridoMaxParcelas", value)} />
                </div>

                {parseValor(form.hibridoValorMensal) > 0 && (
                  <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-4">
                    <p className="mb-1 text-xs uppercase tracking-[0.15em] text-neutral-500">Valor Semanal Calculado</p>
                    <p className="text-sm text-neutral-400">Mensalidade: {formatarMoeda(parseValor(form.hibridoValorMensal))} · {form.hibridoMaxParcelas}x</p>
                    <p className="mt-1 text-lg font-semibold text-white">{formatarMoeda(calcularSemanal(form.hibridoValorMensal, form.hibridoMaxParcelas))} / semana</p>
                  </div>
                )}

                <MeiosPagamentoBloco
                  meios={form.hibridoMeios}
                  onToggleMeio={(meio, value) => updateMeioPagamento("hibridoMeios", meio, value)}
                  creditoMaxParcelas={form.hibridoCreditoMaxParcelas}
                  onCreditoMaxParcelas={(value) => handleChange("hibridoCreditoMaxParcelas", value)}
                  creditoJuros={form.hibridoCreditoJurosMotorista}
                  onCreditoJuros={(value) => handleChange("hibridoCreditoJurosMotorista", value)}
                  boletoMaxParcelas={form.hibridoBoletoMaxParcelas}
                  onBoletoMaxParcelas={(value) => handleChange("hibridoBoletoMaxParcelas", value)}
                  boletoRepasse={form.hibridoBoletoRepasseCustos}
                  onBoletoRepasse={(value) => handleChange("hibridoBoletoRepasseCustos", value)}
                />

                <div className="rounded-2xl border border-emerald-800/40 bg-emerald-950/20 p-4">
                  <p className="mb-2 text-xs uppercase tracking-[0.15em] text-emerald-400">Resumo</p>
                  <ul className="space-y-1 text-sm text-neutral-300">
                    <li>Assinatura: <span className="font-semibold text-white">{formatarMoeda(parseValor(form.hibridoValorMensal))}</span></li>
                    <li>Parcelamento: <span className="font-semibold text-white">{form.hibridoMaxParcelas}x</span></li>
                    <li>Valor Semanal: <span className="font-semibold text-white">{formatarMoeda(calcularSemanal(form.hibridoValorMensal, form.hibridoMaxParcelas))}</span></li>
                    <li>Comissão: <span className="font-semibold text-white">{form.hibridoPercentual || 0}%</span></li>
                    <li>Pagamentos: <span className="font-semibold text-white">{resumoMeiosPagamento(form.hibridoMeios, form.hibridoCreditoMaxParcelas, form.hibridoBoletoMaxParcelas)}</span></li>
                    <li>Juros: <span className="font-semibold text-white">{form.hibridoCreditoJurosMotorista ? "Repassados ao motorista" : "Absorvidos pela franquia"}</span></li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}

        {activeStep === 6 && (
          <div className="space-y-6">
            {/* CARD 01 — GOOGLE MAPS */}
            <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
              <IntegracaoCardHeader titulo="Google Maps" subtitulo="Configure os serviços de mapas e geolocalização da franquia." />

              <div className="grid gap-4 sm:grid-cols-2">
                {form.mapsSalvo ? (
                  <ChaveSalva label="API Key" valorMascarado={maskApiKey(form.mapsApiKey)} onEditar={editarGoogleMaps} />
                ) : (
                  <Input label="API Key" value={form.mapsApiKey} onChange={(event) => handleChange("mapsApiKey", event.target.value)} placeholder="AIzaSyxxxxxxxxxxxxxxxxxxxx" />
                )}
                <div className="w-full">
                  <label className="mb-1.5 block text-sm font-medium text-neutral-400">Status da Integração</label>
                  <StatusIntegracaoBadge status={form.mapsStatus} />
                </div>
              </div>

              <IntegracaoFeedback status={form.mapsStatus} mensagem={mapsMensagem} />

              <div className="flex flex-wrap gap-3">
                <Button type="button" variant="secondary" size="sm" onClick={testarGoogleMaps} disabled={!form.mapsApiKey || form.mapsStatus === "TESTANDO"}>Testar Conexão</Button>
                <Button type="button" size="sm" onClick={salvarGoogleMaps} disabled={!form.mapsApiKey}>Salvar Configuração</Button>
              </div>
            </div>

            {/* CARD 02 — GATEWAY DE PAGAMENTO */}
            <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
              <IntegracaoCardHeader titulo="Gateway de Pagamento" subtitulo="Configure o gateway responsável pelos recebimentos da franquia." />

              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  value={form.gatewayProvedor}
                  onValueChange={(value) => {
                    const provedor = value as FormState["gatewayProvedor"];
                    const suportados = GATEWAY_METODOS_SUPORTADOS[provedor] ?? [];
                    setForm((current) => ({
                      ...current,
                      gatewayProvedor: provedor,
                      gatewayMeiosPagamento: {
                        pix: suportados.includes("pix") && current.gatewayMeiosPagamento.pix,
                        credito: suportados.includes("credito") && current.gatewayMeiosPagamento.credito,
                        debito: suportados.includes("debito") && current.gatewayMeiosPagamento.debito,
                        boleto: suportados.includes("boleto") && current.gatewayMeiosPagamento.boleto,
                      },
                    }));
                  }}
                >
                  <SelectTrigger label="Gateway">
                    <SelectValue placeholder="Selecione o gateway" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Mercado Pago">Mercado Pago</SelectItem>
                    <SelectItem value="Asaas">Asaas</SelectItem>
                    <SelectItem value="Pagar.me">Pagar.me</SelectItem>
                    <SelectItem value="Stripe">Stripe</SelectItem>
                    <SelectItem value="Outro">Outro</SelectItem>
                  </SelectContent>
                </Select>

                <div className="w-full">
                  <label className="mb-1.5 block text-sm font-medium text-neutral-400">Ambiente</label>
                  <div className="flex gap-3">
                    {(["Sandbox", "Produção"] as const).map((ambiente) => (
                      <label
                        key={ambiente}
                        className={`flex flex-1 items-center gap-2 rounded-xl border px-4 py-2 text-sm cursor-pointer transition ${
                          form.gatewayAmbiente === ambiente ? "border-blue-500 bg-blue-500/10 text-white" : "border-neutral-700 bg-neutral-950 text-neutral-300"
                        }`}
                      >
                        <input
                          type="radio"
                          name="gatewayAmbiente"
                          checked={form.gatewayAmbiente === ambiente}
                          onChange={() => handleChange("gatewayAmbiente", ambiente)}
                          className="h-4 w-4 border-neutral-700 bg-neutral-800 text-blue-500"
                        />
                        {ambiente}
                      </label>
                    ))}
                  </div>
                </div>

                {form.gatewaySalvo ? (
                  <ChaveSalva label="API Key Produção" valorMascarado={maskApiKey(form.gatewayApiKeyProducao)} onEditar={editarGateway} />
                ) : (
                  <Input label="API Key Produção" value={form.gatewayApiKeyProducao} onChange={(event) => handleChange("gatewayApiKeyProducao", event.target.value)} />
                )}

                {form.gatewaySalvo ? (
                  <ChaveSalva label="API Key Sandbox" valorMascarado={maskApiKey(form.gatewayApiKeySandbox)} onEditar={editarGateway} />
                ) : (
                  <Input label="API Key Sandbox" value={form.gatewayApiKeySandbox} onChange={(event) => handleChange("gatewayApiKeySandbox", event.target.value)} />
                )}

                <div className="w-full">
                  <label className="mb-1.5 block text-sm font-medium text-neutral-400">Status</label>
                  <StatusIntegracaoBadge status={form.gatewayStatus} />
                </div>
              </div>

              {form.gatewayProvedor && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-neutral-400">
                    Formas de Pagamento Disponíveis ({form.gatewayProvedor})
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(GATEWAY_METODOS_SUPORTADOS[form.gatewayProvedor] ?? []).map((metodo) => (
                      <label key={metodo} className="flex items-center gap-3 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm">
                        <input
                          type="checkbox"
                          checked={form.gatewayMeiosPagamento[metodo]}
                          onChange={(event) => updateMeioPagamento("gatewayMeiosPagamento", metodo, event.target.checked)}
                          className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
                        />
                        {METODOS_PAGAMENTO_LABELS[metodo]}
                      </label>
                    ))}
                  </div>
                  <p className="text-xs text-neutral-500">Disponibilidade de acordo com os métodos suportados pela API do gateway selecionado.</p>
                </div>
              )}

              <IntegracaoFeedback status={form.gatewayStatus} mensagem={gatewayMensagem} />

              <div className="flex flex-wrap gap-3">
                <Button type="button" variant="secondary" size="sm" onClick={testarGateway} disabled={!form.gatewayProvedor || form.gatewayStatus === "TESTANDO"}>Testar Conexão</Button>
                <Button type="button" size="sm" onClick={salvarGateway} disabled={!form.gatewayProvedor}>Salvar Configuração</Button>
              </div>
            </div>

            {/* CARD 03 — WHATSAPP */}
            <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
              <IntegracaoCardHeader titulo="WhatsApp" subtitulo="Configure o canal oficial de comunicação da franquia." />

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-neutral-400">Método de Conexão</label>
                <div className="flex gap-3">
                  {(["API Key", "QR Code"] as const).map((metodo) => (
                    <label
                      key={metodo}
                      className={`flex flex-1 items-center gap-2 rounded-xl border px-4 py-2 text-sm cursor-pointer transition ${
                        form.whatsappMetodo === metodo ? "border-blue-500 bg-blue-500/10 text-white" : "border-neutral-700 bg-neutral-950 text-neutral-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="whatsappMetodo"
                        checked={form.whatsappMetodo === metodo}
                        onChange={() => handleChange("whatsappMetodo", metodo)}
                        className="h-4 w-4 border-neutral-700 bg-neutral-800 text-blue-500"
                      />
                      {metodo}
                    </label>
                  ))}
                </div>
              </div>

              {form.whatsappMetodo === "API Key" && (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Select value={form.whatsappProvedor} onValueChange={(value) => handleChange("whatsappProvedor", value as FormState["whatsappProvedor"])}>
                      <SelectTrigger label="Provedor">
                        <SelectValue placeholder="Selecione o provedor" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Evolution API">Evolution API</SelectItem>
                        <SelectItem value="Z-API">Z-API</SelectItem>
                        <SelectItem value="Meta Cloud API">Meta Cloud API</SelectItem>
                        <SelectItem value="Outro">Outro</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input label="Número Vinculado" value={form.whatsappNumero} onChange={(event) => handleWhatsAppNumero(event.target.value)} placeholder="(17) 98806-3384" />
                    <Input label="URL Base" value={form.whatsappUrlBase} onChange={(event) => handleChange("whatsappUrlBase", event.target.value)} placeholder="https://api.exemplo.com" />
                    {form.whatsappSalvo ? (
                      <ChaveSalva label="API Key" valorMascarado={maskApiKey(form.whatsappApiKey)} onEditar={editarWhatsApp} />
                    ) : (
                      <Input label="API Key" value={form.whatsappApiKey} onChange={(event) => handleChange("whatsappApiKey", event.target.value)} />
                    )}
                  </div>

                  <div className="w-full sm:w-auto">
                    <label className="mb-1.5 block text-sm font-medium text-neutral-400">Status</label>
                    <StatusIntegracaoBadge status={form.whatsappStatusApiKey} />
                  </div>

                  <IntegracaoFeedback status={form.whatsappStatusApiKey} mensagem={whatsappMensagem} />

                  <div className="flex flex-wrap gap-3">
                    <Button type="button" variant="secondary" size="sm" onClick={testarWhatsAppApiKey} disabled={!form.whatsappProvedor || form.whatsappStatusApiKey === "TESTANDO"}>Testar Conexão</Button>
                    <Button type="button" size="sm" onClick={salvarWhatsApp} disabled={!form.whatsappProvedor}>Salvar Configuração</Button>
                  </div>
                </div>
              )}

              {form.whatsappMetodo === "QR Code" && (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Select value={form.whatsappProvedor} onValueChange={(value) => handleChange("whatsappProvedor", value as FormState["whatsappProvedor"])}>
                      <SelectTrigger label="Provedor (self-hosted, com suporte a QR Code)">
                        <SelectValue placeholder="Selecione o provedor" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Evolution API">Evolution API</SelectItem>
                        <SelectItem value="Z-API">Z-API</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input label="URL Base do servidor" value={form.whatsappUrlBase} onChange={(event) => handleChange("whatsappUrlBase", event.target.value)} placeholder="https://sua-instancia.exemplo.com" />
                    <Input label="API Key / Client-Token" value={form.whatsappApiKey} onChange={(event) => handleChange("whatsappApiKey", event.target.value)} />
                    <Input label="Nome da instância (gerado automaticamente)" value={whatsappInstanceName} readOnly disabled />
                  </div>

                  {(form.whatsappProvedor !== "Evolution API" && form.whatsappProvedor !== "Z-API") && (
                    <div className="rounded-2xl border border-amber-800/40 bg-amber-950/10 p-4">
                      <p className="text-sm text-amber-300">Pareamento por QR Code só é suportado pelos provedores Evolution API e Z-API (a Meta Cloud API não oferece esse método — use "API Key").</p>
                    </div>
                  )}

                  {(form.whatsappProvedor === "Evolution API" || form.whatsappProvedor === "Z-API") && (
                    <>
                      <Button type="button" variant="secondary" size="sm" onClick={() => void gerarQrCode()} disabled={!form.whatsappUrlBase || !form.whatsappApiKey || gerandoQr || form.whatsappStatusQr === "Conectando"}>
                        {gerandoQr ? (<><Loader2 size={14} className="animate-spin" /> Gerando...</>) : "Gerar QR Code"}
                      </Button>

                      {whatsappQrImagem && (
                        <div className="flex flex-col items-center gap-3 rounded-2xl border border-neutral-800 bg-neutral-950 p-6">
                          <img
                            src={whatsappQrImagem.startsWith("data:") ? whatsappQrImagem : `data:image/png;base64,${whatsappQrImagem}`}
                            alt="QR Code do WhatsApp"
                            className="h-52 w-52 rounded-lg bg-white p-2"
                          />
                          <p className="text-xs text-neutral-500">Escaneie pelo aplicativo WhatsApp da franquia. Aguardando confirmação...</p>
                        </div>
                      )}

                      {whatsappQrMensagem && !whatsappQrImagem && (
                        <p className="text-xs text-amber-400">{whatsappQrMensagem}</p>
                      )}

                      <div className="w-full sm:w-auto">
                        <label className="mb-1.5 block text-sm font-medium text-neutral-400">Status</label>
                        <StatusWhatsAppBadge status={form.whatsappStatusQr} />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* CARD 04 — IA */}
            <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
              <IntegracaoCardHeader titulo="Inteligência Artificial" subtitulo="Configure o provedor de IA utilizado pela franquia." />

              <div className="grid gap-4 sm:grid-cols-2">
                <Select value={form.iaProvedor} onValueChange={(value) => handleChange("iaProvedor", value as FormState["iaProvedor"])}>
                  <SelectTrigger label="Provedor">
                    <SelectValue placeholder="Selecione o provedor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="OpenAI">OpenAI</SelectItem>
                    <SelectItem value="Anthropic">Anthropic</SelectItem>
                    <SelectItem value="Google Gemini">Google Gemini</SelectItem>
                    <SelectItem value="OpenRouter">OpenRouter</SelectItem>
                    <SelectItem value="Outro">Outro</SelectItem>
                  </SelectContent>
                </Select>
                <Input label="Modelo" value={form.iaModelo} onChange={(event) => handleChange("iaModelo", event.target.value)} placeholder="gpt-5.5, claude-opus, gemini-pro" helpKey="ia_insights.modelo" />

                {form.iaSalvo ? (
                  <ChaveSalva label="API Key" valorMascarado={maskApiKey(form.iaApiKey)} onEditar={editarIA} />
                ) : (
                  <Input label="API Key" value={form.iaApiKey} onChange={(event) => handleChange("iaApiKey", event.target.value)} />
                )}

                <Input label="Limite Mensal (Tokens)" type="number" value={form.iaLimiteMensal} onChange={(event) => handleChange("iaLimiteMensal", event.target.value)} placeholder="1000000" helpKey="ia_insights.limite_tokens" />
              </div>

              <div className="w-full sm:w-auto">
                <label className="mb-1.5 block text-sm font-medium text-neutral-400">Status</label>
                <StatusIntegracaoBadge status={form.iaStatus} />
              </div>

              <IntegracaoFeedback status={form.iaStatus} mensagem={iaMensagem} />

              <div className="flex flex-wrap gap-3">
                <Button type="button" variant="secondary" size="sm" onClick={testarIA} disabled={!form.iaProvedor || form.iaStatus === "TESTANDO"}>Testar Conexão</Button>
                <Button type="button" size="sm" onClick={salvarIA} disabled={!form.iaProvedor}>Salvar Configuração</Button>
              </div>
            </div>

            {/* RESUMO DAS INTEGRAÇÕES */}
            <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-5">
              <p className="mb-3 text-sm font-semibold text-white">Resumo das Integrações</p>
              <div className="grid gap-3 sm:grid-cols-4">
                {[
                  { label: "Google Maps", conectado: form.mapsStatus === "CONECTADA" },
                  { label: "Gateway de Pagamento", conectado: form.gatewayStatus === "CONECTADA" },
                  { label: "WhatsApp", conectado: form.whatsappMetodo === "API Key" ? form.whatsappStatusApiKey === "CONECTADA" : form.whatsappStatusQr === "Conectado" },
                  { label: "IA", conectado: form.iaStatus === "CONECTADA" },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2.5">
                    <p className="text-xs text-neutral-400">{item.label}</p>
                    <p className={`mt-1 flex items-center gap-1.5 text-sm font-semibold ${item.conectado ? "text-emerald-400" : "text-neutral-500"}`}>
                      {item.conectado ? <CheckCircle size={14} /> : <XCircle size={14} />} {item.conectado ? "Conectado" : "Pendente"}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeStep === 7 && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">Gateways Configurados</p>
                  <p className="mt-1 text-xs text-neutral-500">A franquia pode cadastrar quantos gateways quiser — o roteamento abaixo decide qual usar por operação. Nunca um gateway fixo.</p>
                </div>
                <Button type="button" size="sm" onClick={() => setGatewayDraftAberto((v) => !v)}>+ Novo Gateway</Button>
              </div>

              {gatewayDraftAberto && (
                <div className="mt-4 grid gap-3.5 rounded-xl border border-neutral-800 bg-neutral-950 p-4 sm:grid-cols-2">
                  <Input label="Nome do Gateway *" value={novoGatewayDraft.nome} onChange={(e) => setNovoGatewayDraft((f) => ({ ...f, nome: e.target.value }))} placeholder="Ex.: Mercado Pago Principal" />
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-neutral-400">Tipo do Gateway *</label>
                    <Select value={novoGatewayDraft.fornecedor} onValueChange={(v) => setNovoGatewayDraft((f) => ({ ...f, fornecedor: v }))}>
                      <SelectTrigger><SelectValue placeholder="Selecione o provedor" /></SelectTrigger>
                      <SelectContent side="bottom" avoidCollisions={false}>
                        {catalogoGateways.map((p) => <SelectItem key={p.code} value={p.code}>{p.nome}{!p.implementado ? " (só teste de conectividade)" : ""}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-neutral-400">Ambiente</label>
                    <Select value={novoGatewayDraft.ambiente} onValueChange={(v) => setNovoGatewayDraft((f) => ({ ...f, ambiente: v as "Sandbox" | "Produção" }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Sandbox">Sandbox</SelectItem>
                        <SelectItem value="Produção">Produção</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Input label="Public Key" value={novoGatewayDraft.publicKey} onChange={(e) => setNovoGatewayDraft((f) => ({ ...f, publicKey: e.target.value }))} />
                  <Input label="Secret Key" type="password" value={novoGatewayDraft.secretKey} onChange={(e) => setNovoGatewayDraft((f) => ({ ...f, secretKey: e.target.value }))} />
                  <Input label="Access Token" type="password" value={novoGatewayDraft.accessToken} onChange={(e) => setNovoGatewayDraft((f) => ({ ...f, accessToken: e.target.value }))} />
                  <Input label="Webhook Secret" type="password" value={novoGatewayDraft.webhookSecret} onChange={(e) => setNovoGatewayDraft((f) => ({ ...f, webhookSecret: e.target.value }))} />
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-medium text-neutral-400">Observações</label>
                    <textarea rows={2} value={novoGatewayDraft.descricao} onChange={(e) => setNovoGatewayDraft((f) => ({ ...f, descricao: e.target.value }))} className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                  </div>
                  <div className="sm:col-span-2">
                    <p className="mb-2 text-xs uppercase tracking-[0.15em] text-neutral-500">Serviços Disponíveis</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {SERVICOS_GATEWAY.map((s) => (
                        <label key={s} className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs text-neutral-300">
                          <input
                            type="checkbox"
                            checked={novoGatewayDraft.servicos.includes(s)}
                            onChange={() => setNovoGatewayDraft((f) => ({ ...f, servicos: f.servicos.includes(s) ? f.servicos.filter((x) => x !== s) : [...f.servicos, s] }))}
                            className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
                          />
                          {s}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="sm:col-span-2 flex gap-2">
                    <Button type="button" size="sm" onClick={adicionarGatewayDraft} disabled={!novoGatewayDraft.nome.trim() || !novoGatewayDraft.fornecedor}>Adicionar Gateway</Button>
                    <Button type="button" variant="secondary" size="sm" onClick={() => setGatewayDraftAberto(false)}>Cancelar</Button>
                  </div>
                </div>
              )}

              <div className="mt-4 overflow-hidden rounded-xl border border-neutral-800">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-neutral-800 bg-neutral-950 text-xs uppercase tracking-[0.15em] text-neutral-500">
                    <tr><th className="px-3 py-2.5">Nome</th><th className="px-3 py-2.5">Fornecedor</th><th className="px-3 py-2.5">Ambiente</th><th className="px-3 py-2.5">Status</th><th className="px-3 py-2.5 text-right">Ações</th></tr>
                  </thead>
                  <tbody>
                    {form.gatewaysDraft.length === 0 ? (
                      <tr><td colSpan={5} className="px-3 py-8 text-center text-neutral-500">Nenhum gateway cadastrado ainda.</td></tr>
                    ) : form.gatewaysDraft.map((g) => (
                      <tr key={g.tempId} className="border-b border-neutral-800 last:border-0">
                        <td className="px-3 py-2.5 font-semibold text-white">
                          {g.nome}
                          {g.idReal && <span className="ml-2 rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-neutral-400" title="Já cadastrado — credenciais guardadas; troque-as em Pagamentos">salvo</span>}
                        </td>
                        <td className="px-3 py-2.5 text-neutral-400">{catalogoGateways.find((p) => p.code === g.fornecedor)?.nome ?? g.fornecedor}</td>
                        <td className="px-3 py-2.5 text-neutral-400">{g.ambiente}</td>
                        <td className="px-3 py-2.5"><StatusIntegracaoBadge status={g.testado} /></td>
                        <td className="px-3 py-2.5">
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => void testarGatewayDraft(g.tempId)} className="text-xs font-semibold text-blue-400 hover:underline">Testar</button>
                            <button type="button" onClick={() => removerGatewayDraft(g.tempId)} className="text-xs font-semibold text-red-400 hover:underline">Remover</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
              <p className="text-sm font-semibold text-white">Roteamento por Operação</p>
              <p className="mt-1 text-xs text-neutral-500">Decide qual gateway (dos cadastrados acima) processa cada operação financeira desta franquia.</p>
              {form.gatewaysDraft.length === 0 && (
                <div className="mt-3 rounded-lg border border-amber-800/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300">
                  Cadastre pelo menos um gateway acima antes de configurar o roteamento.
                </div>
              )}
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {OPERACOES_FINANCEIRAS.map((op) => (
                  <div key={op.key}>
                    <label className="mb-1.5 block text-sm font-medium text-neutral-400">{op.label}</label>
                    <Select value={form.roteamentoDraft[op.key] ?? "NENHUM"} onValueChange={(v) => updateRoteamentoDraft(op.key, v === "NENHUM" ? null : v)}>
                      <SelectTrigger><SelectValue placeholder="Selecionar Gateway" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NENHUM">Nenhum gateway selecionado</SelectItem>
                        {form.gatewaysDraft.map((g) => <SelectItem key={g.tempId} value={g.tempId}>{g.nome} ({g.fornecedor})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeStep === 8 && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
              <p className="text-sm font-semibold text-white">Aplicar Modelo</p>
              <p className="mt-1 text-xs text-neutral-500">Aplique um modelo pronto de acesso e ajuste manualmente o que precisar em seguida.</p>
              <div className="mt-3 flex flex-wrap gap-3">
                {(Object.keys(PRESET_LABEL) as PresetModelo[]).map((modelo) => (
                  <button
                    key={modelo}
                    type="button"
                    onClick={() => aplicarModelo(modelo)}
                    className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                      form.presetAtivo === modelo ? "border-blue-500 bg-blue-500/10 text-white" : "border-neutral-700 bg-neutral-950 text-neutral-300 hover:border-neutral-600"
                    }`}
                  >
                    {PRESET_LABEL[modelo]}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-neutral-500">{PRESET_DESCRICAO[form.presetAtivo]}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-3 text-sm text-neutral-400">
              <span>
                Módulos <span className="font-semibold text-neutral-200">{totalModulosHabilitados}/{MODULOS_LIBERAVEIS.length}</span>
                <span className="mx-2 text-neutral-700">·</span>
                Subpáginas <span className="font-semibold text-neutral-200">{totalSubpaginas.habilitadas}/{totalSubpaginas.total}</span>
              </span>
              <div className="flex flex-wrap gap-4">
                <button type="button" onClick={() => marcarTodosModulos(true)} className="text-xs font-semibold text-blue-400 hover:underline">Marcar todos</button>
                <button type="button" onClick={() => marcarTodosModulos(false)} className="text-xs font-semibold text-blue-400 hover:underline">Desmarcar todos</button>
                <button type="button" onClick={() => setModulosExpandidos(new Set(MODULOS_PERMISSOES.map((m) => m.id)))} className="text-xs font-semibold text-blue-400 hover:underline">Expandir todos</button>
                <button type="button" onClick={() => setModulosExpandidos(new Set())} className="text-xs font-semibold text-blue-400 hover:underline">Recolher todos</button>
              </div>
            </div>

            <div className="space-y-2">
              {MODULOS_PERMISSOES.map((mod) => {
                const { selecionados, total } = contarSelecionadosModulo(mod.id);
                const expandido = modulosExpandidos.has(mod.id);
                const travado = !!mod.exclusivoMatriz;
                return (
                  <div key={mod.id} className={travado ? "overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 opacity-60" : "overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900"}>
                    <div className="flex items-center gap-3 px-4 py-3">
                      <input
                        type="checkbox"
                        disabled={travado}
                        title={travado ? "Administra a rede — exclusivo da Matriz, não é liberável para franquias" : undefined}
                        checked={!travado && total > 0 && selecionados === total}
                        ref={(el) => { if (el) el.indeterminate = selecionados > 0 && selecionados < total; }}
                        onChange={(event) => toggleModulo(mod.id, event.target.checked)}
                        className="h-4 w-4 shrink-0 rounded border-neutral-700 bg-neutral-800"
                      />
                      <button type="button" onClick={() => toggleExpandidoModulo(mod.id)} className="flex flex-1 items-center justify-between gap-2 text-left">
                        <span className="text-sm font-semibold text-white">
                          {mod.label}
                          {travado && <span className="ml-2 rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-neutral-400">Exclusivo da Matriz</span>}
                        </span>
                        <span className="flex items-center gap-2 text-xs text-neutral-500">
                          {selecionados}/{total}
                          <ChevronDown size={14} className={`transition-transform duration-200 ${expandido ? "rotate-180" : ""}`} />
                        </span>
                      </button>
                    </div>
                    {expandido && (
                      <div className="grid gap-2 border-t border-neutral-800 bg-neutral-950 p-4 sm:grid-cols-2">
                        {mod.itens.map((item) => (
                          <label key={item} className="flex items-center gap-2.5 text-sm text-neutral-300">
                            <input
                              type="checkbox"
                              checked={!travado && !!form.modulosPermissoes[mod.id]?.itens[item]}
                              disabled={travado}
                              onChange={(event) => toggleItemModulo(mod.id, item, event.target.checked)}
                              className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
                            />
                            {item}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
              <p className="text-sm font-semibold text-white">Permissões Administrativas</p>
              <p className="mt-1 text-xs text-neutral-500">Ações de gestão que o administrador desta franquia poderá executar, independentemente dos módulos liberados acima.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {PERMISSOES_ADMINISTRATIVAS.map((permissao) => (
                  <label key={permissao} className="flex items-center gap-3 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm">
                    <input
                      type="checkbox"
                      checked={!!form.permissoesAdministrativas[permissao]}
                      onChange={(event) => togglePermissaoAdmin(permissao, event.target.checked)}
                      className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
                    />
                    {permissao}
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeStep === 9 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Nome do Aplicativo" value={form.whiteLabelAppName} onChange={(event) => handleChange("whiteLabelAppName", event.target.value)} />
            <Input label="Logo (URL)" value={form.whiteLabelLogo} onChange={(event) => handleChange("whiteLabelLogo", event.target.value)} />
            <Input label="Ícone (URL)" value={form.whiteLabelIcon} onChange={(event) => handleChange("whiteLabelIcon", event.target.value)} />
            <Input label="Splash Screen (URL)" value={form.whiteLabelSplash} onChange={(event) => handleChange("whiteLabelSplash", event.target.value)} />
            <Input label="Cor Primária" type="color" value={form.whiteLabelPrimaryColor} onChange={(event) => handleChange("whiteLabelPrimaryColor", event.target.value)} />
            <Input label="Cor Secundária" type="color" value={form.whiteLabelSecondaryColor} onChange={(event) => handleChange("whiteLabelSecondaryColor", event.target.value)} />
          </div>
        )}

        {activeStep === 10 && modoEdicao && (
          <div className="space-y-3">
            <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4 text-sm text-neutral-400">
              Os administradores da franquia são gerenciados na aba <strong className="text-white">Usuários</strong> dos Detalhes da franquia.
              Para passar a franquia para outro dono (bloqueando o acesso do atual), use <strong className="text-white">Transferir franquia</strong>.
            </div>
            {(original?.administradores ?? []).length === 0 ? (
              <p className="text-sm text-neutral-500">Nenhum administrador cadastrado.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {original!.administradores.map((u) => (
                  <div key={u.id} className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
                    <p className="font-semibold text-white">{u.name}</p>
                    <p className="text-sm text-neutral-400">{u.email}</p>
                    <p className="text-xs text-neutral-500">{u.role} · {u.status}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeStep === 10 && !modoEdicao && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Nome" value={form.adminNome} onChange={(event) => handleChange("adminNome", event.target.value)} required />
            <Input label="E-mail (usado para login)" type="email" value={form.adminEmail} onChange={(event) => handleChange("adminEmail", event.target.value)} required />
            <Input label="Telefone" value={form.adminTelefone} onChange={(event) => handleTelefone("adminTelefone", event.target.value)} placeholder="(17) 98806-3384" required />
            <div />
            <Input
              label="Senha temporária"
              type="password"
              value={form.adminSenha}
              onChange={(event) => handleChange("adminSenha", event.target.value)}
              placeholder="Mín. 8 caracteres, maiúscula, minúscula, número e símbolo"
              required
            />
            <Input
              label="Confirmar senha"
              type="password"
              value={form.adminConfirmarSenha}
              onChange={(event) => handleChange("adminConfirmarSenha", event.target.value)}
              error={form.adminConfirmarSenha && form.adminConfirmarSenha !== form.adminSenha ? "As senhas não coincidem." : undefined}
              required
            />
          </div>
        )}

        {activeStep === 11 && (
          <div className="grid gap-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="border-neutral-800 bg-neutral-950">
                <CardHeader>
                  <CardTitle>Dados Empresariais</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-neutral-400">{form.razaoSocial} · {form.nomeFantasia}</p>
                  <p className="mt-2 text-sm text-neutral-400">CNPJ: {form.cnpj}</p>
                </CardContent>
              </Card>
              <Card className="border-neutral-800 bg-neutral-950">
                <CardHeader>
                  <CardTitle>Contrato Comercial</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-neutral-400">Setup: R$ {form.valorSetup}</p>
                  <p className="text-sm text-neutral-400">Mensalidade: R$ {form.valorMensalidade}</p>
                  <p className="text-sm text-neutral-400">Royalties: {form.percentualRoyalties}%</p>
                </CardContent>
              </Card>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="border-neutral-800 bg-neutral-950">
                <CardHeader>
                  <CardTitle className="flex items-center gap-1.5">
                    Modelo Operacional
                    <GlobalHelp helpKey="franquias.modelo_operacional" />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-neutral-400">{form.modelosOperacao.join(", ") || "—"}</p>
                  {form.modeloPrincipal && <p className="mt-1 text-xs text-neutral-500">Principal: {form.modeloPrincipal}</p>}
                </CardContent>
              </Card>
              <Card className="border-neutral-800 bg-neutral-950">
                <CardHeader>
                  <CardTitle>Administrador</CardTitle>
                </CardHeader>
                <CardContent>
                  {modoEdicao ? (
                    (original?.administradores ?? []).map((u) => (
                      <p key={u.id} className="text-sm text-neutral-400">{u.name} · {u.email}</p>
                    ))
                  ) : (
                    <>
                      <p className="text-sm text-neutral-400">{form.adminNome}</p>
                      <p className="text-sm text-neutral-400">{form.adminEmail}</p>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
            <Card className="border-neutral-800 bg-neutral-950">
              <CardHeader>
                <CardTitle>Módulos & Permissões</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm text-neutral-400">
                  Modelo aplicado: <span className="font-semibold text-white">{PRESET_LABEL[form.presetAtivo]}</span>
                </p>
                <p className="text-sm text-neutral-400">
                  {totalModulosHabilitados} de {MODULOS_LIBERAVEIS.length} módulos habilitados
                </p>
                <p className="text-sm text-neutral-400">
                  {Object.values(form.permissoesAdministrativas).filter(Boolean).length} de {PERMISSOES_ADMINISTRATIVAS.length} permissões administrativas concedidas
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {erroEnvio && (
          <div className="rounded-xl border border-red-800/40 bg-red-950/20 p-4 text-sm text-red-300">
            {erroEnvio}
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
          <div className="flex flex-wrap gap-3">
            {modoEdicao ? (
              <Button type="button" size="sm" onClick={() => void salvarEdicao()} disabled={enviando}>
                {enviando ? (<><Loader2 size={14} className="animate-spin" /> Salvando...</>) : "Salvar alterações"}
              </Button>
            ) : (
              <>
                <Button type="button" variant="secondary" size="sm" onClick={saveDraft}>Salvar rascunho</Button>
                <Button type="button" variant="ghost" size="sm" onClick={restoreDraft} disabled={!draftFound}>Recuperar rascunho</Button>
                {saved && <span className="text-sm text-emerald-400 flex items-center gap-2"><CheckCircle size={16} /> Rascunho salvo</span>}
              </>
            )}
          </div>
          <div className="flex gap-3">
            {activeStep > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setActiveStep((step) => step - 1)} disabled={enviando}>Voltar</Button>
            )}
            {(!modoEdicao || activeStep < STEPS.length - 1) && (
              <Button type="submit" size="sm" disabled={!(modoEdicao ? etapaValida(activeStep) : canAdvance) || enviando}>
                {enviando && !modoEdicao ? (<><Loader2 size={14} className="animate-spin" /> Criando franquia...</>) : activeStep === STEPS.length - 1 ? "Ativar Franquia" : "Avançar"}
              </Button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

export default CadastroFranquia;
