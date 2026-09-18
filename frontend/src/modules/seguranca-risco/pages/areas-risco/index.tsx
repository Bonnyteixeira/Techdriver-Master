import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, MapPinned, Plus, Trash2 } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Switch } from "../../../../components/ui/switch";
import { settingsService } from "../../../../services/settings.service";
import { FullscreenMapContainer } from "../../../../components/FullscreenMapContainer";
import {
  AcoesAreaRisco, ACOES_AREA_RISCO_PADRAO, areasRiscoService, AreaRisco, NivelRisco, NIVEIS_RISCO,
} from "../../../../services/seguranca-risco-mock.service";
import { NivelRiscoBadge, SectionCard, SegurancaPageHeader, SegurancaTopNav, TenantSelectField } from "../../components/shared";
import AreaRiscoMapEditor from "../../components/AreaRiscoMapEditor";

const DEFAULT_CENTER = { lat: -22.4, lng: -48.8 };

const ACOES_LABEL: Record<keyof AcoesAreaRisco, string> = {
  avisarMotorista: "Avisar Motorista", avisarPassageiro: "Avisar Passageiro", exigirPin: "Exigir PIN",
  exigirCodigoEmbarque: "Exigir Código de Embarque", exigirConfirmacaoExtra: "Exigir Confirmação Extra",
  bloquearCorridas: "Bloquear Corridas", monitorarAutomaticamente: "Monitorar Automaticamente",
};

const FORM_VAZIO = {
  tenantId: "", nome: "", cidade: "", estado: "", bairro: "", descricao: "", nivel: "MEDIO" as NivelRisco,
  centro: null as { lat: number; lng: number } | null, raioMetros: 800, acoes: { ...ACOES_AREA_RISCO_PADRAO },
};

const AreasRiscoPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [areas, setAreas] = useState<AreaRisco[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);
  const [modo, setModo] = useState<"LISTA" | "FORM">("LISTA");
  const [form, setForm] = useState(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);

  const carregar = () => {
    setLoading(true);
    areasRiscoService.list(rede.tenantId).then(setAreas).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  useEffect(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, []);

  const abrirNova = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModo("FORM"); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.nome.trim() || !form.centro) return;
    setSalvando(true);
    await areasRiscoService.create({
      tenantId, nome: form.nome, cidade: form.cidade, estado: form.estado, bairro: form.bairro, descricao: form.descricao,
      nivel: form.nivel, centroLat: form.centro.lat, centroLng: form.centro.lng, raioMetros: form.raioMetros, acoes: form.acoes,
    }, user?.name ?? "Sistema");
    setSalvando(false);
    setModo("LISTA");
    carregar();
  };

  const remover = async (id: string) => {
    await areasRiscoService.remove(id, user?.name ?? "Sistema");
    carregar();
  };

  const toggleAtivo = async (a: AreaRisco) => {
    await areasRiscoService.update(a.id, { ativo: !a.ativo }, user?.name ?? "Sistema");
    carregar();
  };

  const outrasAreas = useMemo(() => areas, [areas]);

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader
        title="Áreas de Risco"
        subtitle="Mapa geográfico de regiões com risco elevado e ações automáticas de proteção."
        actions={modo === "LISTA" ? <button onClick={abrirNova} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Área de Risco</button> : undefined}
      />
      <SegurancaTopNav />
      <RedeVisaoBar />

      {modo === "LISTA" ? (
        <SectionCard title="Áreas de Risco" description={`${areas.length} área(s) cadastrada(s).`} accent="#FBBF24">
          {loading ? (
            <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
          ) : areas.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-400">Nenhuma área de risco cadastrada.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {areas.map((a) => (
                <div key={a.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MapPinned size={16} className="text-purple-400" />
                      <p className="font-semibold text-white">{a.nome}</p>
                    </div>
                    <NivelRiscoBadge nivel={a.nivel} />
                  </div>
                  <p className="mt-1 text-xs text-neutral-400">{a.bairro ? `${a.bairro}, ` : ""}{a.cidade}{a.estado ? ` - ${a.estado}` : ""}</p>
                  {a.descricao && <p className="mt-2 text-xs text-neutral-500">{a.descricao}</p>}
                  <p className="mt-2 text-xs text-neutral-500">Raio: {(a.raioMetros / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} km</p>
                  <div className="mt-3 flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs text-neutral-400">
                      <Switch checked={a.ativo} onCheckedChange={() => void toggleAtivo(a)} /> {a.ativo ? "Ativa" : "Inativa"}
                    </label>
                    <button onClick={() => void remover(a.id)} title="Excluir" className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300"><Trash2 size={14} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      ) : (
        <div className="space-y-4">
          <button onClick={() => setModo("LISTA")} className="flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition"><ChevronLeft size={14} /> Voltar para a lista</button>
          <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
            <SectionCard title="Cadastro" accent="#A855F7">
              <div className="space-y-3">
                <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
                  <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade</label>
                    <input value={form.cidade} onChange={(e) => setForm({ ...form, cidade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Estado</label>
                    <input value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })} maxLength={2} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm uppercase text-white outline-none focus:border-blue-500" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Bairro</label>
                  <input value={form.bairro} onChange={(e) => setForm({ ...form, bairro: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
                  <textarea rows={2} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nível de Risco</label>
                  <select value={form.nivel} onChange={(e) => setForm({ ...form, nivel: e.target.value as NivelRisco })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                    {NIVEIS_RISCO.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
                  </select>
                </div>

                <div className="space-y-2 border-t border-neutral-800 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Ações Automáticas</p>
                  {(Object.keys(ACOES_LABEL) as (keyof AcoesAreaRisco)[]).map((chave) => (
                    <label key={chave} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-300">
                      <span>{ACOES_LABEL[chave]}</span>
                      <Switch checked={form.acoes[chave]} onCheckedChange={(v) => setForm({ ...form, acoes: { ...form.acoes, [chave]: v } })} />
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={!form.nome.trim() || !form.centro || salvando}
                  onClick={() => void salvar()}
                  className="w-full rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"
                >
                  {salvando ? "Salvando..." : form.centro ? "Salvar Área de Risco" : "Desenhe o círculo no mapa"}
                </button>
              </div>
            </SectionCard>

            <SectionCard title="Mapa" description="Clique e arraste no mapa para desenhar o círculo da área de risco." accent="#0055FF">
              <FullscreenMapContainer>
                <AreaRiscoMapEditor
                  apiKey={apiKey}
                  center={DEFAULT_CENTER}
                  nivel={form.nivel}
                  centro={form.centro}
                  raioMetros={form.raioMetros}
                  outrasAreas={outrasAreas}
                  onChangeCirculo={(centro, raio) => setForm({ ...form, centro, raioMetros: raio })}
                  onClear={() => setForm({ ...form, centro: null, raioMetros: 800 })}
                />
              </FullscreenMapContainer>
            </SectionCard>
          </div>
        </div>
      )}
    </div>
  );
};

export default AreasRiscoPage;
