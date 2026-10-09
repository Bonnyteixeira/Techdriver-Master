import React, { useEffect, useMemo, useState } from "react";
import { useJsApiLoader } from "@react-google-maps/api";
import { Download, Plus, Edit2, Trash2, Phone, Users, MessageCircle, Route, Repeat, Activity, Trophy, History, Search, MapPin } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { clientesFrequentesService, ClienteFrequente, exportarAtendimentosCsv } from "../../../../services/central-atendimento.service";
import { settingsService } from "../../../../services/settings.service";
import { GOOGLE_MAPS_LIBRARIES } from "../../../../lib/googleMapsLibraries";
import { fmtDate } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FilterBar, FilterField } from "../../../../components/ui/filter-bar";
import {
  CentralAtendimentoPageHeader, CentralAtendimentoTopNav, SectionCard, StatTile, DistribuicaoBarras, BarraProgresso, Avatar, IconAction, LinhaEstado,
  Paginacao, usePaginacao, tabelaCls, btnSecundario, btnPrimario, corDoTexto, DemoBadge, ACCENT,
} from "../../components/shared";
import { DEMO_ATIVO, DEMO_CLIENTES } from "../../components/demo-data";
import EnderecoCard from "../nova-solicitacao/EnderecoCard";
import { EnderecoState, ENDERECO_VAZIO, enderecoCompleto } from "../nova-solicitacao/types";
import { useCarregamento } from "../../../../hooks/useCarregamento";

interface FormCliente {
  nome: string;
  telefone: string;
  whatsapp: string;
  observacoes: string;
}
const FORM_VAZIO: FormCliente = { nome: "", telefone: "", whatsapp: "", observacoes: "" };
const inputCls = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none";

/** Dias desde o último atendimento (null = nunca atendido). */
const diasDesde = (iso: string | null) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 864e5) : null);

// useJsApiLoader mantém um singleton global (@googlemaps/js-api-loader) que
// lança "Loader must not be called again with different options" se receber
// uma googleMapsApiKey diferente entre chamadas — por isso EnderecosDoModal só
// é montado depois que a chave já saiu do estado "carregando" (undefined),
// nunca antes com "" pra só depois trocar pela chave real.
const EnderecosDoModal: React.FC<{
  apiKey: string;
  enderecoPrincipal: EnderecoState;
  setEnderecoPrincipal: (v: EnderecoState) => void;
  enderecoSecundario: EnderecoState;
  setEnderecoSecundario: (v: EnderecoState) => void;
}> = ({ apiKey, enderecoPrincipal, setEnderecoPrincipal, enderecoSecundario, setEnderecoSecundario }) => {
  const { isLoaded } = useJsApiLoader({ googleMapsApiKey: apiKey, libraries: GOOGLE_MAPS_LIBRARIES });
  return (
    <>
      <EnderecoCard titulo="Endereço Principal *" descricao="Informe o CEP para completar automaticamente." valor={enderecoPrincipal} onChange={setEnderecoPrincipal} isLoaded={isLoaded} />
      <EnderecoCard titulo="Endereço Secundário" descricao="Opcional." valor={enderecoSecundario} onChange={setEnderecoSecundario} isLoaded={isLoaded} />
    </>
  );
};

const ClientesFrequentes: React.FC = () => {
  const rede = useRedeVisao();
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);

  const [clientes, setClientes] = useState<ClienteFrequente[]>([]);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormCliente>(FORM_VAZIO);
  const [enderecoPrincipal, setEnderecoPrincipal] = useState<EnderecoState>(ENDERECO_VAZIO);
  const [enderecoSecundario, setEnderecoSecundario] = useState<EnderecoState>(ENDERECO_VAZIO);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, []);

  const { loading, recarregar: carregar } = useCarregamento(() => {
    if (DEMO_ATIVO) {
      setClientes(DEMO_CLIENTES);
      return Promise.resolve();
    }
    return clientesFrequentesService.list(rede.tenantId).then(setClientes);
  }, [rede.tenantId]);

  const filtrados = useMemo(
    () => clientes.filter((c) => !busca || c.nome.toLowerCase().includes(busca.toLowerCase()) || c.telefone.includes(busca)),
    [clientes, busca]
  );
  const pag = usePaginacao(filtrados, 10);

  const totalCorridas = clientes.reduce((a, c) => a + c.qtdCorridas, 0);
  const maxCorridas = Math.max(1, ...clientes.map((c) => c.qtdCorridas));
  const ativos30 = clientes.filter((c) => { const d = diasDesde(c.ultimoAtendimento); return d != null && d <= 30; }).length;
  const top = useMemo(() => [...clientes].sort((a, b) => b.qtdCorridas - a.qtdCorridas).slice(0, 5), [clientes]);
  const recencia = useMemo(() => {
    const faixa = (min: number, max: number) => clientes.filter((c) => { const d = diasDesde(c.ultimoAtendimento); return d != null && d >= min && d <= max; }).length;
    return [
      { label: "Últimos 7 dias", valor: faixa(0, 7), cor: "#00C896" },
      { label: "8 a 30 dias", valor: faixa(8, 30), cor: ACCENT },
      { label: "31 a 90 dias", valor: faixa(31, 90), cor: "#F59E0B" },
      { label: "Mais de 90 dias / nunca", valor: clientes.filter((c) => { const d = diasDesde(c.ultimoAtendimento); return d == null || d > 90; }).length, cor: "#EF4444" },
    ];
  }, [clientes]);

  const abrirNovo = () => {
    setForm(FORM_VAZIO);
    setEnderecoPrincipal(ENDERECO_VAZIO);
    setEnderecoSecundario(ENDERECO_VAZIO);
    setEditandoId(null);
    setErro(null);
    setModalAberto(true);
  };

  const abrirEdicao = (c: ClienteFrequente) => {
    setForm({ nome: c.nome, telefone: c.telefone, whatsapp: c.whatsapp ?? "", observacoes: c.observacoes ?? "" });
    // O endereço já cadastrado é um texto único (histórico) — pré-preenche o campo
    // "Endereço" para edição livre; use o CEP para recompletar os demais campos.
    setEnderecoPrincipal({ ...ENDERECO_VAZIO, endereco: c.enderecoPrincipal });
    setEnderecoSecundario({ ...ENDERECO_VAZIO, endereco: c.enderecoSecundario ?? "" });
    setEditandoId(c.id);
    setErro(null);
    setModalAberto(true);
  };

  const enderecoPrincipalTexto = enderecoCompleto(enderecoPrincipal) || enderecoPrincipal.endereco;
  const enderecoSecundarioTexto = enderecoCompleto(enderecoSecundario) || enderecoSecundario.endereco;

  const salvar = async () => {
    if (!form.nome.trim() || !form.telefone.trim() || !enderecoPrincipalTexto.trim()) return;
    if (DEMO_ATIVO) { setErro("Modo demonstração — nenhuma alteração é gravada."); return; }
    const payload = {
      nome: form.nome,
      telefone: form.telefone,
      whatsapp: form.whatsapp || undefined,
      enderecoPrincipal: enderecoPrincipalTexto,
      enderecoSecundario: enderecoSecundarioTexto || undefined,
      observacoes: form.observacoes || undefined,
    };
    try {
      if (editandoId) await clientesFrequentesService.update(editandoId, payload);
      else await clientesFrequentesService.create({ ...payload, tenantId: rede.tenantId ?? undefined });
      setModalAberto(false);
      carregar();
    } catch (err) {
      const detalhe = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setErro(detalhe || "Não foi possível salvar o cliente.");
    }
  };

  const remover = async (id: string) => {
    if (!window.confirm("Remover este cliente frequente?")) return;
    await clientesFrequentesService.remove(id);
    carregar();
  };

  const val = (n: number) => (loading ? "—" : n.toLocaleString("pt-BR"));

  return (
    <div className="space-y-6 p-6 text-white">
      <CentralAtendimentoPageHeader
        icon={<Users size={20} />}
        title="Clientes Frequentes"
        subtitle="Cadastro de passageiros recorrentes sem conta no aplicativo."
        actions={
          <>
            <button onClick={() => void exportarAtendimentosCsv("clientes-frequentes", { tenantId: rede.tenantId })} disabled={DEMO_ATIVO} className={`${btnSecundario} disabled:opacity-50`}><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className={btnPrimario}><Plus size={16} /> Novo Cliente</button>
          </>
        }
      />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />
      {DEMO_ATIVO && <DemoBadge />}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile icon={<Users size={18} />} label="Clientes Cadastrados" value={val(clientes.length)} sub="recorrentes da Central" accent={ACCENT} />
        <StatTile icon={<Route size={18} />} label="Corridas Realizadas" value={val(totalCorridas)} sub="soma de todos os clientes" accent="#A855F7" />
        <StatTile icon={<Repeat size={18} />} label="Média por Cliente" value={loading ? "—" : clientes.length ? (totalCorridas / clientes.length).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "0"} sub="corridas / cliente" accent="#F59E0B" />
        <StatTile icon={<Activity size={18} />} label="Ativos em 30 Dias" value={val(ativos30)} sub={loading || !clientes.length ? undefined : `${((ativos30 / clientes.length) * 100).toFixed(0)}% da base`} accent="#00C896" />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard title="Clientes Mais Fiéis" description="Top 5 por quantidade de corridas pela Central." accent="#F59E0B" secondary={ACCENT} icon={<Trophy size={16} />}>
          {loading ? <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p> : top.length === 0 ? <p className="py-10 text-center text-sm text-neutral-500">Nenhum cliente cadastrado.</p> : (
            <ol className="space-y-3">
              {top.map((c, i) => (
                <li key={c.id} className="flex items-center gap-3">
                  <span className={`w-5 shrink-0 text-center text-sm font-bold tabular-nums ${i === 0 ? "text-amber-300" : "text-neutral-500"}`}>{i + 1}</span>
                  <Avatar nome={c.nome} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-white">{c.nome}</span>
                      <span className="shrink-0 font-semibold tabular-nums text-white">{c.qtdCorridas} <span className="font-normal text-neutral-500">corridas</span></span>
                    </div>
                    <BarraProgresso valor={c.qtdCorridas} max={maxCorridas} cor={corDoTexto(c.nome)} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </SectionCard>
        <SectionCard title="Recência do Último Atendimento" description="Há quanto tempo cada cliente usou a Central pela última vez." accent="#00C896" secondary="#EF4444" icon={<History size={16} />}>
          {loading ? <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p> : <DistribuicaoBarras linhas={recencia} unidade={["cliente", "clientes"]} vazio="Nenhum cliente cadastrado." />}
        </SectionCard>
      </div>

      <FilterBar columns={2} accent={ACCENT} active={!!busca} onClear={() => setBusca("")}>
        <FilterField label="Nome ou telefone" icon={<Search size={13} />} chevron={false}>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente..." />
        </FilterField>
      </FilterBar>

      <SectionCard flush title="Carteira de Clientes" description={`${filtrados.length.toLocaleString("pt-BR")} cliente(s) no filtro atual`} accent={ACCENT} secondary="#EC4899" icon={<Users size={16} />}>
        <div className={tabelaCls.wrap}>
          <table className={tabelaCls.table}>
            <thead className={tabelaCls.thead}>
              <tr>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Contato</th>
                <th className="px-4 py-3">Endereço Principal</th>
                <th className="px-4 py-3">Corridas</th>
                <th className="px-4 py-3">Último Atendimento</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <LinhaEstado colSpan={6} loading />
              ) : pag.itens.length === 0 ? (
                <LinhaEstado colSpan={6}>Nenhum cliente frequente cadastrado.</LinhaEstado>
              ) : pag.itens.map((c) => {
                const dias = diasDesde(c.ultimoAtendimento);
                const corRecencia = dias == null ? "#737373" : dias <= 7 ? "#00C896" : dias <= 30 ? ACCENT : dias <= 90 ? "#F59E0B" : "#EF4444";
                return (
                  <tr key={c.id} className={tabelaCls.tr}>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex items-center gap-2.5">
                        <Avatar nome={c.nome} />
                        <div className="min-w-0">
                          <p className="whitespace-nowrap font-semibold text-white">{c.nome}</p>
                          <p className="text-[11px] text-neutral-500">desde {fmtDate(c.createdAt)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex flex-col gap-0.5 whitespace-nowrap text-xs text-neutral-400">
                        <span className="flex items-center gap-1.5"><Phone size={11} /> {c.telefone}</span>
                        {c.whatsapp && <span className="flex items-center gap-1.5 text-emerald-300/80"><MessageCircle size={11} /> {c.whatsapp}</span>}
                      </div>
                    </td>
                    <td className="max-w-[200px] px-4 py-2.5 align-middle">
                      <p className="flex items-center gap-1.5 truncate text-neutral-400" title={c.enderecoPrincipal}><MapPin size={12} className="shrink-0 text-neutral-600" /> {c.enderecoPrincipal}</p>
                    </td>
                    <td className="w-40 px-4 py-2.5 align-middle">
                      <p className="mb-1 text-sm font-semibold tabular-nums text-white">{c.qtdCorridas}</p>
                      <BarraProgresso valor={c.qtdCorridas} max={maxCorridas} cor={corDoTexto(c.nome)} />
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <span className="flex items-center gap-2 whitespace-nowrap text-xs text-neutral-300">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: corRecencia, boxShadow: `0 0 8px ${corRecencia}` }} />
                        {c.ultimoAtendimento ? fmtDate(c.ultimoAtendimento) : "Nunca"}
                        {dias != null && <span className="text-neutral-500">· {dias === 0 ? "hoje" : `há ${dias}d`}</span>}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex justify-end gap-1.5">
                        <IconAction title="Editar" onClick={() => abrirEdicao(c)}><Edit2 size={14} /></IconAction>
                        <IconAction title={DEMO_ATIVO ? "Indisponível em demonstração" : "Remover"} tone="red" disabled={DEMO_ATIVO} onClick={() => void remover(c.id)}><Trash2 size={14} /></IconAction>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!loading && <Paginacao pagina={pag.pagina} totalItens={pag.totalItens} porPagina={pag.porPagina} onChange={pag.setPagina} rotulo="clientes" />}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editandoId ? "Editar Cliente" : "Novo Cliente Frequente"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome *</label>
                <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className={inputCls} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Telefone *</label>
                <input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} className={inputCls} />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">WhatsApp</label>
                <input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className={inputCls} />
              </div>
            </div>

            {apiKey !== undefined && (
              <EnderecosDoModal
                apiKey={apiKey ?? ""}
                enderecoPrincipal={enderecoPrincipal}
                setEnderecoPrincipal={setEnderecoPrincipal}
                enderecoSecundario={enderecoSecundario}
                setEnderecoSecundario={setEnderecoSecundario}
              />
            )}

            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observações</label>
              <textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={2} className={`${inputCls} resize-none`} />
            </div>
            {erro && <p className="rounded-lg border border-red-800/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{erro}</p>}
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-900">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || !form.telefone.trim() || !enderecoPrincipalTexto.trim()} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ClientesFrequentes;
