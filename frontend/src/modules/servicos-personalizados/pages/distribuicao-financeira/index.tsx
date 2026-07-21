import React, { useEffect, useMemo, useState } from "react";
import { Save, Users, Building2, Briefcase, Lock, Info, AlertTriangle, CheckCircle2, Calculator } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { useToast } from "../../../../components/ui/toast";
import { ServicosPageHeader, ServicosTopNav, SectionCard, Toggle, ServicoIcon, FranquiaGuard } from "../../components/shared";
import { servicosPersonalizadosService, Servico } from "../../../../services/servicos-personalizados-mock.service";
import { franquias, OperationModelType } from "../../../franquias/data";

/* ─────────────────────────────────────────────────────────────────────────
   Modelo operacional da franquia — carregado do cadastro da franquia.
   REGRA DE NEGÓCIO: a Matriz NÃO participa da receita dos Serviços
   Personalizados (é remunerada por royalties/licenciamento/mensalidades).
   A divisão é sempre Motorista × Franquia.
   ──────────────────────────────────────────────────────────────────────── */

interface ModeloFranquia {
  modelo: OperationModelType;
  comissaoFranquia: number;   // % da franquia (0 em Assinatura/Diária)
  valorReferencia: number;    // mensalidade/diária de referência
  origem: string | null;      // nome da franquia (quando resolvida)
}

function hash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

// Comissão padrão da franquia por modelo (config financeira definida no cadastro
// da franquia). Assinatura/Diária = 0% (motorista fica com 100%).
function comissaoPadrao(modelo: OperationModelType): number {
  if (modelo === "Percentual") return 15;
  if (modelo === "Híbrido") return 5;
  return 0;
}

function resolverModeloFranquia(tenantId: string | undefined): ModeloFranquia {
  const f = tenantId ? franquias.find((x) => x.tenantId === tenantId) : undefined;
  if (f) {
    const valorReferencia = f.modeloOperacao === "Diária" ? 25 : f.contrato.mensalidade || 0;
    return { modelo: f.modeloOperacao, comissaoFranquia: comissaoPadrao(f.modeloOperacao), valorReferencia, origem: f.nome };
  }
  // Fallback determinístico para tenants reais ainda não vinculados ao cadastro mock.
  const modelos: OperationModelType[] = ["Percentual", "Híbrido", "Assinatura", "Diária"];
  const modelo = modelos[tenantId ? hash(tenantId) % modelos.length : 0];
  return { modelo, comissaoFranquia: comissaoPadrao(modelo), valorReferencia: modelo === "Diária" ? 25 : modelo === "Assinatura" ? 450 : modelo === "Híbrido" ? 199 : 0, origem: null };
}

// Split herdado do modelo operacional (Motorista × Franquia).
function splitHerdado(m: ModeloFranquia): { motorista: number; franquia: number } {
  if (m.modelo === "Assinatura" || m.modelo === "Diária") return { motorista: 100, franquia: 0 };
  return { motorista: 100 - m.comissaoFranquia, franquia: m.comissaoFranquia };
}

const MENSAGEM_MODELO: Record<OperationModelType, string | null> = {
  Assinatura: "Motoristas que operam por assinatura ficam com 100% do valor dos serviços personalizados.",
  Diária: "Motoristas que operam por diária ficam com 100% do valor dos serviços personalizados.",
  Percentual: null,
  Híbrido: null,
};

/* ─── Persistência local do flag "herdar" (por serviço) — isolada nesta tela ── */
const KEY_HERDAR = "techdriver-sp-distrib-herdar";
function lerHerdar(servicoId: string): boolean {
  try { const map = JSON.parse(localStorage.getItem(KEY_HERDAR) || "{}"); return servicoId in map ? !!map[servicoId] : true; }
  catch { return true; }
}
function salvarHerdar(servicoId: string, valor: boolean): void {
  try { const map = JSON.parse(localStorage.getItem(KEY_HERDAR) || "{}"); map[servicoId] = valor; localStorage.setItem(KEY_HERDAR, JSON.stringify(map)); }
  catch { /* noop */ }
}

/* ─── Input numérico que permite ficar TOTALMENTE vazio (sem "0" persistente) ── */
const NumberField: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string; suffix?: string; disabled?: boolean; erro?: boolean }> = ({ value, onChange, placeholder, suffix, disabled, erro }) => (
  <div className="relative">
    <input
      type="text"
      inputMode="decimal"
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(e) => {
        const v = e.target.value.replace(/[^\d.,]/g, "").replace(",", ".");
        if (v === "" || /^\d*\.?\d*$/.test(v)) onChange(v);
      }}
      className={`w-full rounded-lg border bg-neutral-800 px-3 py-2 text-sm text-white outline-none transition focus:border-blue-500 disabled:cursor-not-allowed disabled:opacity-60 ${erro ? "border-rose-600" : "border-neutral-700"} ${suffix ? "pr-9" : ""}`}
    />
    {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-neutral-500">{suffix}</span>}
  </div>
);

/* ─── Barra de proporção Motorista × Franquia ──────────────────────────────── */
const SplitBar: React.FC<{ motorista: number; franquia: number }> = ({ motorista, franquia }) => (
  <div className="flex h-3 w-full overflow-hidden rounded-full bg-neutral-800">
    <div className="h-full bg-sky-500 transition-all" style={{ width: `${Math.max(0, Math.min(100, motorista))}%` }} />
    <div className="h-full bg-purple-500 transition-all" style={{ width: `${Math.max(0, Math.min(100, franquia))}%` }} />
  </div>
);

const MODELO_BADGE: Record<OperationModelType, string> = {
  Assinatura: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  Diária: "text-sky-300 bg-sky-500/10 border-sky-800/40",
  Percentual: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  Híbrido: "text-purple-300 bg-purple-500/10 border-purple-800/40",
};

const DistribuicaoFinanceiraPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const { toast } = useToast();

  const modeloFranquia = useMemo(() => resolverModeloFranquia(rede.tenantId), [rede.tenantId]);

  const [servicos, setServicos] = useState<Servico[]>([]);
  const [loading, setLoading] = useState(true);
  const [selId, setSelId] = useState<string>("");

  const [herdar, setHerdar] = useState(true);
  const [manualMot, setManualMot] = useState<string>("");
  const [manualFr, setManualFr] = useState<string>("");
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const [valorSimulado, setValorSimulado] = useState<string>("10");

  const carregarServico = (svc: Servico | undefined) => {
    if (!svc) { setManualMot(""); setManualFr(""); return; }
    const h = lerHerdar(svc.id);
    setHerdar(h);
    // valores manuais partem da distribuição salva (Matriz é ignorada)
    setManualMot(svc.distribuicao.motorista ? String(svc.distribuicao.motorista) : "");
    setManualFr(svc.distribuicao.franquia ? String(svc.distribuicao.franquia) : "");
    setErroSalvar(null);
  };

  useEffect(() => {
    setLoading(true);
    servicosPersonalizadosService.list(rede.tenantId).then((s) => {
      setServicos(s);
      const first = s[0];
      setSelId(first?.id ?? "");
      carregarServico(first);
    }).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rede.tenantId]);

  const selecionar = (id: string) => {
    setSelId(id);
    carregarServico(servicos.find((x) => x.id === id));
  };

  // Split efetivo exibido/salvo
  const herdado = splitHerdado(modeloFranquia);
  const motNum = herdar ? herdado.motorista : (manualMot === "" ? 0 : Number(manualMot));
  const frNum = herdar ? herdado.franquia : (manualFr === "" ? 0 : Number(manualFr));
  const somaManual = (manualMot === "" ? 0 : Number(manualMot)) + (manualFr === "" ? 0 : Number(manualFr));

  const valorSim = valorSimulado === "" ? 0 : Number(valorSimulado);
  const recebeMotorista = (valorSim * motNum) / 100;
  const recebeFranquia = (valorSim * frNum) / 100;

  const salvar = async () => {
    const svc = servicos.find((x) => x.id === selId);
    if (!svc) return;
    setErroSalvar(null);

    let motorista = herdado.motorista;
    let franquia = herdado.franquia;

    if (!herdar) {
      if (manualMot === "" || manualFr === "") { setErroSalvar("Preencha os percentuais de Motorista e Franquia."); toast({ variant: "destructive", title: "Campos obrigatórios", description: "Informe os percentuais de Motorista e Franquia." }); return; }
      const soma = Number(manualMot) + Number(manualFr);
      if (Math.round(soma) !== 100) { setErroSalvar("A soma dos percentuais deve totalizar 100%."); toast({ variant: "destructive", title: "Distribuição inválida", description: "A soma dos percentuais deve totalizar 100%." }); return; }
      motorista = Number(manualMot);
      franquia = Number(manualFr);
    }

    setSalvando(true);
    try {
      // Matriz sempre 0 — não participa da receita dos Serviços Personalizados.
      await servicosPersonalizadosService.update(
        svc.id,
        { distribuicao: { ...svc.distribuicao, motorista, franquia, matriz: 0 } },
        user?.name, "ALTERACAO_DISTRIBUICAO", `Distribuição de “${svc.nome}” — Motorista ${motorista}% / Franquia ${franquia}%${herdar ? " (herdado do modelo da franquia)" : ""}.`,
      );
      salvarHerdar(svc.id, herdar);
      setServicos((prev) => prev.map((x) => x.id === svc.id ? { ...x, distribuicao: { ...x.distribuicao, motorista, franquia, matriz: 0 } } : x));
      toast({ variant: "success", title: "Distribuição salva", description: `Motorista ${motorista}% · Franquia ${franquia}%.` });
    } catch {
      toast({ variant: "destructive", title: "Erro ao salvar", description: "Tente novamente." });
    } finally {
      setSalvando(false);
    }
  };

  const servicoSel = servicos.find((x) => x.id === selId);

  return (
    <div className="space-y-4 p-6 text-white">
      <ServicosPageHeader title="Distribuição Financeira" subtitle="A divisão segue automaticamente o modelo operacional da franquia. A Matriz não participa da receita dos serviços personalizados." />
      <ServicosTopNav />
      <RedeVisaoBar />

      <FranquiaGuard>
        {loading ? (
          <p className="py-10 text-center text-sm text-neutral-500">Carregando serviços...</p>
        ) : servicos.length === 0 ? (
          <SectionCard><p className="py-8 text-center text-sm text-neutral-400">Nenhum serviço cadastrado. Crie um serviço primeiro na aba “Serviços”.</p></SectionCard>
        ) : (
          <>
            {/* Seletor de serviço */}
            <SectionCard title="Selecione o Serviço">
              <div className="flex flex-wrap gap-2">
                {servicos.map((s) => (
                  <button key={s.id} type="button" onClick={() => selecionar(s.id)} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition ${selId === s.id ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"}`}>
                    <span style={{ color: s.cor }}><ServicoIcon name={s.icone} size={16} /></span> {s.nome}
                  </button>
                ))}
              </div>
            </SectionCard>

            {/* 1 — Modelo Operacional da Franquia (somente leitura) */}
            <SectionCard title="Modelo Operacional da Franquia" description={modeloFranquia.origem ? `Carregado do cadastro de ${modeloFranquia.origem}.` : "Definido no cadastro da franquia."}>
              <div className="flex flex-wrap items-center gap-3">
                <span className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-bold ${MODELO_BADGE[modeloFranquia.modelo]}`}>
                  <Briefcase size={15} /> {modeloFranquia.modelo}
                </span>
                {(modeloFranquia.modelo === "Percentual" || modeloFranquia.modelo === "Híbrido") && (
                  <span className="text-sm text-neutral-400">Comissão da Franquia: <strong className="text-white">{modeloFranquia.comissaoFranquia}%</strong></span>
                )}
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-800 px-2.5 py-1 text-xs text-neutral-400"><Lock size={12} /> Somente leitura</span>
              </div>
            </SectionCard>

            {/* 2 — Herdar Configuração Financeira */}
            <SectionCard title="Herdar Configuração Financeira">
              <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-3.5">
                <Toggle
                  checked={herdar}
                  onChange={(v) => { setHerdar(v); setErroSalvar(null); }}
                  label="Herdar Modelo Financeiro da Franquia"
                  description="Quando ativado, a divisão é calculada automaticamente pelo modelo operacional da franquia e a edição manual fica bloqueada."
                />
              </div>
            </SectionCard>

            {/* 3 — Resumo da Distribuição */}
            <SectionCard title="Resumo da Distribuição" description={servicoSel ? `Serviço: ${servicoSel.nome}` : undefined}>
              {MENSAGEM_MODELO[modeloFranquia.modelo] && herdar && (
                <div className="mb-3 flex items-start gap-2 rounded-lg border border-emerald-800/40 bg-emerald-500/5 p-3 text-xs text-emerald-200/90">
                  <Info size={15} className="mt-0.5 shrink-0 text-emerald-400" /> {MENSAGEM_MODELO[modeloFranquia.modelo]}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
                  <div className="flex items-center gap-2 text-sky-400"><Users size={16} /><span className="text-sm font-semibold text-white">Motorista</span></div>
                  <p className="mt-1 text-3xl font-bold text-white">{motNum}%</p>
                </div>
                <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-4">
                  <div className="flex items-center gap-2 text-purple-400"><Building2 size={16} /><span className="text-sm font-semibold text-white">Franquia</span></div>
                  <p className="mt-1 text-3xl font-bold text-white">{frNum}%</p>
                </div>
              </div>
              <div className="mt-3"><SplitBar motorista={motNum} franquia={frNum} /></div>
              <div className="mt-1.5 flex justify-between text-[11px] text-neutral-500"><span>Motorista</span><span>Franquia</span></div>
            </SectionCard>

            {/* 4 — Configuração Manual */}
            <SectionCard title="Configuração Manual" description="Disponível apenas quando “Herdar Modelo Financeiro da Franquia” está desativado.">
              {herdar ? (
                <div className="flex items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950 p-3 text-sm text-neutral-400">
                  <Lock size={15} className="text-neutral-500" /> Edição bloqueada — a distribuição está sendo herdada do modelo da franquia.
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Motorista (%)</label>
                      <NumberField value={manualMot} onChange={(v) => { setManualMot(v); setErroSalvar(null); }} placeholder="Ex: 85" suffix="%" erro={!!erroSalvar && manualMot === ""} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Franquia (%)</label>
                      <NumberField value={manualFr} onChange={(v) => { setManualFr(v); setErroSalvar(null); }} placeholder="Ex: 15" suffix="%" erro={!!erroSalvar && manualFr === ""} />
                    </div>
                  </div>
                  <div className={`mt-3 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm ${Math.round(somaManual) === 100 ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-200" : "border-amber-800/40 bg-amber-500/10 text-amber-200"}`}>
                    {Math.round(somaManual) === 100 ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                    Soma atual: <strong>{somaManual || 0}%</strong> {Math.round(somaManual) === 100 ? "— válida." : "— deve totalizar 100%."}
                  </div>
                  {erroSalvar && <p className="mt-2 text-sm text-rose-400">{erroSalvar}</p>}
                </>
              )}
            </SectionCard>

            {/* 5 — Simulação Financeira */}
            <SectionCard title="Simulação de Distribuição" description="Veja quanto cada parte recebe conforme o modelo ativo.">
              <div className="grid gap-4 sm:grid-cols-[220px_1fr] sm:items-center">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Valor do Serviço (R$)</label>
                  <NumberField value={valorSimulado} onChange={setValorSimulado} placeholder="Ex: 10" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-sky-800/40 bg-sky-500/5 p-4">
                    <div className="flex items-center gap-2 text-sky-300"><Users size={15} /><span className="text-sm font-semibold">Motorista recebe</span></div>
                    <p className="mt-1 text-2xl font-bold text-white">{fmtBRL(recebeMotorista)}</p>
                    <p className="text-xs text-neutral-500">{motNum}% do valor</p>
                  </div>
                  <div className="rounded-lg border border-purple-800/40 bg-purple-500/5 p-4">
                    <div className="flex items-center gap-2 text-purple-300"><Building2 size={15} /><span className="text-sm font-semibold">Franquia recebe</span></div>
                    <p className="mt-1 text-2xl font-bold text-white">{fmtBRL(recebeFranquia)}</p>
                    <p className="text-xs text-neutral-500">{frNum}% do valor</p>
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs text-neutral-500"><Calculator size={13} className="text-[#0055FF]" /> Cálculo automático conforme o modelo {herdar ? `“${modeloFranquia.modelo}” da franquia` : "manual configurado"}.</div>
            </SectionCard>

            {/* Barra de ação */}
            <div className="sticky bottom-0 flex justify-end rounded-xl border border-neutral-800 bg-neutral-950/95 p-4 backdrop-blur">
              <button type="button" onClick={() => void salvar()} disabled={salvando} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Save size={15} /> {salvando ? "Salvando..." : "Salvar Distribuição"}</button>
            </div>
          </>
        )}
      </FranquiaGuard>
    </div>
  );
};

export default DistribuicaoFinanceiraPage;
