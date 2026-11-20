import React, { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRightLeft, Loader2, Pencil, Save, Store } from "lucide-react";
import { TransferirFranquiaDialog } from "../components/FranquiaDialogs";
import ProntidaoAppCard from "../../../components/ProntidaoAppCard";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../components/ui/tabs";
import { Checkbox } from "../../../components/ui/checkbox";
import { fmtBRL, fmtDateTime } from "../../../lib/utils";
import {
  getTenant, updateTenant, updateTenantBranding, activateTenant, suspendTenant, blockTenant,
  listTenantUsers, createFranchiseAdmin,
} from "../../../services/franchisees.service";
import type { Tenant, TenantStatus, AdminUser } from "../../../services/franchisees.service";
import { getRoyaltyConfig, configurarRoyalty, getFinancialSummary, getDashboardFranqueado } from "../../../services/franchisees.service";
import type { FranchiseeRoyalty, FranchiseeStats } from "../../../services/franchisees.service";
import AuditoriaConsolidada from "../../../components/auditoria/AuditoriaConsolidada";
import GlobalHelp from "../../../components/help/GlobalHelp";
import PermissoesTree from "../../../components/PermissoesTree";
import { permissoesVazias, PermissoesState } from "../../../lib/modulosPermissao";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { recarregarOperacoesAguardando } from "../../../hooks/useOperacoesAguardando";

const STATUS_VARIANT: Record<TenantStatus, "success" | "warning" | "destructive" | "outline" | "secondary"> = {
  ATIVO: "success",
  PENDENTE: "warning",
  EM_ANALISE: "warning",
  SUSPENSO: "destructive",
  BLOQUEADO: "outline",
  ENCERRADO: "secondary",
};

const STATUS_LABEL: Record<TenantStatus, string> = {
  ATIVO: "Ativa",
  PENDENTE: "Pendente",
  EM_ANALISE: "Em Análise",
  SUSPENSO: "Suspensa",
  BLOQUEADO: "Bloqueada",
  ENCERRADO: "Encerrada",
};

const TIPO_LABEL: Record<Tenant["tenantType"], string> = {
  PROPRIA: "Unidade Própria",
  FRANQUIA: "Franquia",
  WHITE_LABEL: "White Label",
};

// Mesmo vocabulário de Corrida.PagamentoMetodo (backend/src/corridas/entities/
// corrida.entity.ts) — não um enum novo. Sem restrição salva = null no
// backend (todos liberados), mesma filosofia de enabledModules ausente.
const METODOS_PAGAMENTO: { value: string; label: string }[] = [
  { value: "DINHEIRO", label: "Dinheiro" },
  { value: "PIX", label: "Pix" },
  { value: "CARTAO_CREDITO", label: "Cartão de Crédito" },
  { value: "CARTAO_DEBITO", label: "Cartão de Débito" },
  { value: "CARTEIRA_DIGITAL", label: "Carteira Digital" },
];

const DetalhesFranquia: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [searchParams] = useSearchParams();
  const abaInicial = searchParams.get("tab") ?? "royalty";

  const [franquia, setFranquia] = useState<Tenant | null>(null);
  const [naoEncontrada, setNaoEncontrada] = useState(false);
  const [processando, setProcessando] = useState(false);
  const [erroAcao, setErroAcao] = useState<string | null>(null);

  // "Configurar como esta franquia" — seleciona a franquia na barra de
  // Visualização da Rede e abre o módulo pedido já escopado nela.
  const configurarComoFranquia = (rota: string) => {
    if (!franquia) return;
    rede.setFranquiaId(franquia.id);
    navigate(rota);
  };

  const [royalty, setRoyalty] = useState<FranchiseeRoyalty | null>(null);
  const [royaltyForm, setRoyaltyForm] = useState<{ royaltyType: "PERCENTUAL" | "FIXED" | "HYBRID"; percentual: string; fixedAmount: string }>({ royaltyType: "PERCENTUAL", percentual: "", fixedAmount: "" });
  const [salvandoRoyalty, setSalvandoRoyalty] = useState(false);

  const [dashboard, setDashboard] = useState<FranchiseeStats | null>(null);
  const [financeiro, setFinanceiro] = useState<Awaited<ReturnType<typeof getFinancialSummary>> | null>(null);

  const [usuarios, setUsuarios] = useState<AdminUser[]>([]);
  const [novoAdmin, setNovoAdmin] = useState({ name: "", email: "", phone: "", password: "" });
  const [criandoAdmin, setCriandoAdmin] = useState(false);

  const [brandingForm, setBrandingForm] = useState({ appName: "", logoUrl: "", primaryColor: "#0055FF", secondaryColor: "#111111" });
  const [salvandoBranding, setSalvandoBranding] = useState(false);

  const [modulosForm, setModulosForm] = useState<PermissoesState>(permissoesVazias());
  const [salvandoModulos, setSalvandoModulos] = useState(false);

  const [pagamentoForm, setPagamentoForm] = useState<string[]>(METODOS_PAGAMENTO.map((m) => m.value));
  const [salvandoPagamento, setSalvandoPagamento] = useState(false);

  const [transferindo, setTransferindo] = useState(false);
  const [avisoSalvo, setAvisoSalvo] = useState(() => searchParams.get("salvo") === "1");

  const { loading: carregando } = useCarregamento(async () => {
    if (!id) return;
    const tenantId = id;
    setNaoEncontrada(false);
    try {
      const t = await getTenant(tenantId);
      setFranquia(t);
      setModulosForm({ ...permissoesVazias(), ...(t.enabledModules ?? {}) });
      setPagamentoForm(t.enabledPaymentMethods ?? METODOS_PAGAMENTO.map((m) => m.value));
      setBrandingForm({
        appName: t.appName ?? "",
        logoUrl: t.logoUrl ?? "",
        primaryColor: t.primaryColor ?? "#0055FF",
        secondaryColor: t.secondaryColor ?? "#111111",
      });

      const [royaltyCfg, users] = await Promise.all([
        getRoyaltyConfig(tenantId),
        listTenantUsers(tenantId).catch(() => []),
      ]);
      setRoyalty(royaltyCfg);
      if (royaltyCfg) {
        setRoyaltyForm({
          royaltyType: royaltyCfg.royaltyType as "PERCENTUAL" | "FIXED" | "HYBRID",
          percentual: royaltyCfg.percentual ? String(royaltyCfg.percentual) : "",
          fixedAmount: royaltyCfg.fixedAmount ? String(royaltyCfg.fixedAmount) : "",
        });
      }
      setUsuarios(users);

      const [dash, fin] = await Promise.all([
        getDashboardFranqueado(tenantId).catch(() => null),
        getFinancialSummary(tenantId).catch(() => null),
      ]);
      setDashboard(dash);
      setFinanceiro(fin);
    } catch (err: any) {
      if (err?.response?.status === 404) setNaoEncontrada(true);
    }
  }, [id]);

  const alterarStatus = async (acao: "ativar" | "suspender" | "bloquear") => {
    if (!franquia) return;
    let reason = "";
    if (acao !== "ativar") {
      const input = window.prompt(acao === "suspender" ? "Motivo da suspensão:" : "Motivo do bloqueio:");
      if (input === null || input.trim() === "") return;
      reason = input.trim();
    }
    setProcessando(true);
    setErroAcao(null);
    try {
      const atualizada =
        acao === "ativar" ? await activateTenant(franquia.id) :
        acao === "suspender" ? await suspendTenant(franquia.id, reason) :
        await blockTenant(franquia.id, reason);
      setFranquia(atualizada);
      void recarregarOperacoesAguardando(); // alerta do botão Franquias da Sidebar (Pendente/Em análise)
    } catch (err: any) {
      setErroAcao(err?.response?.data?.message ?? `Não foi possível ${acao} a franquia.`);
    } finally {
      setProcessando(false);
    }
  };

  const salvarRoyalty = async () => {
    if (!franquia) return;
    setSalvandoRoyalty(true);
    try {
      const atualizado = await configurarRoyalty(franquia.id, {
        royaltyType: royaltyForm.royaltyType,
        percentual: royaltyForm.percentual ? Number(royaltyForm.percentual) : undefined,
        fixedAmount: royaltyForm.fixedAmount ? Number(royaltyForm.fixedAmount) : undefined,
        active: true,
      });
      setRoyalty(atualizado);
    } finally {
      setSalvandoRoyalty(false);
    }
  };

  const salvarBranding = async () => {
    if (!franquia) return;
    setSalvandoBranding(true);
    try {
      // Caminho auditado (RN-WL-005) — mesmo do painel da franquia, só com a
      // Matriz escolhendo o tenant alvo.
      await updateTenantBranding(franquia.id, {
        appName: brandingForm.appName,
        logoUrl: brandingForm.logoUrl,
        primaryColor: brandingForm.primaryColor,
        secondaryColor: brandingForm.secondaryColor,
      });
      const atualizada = await getTenant(franquia.id);
      setFranquia(atualizada);
    } finally {
      setSalvandoBranding(false);
    }
  };

  const salvarModulos = async () => {
    if (!franquia) return;
    setSalvandoModulos(true);
    try {
      const atualizada = await updateTenant(franquia.id, { enabledModules: modulosForm });
      setFranquia(atualizada);
    } finally {
      setSalvandoModulos(false);
    }
  };

  const salvarPagamento = async () => {
    if (!franquia) return;
    setSalvandoPagamento(true);
    try {
      const atualizada = await updateTenant(franquia.id, { enabledPaymentMethods: pagamentoForm });
      setFranquia(atualizada);
    } finally {
      setSalvandoPagamento(false);
    }
  };

  const criarAdmin = async () => {
    if (!franquia || !novoAdmin.name || !novoAdmin.email || !novoAdmin.password) return;
    setCriandoAdmin(true);
    try {
      const criado = await createFranchiseAdmin({ ...novoAdmin, tenantId: franquia.id });
      setUsuarios((prev) => [criado, ...prev]);
      setNovoAdmin({ name: "", email: "", phone: "", password: "" });
    } finally {
      setCriandoAdmin(false);
    }
  };

  if (carregando) {
    return (
      <div className="flex items-center justify-center gap-2 px-6 py-24 text-neutral-400">
        <Loader2 size={18} className="animate-spin" /> Carregando franquia...
      </div>
    );
  }

  if (naoEncontrada || !franquia) {
    return (
      <div className="px-6 pb-6 pt-2 text-white">
        <Button variant="secondary" size="sm" onClick={() => navigate("/franquias")}>Voltar</Button>
        <div className="mt-4 rounded-2xl border border-red-700 bg-red-950/30 p-6">
          <h1 className="text-2xl font-bold">Franquia não encontrada</h1>
          <p className="mt-3 text-neutral-400">Verifique o link ou retorne para a lista de franquias.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 pb-6 pt-2 text-white space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Button variant="secondary" size="sm" onClick={() => navigate("/franquias")}>
            <ArrowLeft size={16} /> Voltar
          </Button>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: "#3C82FF1A", color: "#3C82FF", boxShadow: "0 0 16px #3C82FF33" }}>
            <Store size={20} />
          </span>
          <div className="space-y-1 text-center sm:text-left">
            <p className="text-sm uppercase tracking-[0.24em] text-neutral-400">Detalhes da Franquia</p>
            <h1 className="text-2xl font-bold">{franquia.name}</h1>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" size="sm" onClick={() => navigate(`/franquias/${franquia.id}/editar`)}>
            <Pencil size={14} /> Editar franquia
          </Button>
          {franquia.status !== "ENCERRADO" && (
            <Button variant="secondary" size="sm" onClick={() => setTransferindo(true)}>
              <ArrowRightLeft size={14} /> Transferir franquia
            </Button>
          )}
          {franquia.status !== "ATIVO" && (
            <Button variant="default" size="sm" disabled={processando} onClick={() => void alterarStatus("ativar")}>Ativar</Button>
          )}
          {franquia.status === "ATIVO" && (
            <Button variant="outline" size="sm" disabled={processando} onClick={() => void alterarStatus("suspender")}>Suspender</Button>
          )}
          {franquia.status !== "BLOQUEADO" && (
            <Button variant="destructive" size="sm" disabled={processando} onClick={() => void alterarStatus("bloquear")}>Bloquear</Button>
          )}
        </div>
      </div>

      {avisoSalvo && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          Alterações da franquia salvas.
          <button type="button" className="text-xs font-semibold text-emerald-200 hover:underline" onClick={() => setAvisoSalvo(false)}>Fechar</button>
        </div>
      )}

      {erroAcao && (
        <div className="rounded-xl border border-red-800/40 bg-red-950/20 p-4 text-sm text-red-300">
          {erroAcao}
        </div>
      )}

      {franquia.status !== "ATIVO" && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4">
          <p className="text-sm font-semibold text-white">Preparar a operação para ativação</p>
          <p className="mt-1 text-xs text-neutral-400">
            A franquia precisa de pelo menos uma categoria de corrida ativa (com preço) para ser ativada.
            A franquia configura isso pelo próprio painel; a Matriz pode fazer por acesso administrativo — o
            botão abaixo abre o módulo Categorias já escopado nesta franquia.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => configurarComoFranquia("/categorias")}>Configurar Categorias &amp; Tarifas</Button>
          </div>
        </div>
      )}

      {/* RN-036 — o que o app exige desta cidade (passageiro × motorista). */}
      <ProntidaoAppCard
        key={`${franquia.id}-${franquia.status}`}
        tenantId={franquia.id}
        contexto="matriz"
        onIr={(rota) => (rota.startsWith("/franquias/") ? navigate(rota) : configurarComoFranquia(rota))}
      />

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card className="relative overflow-hidden border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" style={{ boxShadow: "0 16px 40px -28px #3C82FF55" }}>
          <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: "linear-gradient(90deg, transparent, #3C82FF, transparent)" }} />
          <span className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-15 blur-3xl" style={{ background: "#3C82FF" }} />
          <CardHeader className="relative">
            <CardTitle>Visão Geral</CardTitle>
            <CardDescription>Dados cadastrais e identidade da operação.</CardDescription>
          </CardHeader>
          <CardContent className="relative grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-sm text-neutral-400">Status</p>
              <Badge variant={STATUS_VARIANT[franquia.status]}>{STATUS_LABEL[franquia.status]}</Badge>
              {franquia.suspensionReason && <p className="text-xs text-neutral-500">Motivo: {franquia.suspensionReason}</p>}
            </div>
            <div className="space-y-2">
              <p className="text-sm text-neutral-400">Tipo</p>
              <p>{TIPO_LABEL[franquia.tenantType]}</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-neutral-400">Cidade / Estado</p>
              <p>{franquia.city ?? "—"} / {franquia.state ?? "—"}</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-neutral-400">Cadastrada em</p>
              <p>{fmtDateTime(franquia.createdAt)}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950" style={{ boxShadow: "0 16px 40px -28px #3C82FF55" }}>
          <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: "linear-gradient(90deg, transparent, #3C82FF, transparent)" }} />
          <span className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-[0.12] blur-3xl" style={{ background: "#3C82FF" }} />
          <CardHeader className="relative">
            <CardTitle>Contato</CardTitle>
          </CardHeader>
          <CardContent className="relative space-y-4">
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-[0.24em] text-neutral-400">Empresa</p>
              {franquia.legalName && <p className="font-semibold">{franquia.legalName}</p>}
              <p className={franquia.legalName ? "text-sm text-neutral-300" : "font-semibold"}>{franquia.document || "Documento não informado"}</p>
              <p className="text-sm text-neutral-400">{franquia.contactEmail}</p>
              <p className="text-sm text-neutral-400">{franquia.contactPhone || "—"}</p>
              <p className="text-sm text-neutral-400">
                {franquia.address
                  ? [`${franquia.address}${franquia.addressNumber ? `, ${franquia.addressNumber}` : ""}`, franquia.neighborhood, franquia.zipCode].filter(Boolean).join(" · ")
                  : "Endereço não informado"}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-[0.24em] text-neutral-400">Responsável legal</p>
              <p className="font-semibold">{franquia.legalRepName || "Não informado"}</p>
              {franquia.legalRepCpf && <p className="text-sm text-neutral-400">CPF {franquia.legalRepCpf}</p>}
              {franquia.legalRepEmail && <p className="text-sm text-neutral-400">{franquia.legalRepEmail}</p>}
              {franquia.legalRepPhone && <p className="text-sm text-neutral-400">{franquia.legalRepPhone}</p>}
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue={abaInicial}>
        <TabsList>
          <TabsTrigger value="royalty">Royalty & Financeiro</TabsTrigger>
          <TabsTrigger value="modulos">Módulos</TabsTrigger>
          <TabsTrigger value="pagamento">Pagamento</TabsTrigger>
          <TabsTrigger value="whitelabel">White Label</TabsTrigger>
          <TabsTrigger value="usuarios">Usuários</TabsTrigger>
          <TabsTrigger value="auditoria">Auditoria</TabsTrigger>
        </TabsList>

        <TabsContent value="royalty">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  Configuração de Royalty
                  <GlobalHelp helpKey="franquias.royalties" />
                </CardTitle>
                <CardDescription>Percentual/valor fixo repassado à Matriz — RN-MON-004.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Select value={royaltyForm.royaltyType} onValueChange={(v) => setRoyaltyForm((f) => ({ ...f, royaltyType: v as any }))}>
                  <SelectTrigger label="Tipo de Royalty"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PERCENTUAL">Percentual sobre faturamento</SelectItem>
                    <SelectItem value="FIXED">Valor fixo mensal</SelectItem>
                    <SelectItem value="HYBRID">Híbrido (percentual + fixo)</SelectItem>
                  </SelectContent>
                </Select>
                {(royaltyForm.royaltyType === "PERCENTUAL" || royaltyForm.royaltyType === "HYBRID") && (
                  <Input label="Percentual (%)" type="number" value={royaltyForm.percentual} onChange={(e) => setRoyaltyForm((f) => ({ ...f, percentual: e.target.value }))} />
                )}
                {(royaltyForm.royaltyType === "FIXED" || royaltyForm.royaltyType === "HYBRID") && (
                  <Input label="Valor fixo (R$)" type="number" value={royaltyForm.fixedAmount} onChange={(e) => setRoyaltyForm((f) => ({ ...f, fixedAmount: e.target.value }))} />
                )}
                <Button size="sm" onClick={() => void salvarRoyalty()} disabled={salvandoRoyalty}>
                  <Save size={14} /> {salvandoRoyalty ? "Salvando..." : "Salvar configuração"}
                </Button>
                {!royalty && <p className="text-xs text-neutral-500">Nenhuma configuração de royalty ativa ainda para esta franquia.</p>}
              </CardContent>
            </Card>

            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Indicadores</CardTitle>
                <CardDescription>Calculados em tempo real a partir das corridas finalizadas.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-neutral-300">
                {dashboard ? (
                  <>
                    <p>Corridas totais: <span className="font-semibold text-white">{dashboard.totalCorridas}</span></p>
                    <p>Corridas hoje: <span className="font-semibold text-white">{dashboard.corridasHoje}</span></p>
                    <p>Faturamento total: <span className="font-semibold text-white">{fmtBRL(dashboard.faturamento)}</span></p>
                    <p>Faturamento hoje: <span className="font-semibold text-white">{fmtBRL(dashboard.faturamentoHoje)}</span></p>
                    <p>Royalty estimado: <span className="font-semibold text-white">{fmtBRL(dashboard.royaltyEstimado)}</span></p>
                    <p>Motoristas ativos: <span className="font-semibold text-white">{dashboard.motoristasAtivos}</span></p>
                    <p>Avaliação média: <span className="font-semibold text-white">{dashboard.avaliacaoMedia != null ? Number(dashboard.avaliacaoMedia).toFixed(2) : "Sem avaliações"}</span></p>
                  </>
                ) : (
                  <p className="text-neutral-500">Sem dados suficientes ainda.</p>
                )}
                {financeiro && (
                  <div className="mt-3 border-t border-neutral-800 pt-3">
                    <p className="text-xs uppercase tracking-[0.15em] text-neutral-500 mb-1">Fechamento do mês {financeiro.month}/{financeiro.year}</p>
                    <p>Receita bruta: <span className="font-semibold text-white">{fmtBRL(financeiro.receitaBruta)}</span></p>
                    <p>Pago a motoristas: <span className="font-semibold text-white">{fmtBRL(financeiro.pagoMotoristas)}</span></p>
                    <p>Receita líquida: <span className="font-semibold text-white">{fmtBRL(financeiro.receitaLiquida)}</span></p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="modulos">
          <Card className="border-neutral-800">
            <CardHeader>
              <CardTitle>Módulos & Permissões desta Franquia</CardTitle>
              <CardDescription>
                Habilite ou desabilite módulos e subitens específicos para esta operação. Alterações aqui têm efeito imediato no painel do franqueado — inclusive removendo ou liberando acesso a módulos já em uso.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <PermissoesTree value={modulosForm} onChange={setModulosForm} contextoFranquia />
              <Button size="sm" disabled={salvandoModulos} onClick={() => void salvarModulos()}>
                <Save size={14} /> {salvandoModulos ? "Salvando..." : "Salvar módulos"}
              </Button>
              <p className="text-xs text-neutral-500">Se nenhum módulo estiver marcado, a franquia fica sem restrição adicional (acesso equivalente a não ter passado pelo assistente de módulos).</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pagamento">
          <Card className="border-neutral-800">
            <CardHeader>
              <CardTitle>Métodos de Pagamento desta Franquia</CardTitle>
              <CardDescription>
                Define quais métodos de pagamento o passageiro pode configurar/usar nesta operação (wizard de cadastro do app e seleção na hora de pedir corrida). Nenhum marcado ao salvar = nenhum liberado; deixar sem salvar nunca = todos liberados por padrão.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                {METODOS_PAGAMENTO.map((metodo) => (
                  <label key={metodo.value} className="flex items-center gap-3 text-sm text-neutral-200">
                    <Checkbox
                      checked={pagamentoForm.includes(metodo.value)}
                      onCheckedChange={(checked) =>
                        setPagamentoForm((prev) =>
                          checked ? [...prev, metodo.value] : prev.filter((v) => v !== metodo.value)
                        )
                      }
                    />
                    {metodo.label}
                  </label>
                ))}
              </div>
              <Button size="sm" disabled={salvandoPagamento} onClick={() => void salvarPagamento()}>
                <Save size={14} /> {salvandoPagamento ? "Salvando..." : "Salvar métodos de pagamento"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="whitelabel">
          <Card className="border-neutral-800">
            <CardHeader>
              <CardTitle>Branding / White Label</CardTitle>
              <CardDescription>Campos aplicados ao app e ao painel desta operação.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Input label="Nome do Aplicativo" value={brandingForm.appName} onChange={(e) => setBrandingForm((f) => ({ ...f, appName: e.target.value }))} />
              <Input label="URL do Logo" value={brandingForm.logoUrl} onChange={(e) => setBrandingForm((f) => ({ ...f, logoUrl: e.target.value }))} />
              <Input label="Cor Primária" value={brandingForm.primaryColor} onChange={(e) => setBrandingForm((f) => ({ ...f, primaryColor: e.target.value }))} />
              <Input label="Cor Secundária" value={brandingForm.secondaryColor} onChange={(e) => setBrandingForm((f) => ({ ...f, secondaryColor: e.target.value }))} />
              <div className="sm:col-span-2">
                <Button size="sm" disabled={salvandoBranding} onClick={() => void salvarBranding()}>
                  <Save size={14} /> {salvandoBranding ? "Salvando..." : "Salvar branding"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="usuarios">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Administradores da Franquia</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {usuarios.length === 0 ? (
                  <p className="text-sm text-neutral-500">Nenhum usuário administrador cadastrado para esta franquia.</p>
                ) : (
                  usuarios.map((u) => (
                    <div key={u.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-3">
                      <p className="font-semibold text-white">{u.name}</p>
                      <p className="text-sm text-neutral-400">{u.email}</p>
                      <p className="text-xs text-neutral-500">{u.role} · {u.status}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
            <Card className="border-neutral-800">
              <CardHeader>
                <CardTitle>Criar Administrador</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input label="Nome" value={novoAdmin.name} onChange={(e) => setNovoAdmin((f) => ({ ...f, name: e.target.value }))} />
                <Input label="E-mail" type="email" value={novoAdmin.email} onChange={(e) => setNovoAdmin((f) => ({ ...f, email: e.target.value }))} />
                <Input label="Telefone" value={novoAdmin.phone} onChange={(e) => setNovoAdmin((f) => ({ ...f, phone: e.target.value }))} />
                <Input label="Senha temporária" type="password" value={novoAdmin.password} onChange={(e) => setNovoAdmin((f) => ({ ...f, password: e.target.value }))} />
                <Button size="sm" disabled={criandoAdmin} onClick={() => void criarAdmin()}>
                  {criandoAdmin ? "Criando..." : "Criar administrador"}
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="auditoria">
          <Card className="border-neutral-800">
            <CardHeader>
              <CardTitle>Histórico de Auditoria</CardTitle>
              <CardDescription>Todas as alterações registradas para este tenant, em qualquer módulo.</CardDescription>
            </CardHeader>
            <CardContent>
              <AuditoriaConsolidada
                tenantId={franquia.id}
                exportFileName={`auditoria-franquia-${franquia.id}`}
                emptyMessage="Nenhum evento de auditoria registrado ainda para esta franquia."
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <TransferirFranquiaDialog
        franquia={franquia}
        aberto={transferindo}
        onFechar={() => setTransferindo(false)}
        onTransferida={(r) => {
          setFranquia(r.tenant);
          void listTenantUsers(r.tenant.id).then(setUsuarios).catch(() => undefined);
        }}
      />
    </div>
  );
};

export default DetalhesFranquia;
