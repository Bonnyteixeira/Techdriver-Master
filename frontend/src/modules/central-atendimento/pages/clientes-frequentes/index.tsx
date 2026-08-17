import React, { useEffect, useMemo, useState } from "react";
import { useJsApiLoader } from "@react-google-maps/api";
import { Download, Plus, Edit2, Trash2, User, Phone } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { clientesFrequentesService, atendimentosService, ClienteFrequente, AtendimentoManual } from "../../../../services/central-atendimento-mock.service";
import { settingsService } from "../../../../services/settings.service";
import { GOOGLE_MAPS_LIBRARIES } from "../../../../lib/googleMapsLibraries";
import { fmtDate } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, exportarCsv } from "../../components/shared";
import EnderecoCard from "../nova-solicitacao/EnderecoCard";
import { EnderecoState, ENDERECO_VAZIO, enderecoCompleto } from "../nova-solicitacao/types";

interface FormCliente {
  nome: string;
  telefone: string;
  whatsapp: string;
  observacoes: string;
}
const FORM_VAZIO: FormCliente = { nome: "", telefone: "", whatsapp: "", observacoes: "" };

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
  const [atendimentos, setAtendimentos] = useState<AtendimentoManual[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormCliente>(FORM_VAZIO);
  const [enderecoPrincipal, setEnderecoPrincipal] = useState<EnderecoState>(ENDERECO_VAZIO);
  const [enderecoSecundario, setEnderecoSecundario] = useState<EnderecoState>(ENDERECO_VAZIO);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, []);

  const carregar = () => {
    setLoading(true);
    Promise.all([clientesFrequentesService.list(rede.tenantId), atendimentosService.list(rede.tenantId)])
      .then(([c, a]) => { setClientes(c); setAtendimentos(a); })
      .finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const statsPorTelefone = useMemo(() => {
    const map = new Map<string, { qtd: number; ultimo: string | null }>();
    atendimentos.forEach((a) => {
      const atual = map.get(a.clienteTelefone) ?? { qtd: 0, ultimo: null };
      atual.qtd++;
      if (!atual.ultimo || new Date(a.criadoEm) > new Date(atual.ultimo)) atual.ultimo = a.criadoEm;
      map.set(a.clienteTelefone, atual);
    });
    return map;
  }, [atendimentos]);

  const filtrados = useMemo(
    () => clientes.filter((c) => !busca || c.nome.toLowerCase().includes(busca.toLowerCase()) || c.telefone.includes(busca)),
    [clientes, busca]
  );

  const abrirNovo = () => {
    setForm(FORM_VAZIO);
    setEnderecoPrincipal(ENDERECO_VAZIO);
    setEnderecoSecundario(ENDERECO_VAZIO);
    setEditandoId(null);
    setModalAberto(true);
  };

  const abrirEdicao = (c: ClienteFrequente) => {
    setForm({ nome: c.nome, telefone: c.telefone, whatsapp: c.whatsapp ?? "", observacoes: c.observacoes ?? "" });
    // O endereço já cadastrado é um texto único (histórico) — pré-preenche o campo
    // "Endereço" para edição livre; use o CEP para recompletar os demais campos.
    setEnderecoPrincipal({ ...ENDERECO_VAZIO, endereco: c.enderecoPrincipal });
    setEnderecoSecundario({ ...ENDERECO_VAZIO, endereco: c.enderecoSecundario ?? "" });
    setEditandoId(c.id);
    setModalAberto(true);
  };

  const enderecoPrincipalTexto = enderecoCompleto(enderecoPrincipal) || enderecoPrincipal.endereco;
  const enderecoSecundarioTexto = enderecoCompleto(enderecoSecundario) || enderecoSecundario.endereco;

  const salvar = async () => {
    if (!form.nome.trim() || !form.telefone.trim() || !enderecoPrincipalTexto.trim()) return;
    const payload = { ...form, enderecoPrincipal: enderecoPrincipalTexto, enderecoSecundario: enderecoSecundarioTexto || undefined };
    if (editandoId) await clientesFrequentesService.update(editandoId, payload);
    else await clientesFrequentesService.create({ ...payload, tenantId: rede.tenantId ?? "", passageiroId: null });
    setModalAberto(false);
    carregar();
  };

  const remover = async (id: string) => {
    if (!window.confirm("Remover este cliente frequente?")) return;
    await clientesFrequentesService.remove(id);
    carregar();
  };

  const linhas = () => filtrados.map((c) => {
    const st = statsPorTelefone.get(c.telefone);
    return [c.nome, c.telefone, c.whatsapp ?? "—", c.enderecoPrincipal, st?.qtd ?? 0, st?.ultimo ? fmtDate(st.ultimo) : "—"];
  });
  const header = ["Nome", "Telefone", "WhatsApp", "Endereço Principal", "Qtd. Corridas", "Último Atendimento"];

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader
        title="Clientes Frequentes"
        subtitle="Cadastro de passageiros recorrentes sem conta no aplicativo."
        actions={
          <>
            <button onClick={() => exportarCsv("clientes-frequentes", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Cliente</button>
          </>
        }
      />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />

      <div className="relative w-full sm:w-72">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou telefone..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Telefone</th>
              <th className="px-4 py-3">Endereço Principal</th>
              <th className="px-4 py-3 text-center">Qtd. Corridas</th>
              <th className="px-4 py-3">Último Atendimento</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : filtrados.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum cliente frequente cadastrado.</td></tr>
            ) : filtrados.map((c) => {
              const st = statsPorTelefone.get(c.telefone);
              return (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle"><span className="flex items-center gap-1.5 font-semibold text-white"><User size={13} className="text-neutral-500" /> {c.nome}</span></td>
                  <td className="px-4 py-2.5 align-middle"><span className="flex items-center gap-1.5 text-neutral-300"><Phone size={13} className="text-neutral-500" /> {c.telefone}</span></td>
                  <td className="px-4 py-2.5 align-middle max-w-[200px] truncate text-neutral-400" title={c.enderecoPrincipal}>{c.enderecoPrincipal}</td>
                  <td className="px-4 py-2.5 align-middle text-center text-neutral-300">{st?.qtd ?? 0}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{st?.ultimo ? fmtDate(st.ultimo) : "—"}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex gap-1.5">
                      <button onClick={() => abrirEdicao(c)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Edit2 size={14} /></button>
                      <button onClick={() => void remover(c.id)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto custom-scrollbar">
          <DialogHeader><DialogTitle>{editandoId ? "Editar Cliente" : "Novo Cliente Frequente"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome *</label>
                <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Telefone *</label>
                <input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">WhatsApp</label>
                <input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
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
              <textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={2} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.nome.trim() || !form.telefone.trim() || !enderecoPrincipalTexto.trim()} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ClientesFrequentes;
