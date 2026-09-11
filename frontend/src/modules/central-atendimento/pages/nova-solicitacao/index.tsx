import React, { useEffect, useMemo, useState } from "react";
import { useJsApiLoader } from "@react-google-maps/api";
import { CheckCircle2, Save, XCircle, Send, X, PhoneCall } from "lucide-react";
import { listarPassageiros, criarPassageiro, Passageiro } from "../../../../services/passageiros.service";
import { listarCorridas, criarCorrida, aceitarCorrida, Corrida } from "../../../../services/corridas.service";
import { serviceCategoriesService, ServiceCategory } from "../../../../services/service-categories.service";
import {
  clientesFrequentesService, conveniosService, atendimentosService, rascunhosService,
  configuracoesAtendimentoService, categoriaParaVeiculo, ClienteFrequente, Convenio,
} from "../../../../services/central-atendimento-mock.service";
import { corridasAgendadasService } from "../../../../services/corridas-mock.service";
import { settingsService } from "../../../../services/settings.service";
import { GOOGLE_MAPS_LIBRARIES } from "../../../../lib/googleMapsLibraries";
import { useAuth } from "../../../../contexts/AuthContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav } from "../../components/shared";
import PassageiroCard from "./PassageiroCard";
import EnderecoCard from "./EnderecoCard";
import RotaMap from "./RotaMap";
import ConfiguracaoCard from "./ConfiguracaoCard";
import EstimativaCard from "./EstimativaCard";
import DespachoCard from "./DespachoCard";
import AgendamentoCard from "./AgendamentoCard";
import { FORM_INICIAL, FormState, enderecoCompleto } from "./types";

// useJsApiLoader mantém um singleton global (@googlemaps/js-api-loader) que
// lança "Loader must not be called again with different options" se receber
// uma googleMapsApiKey diferente entre chamadas — por isso MapaEnderecos só é
// montado depois que a chave já saiu do estado "carregando" (undefined),
// nunca antes com "" pra só depois trocar pela chave real.
const MapaEnderecos: React.FC<{
  apiKey: string;
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
}> = ({ apiKey, form, setForm }) => {
  const { isLoaded } = useJsApiLoader({ googleMapsApiKey: apiKey, libraries: GOOGLE_MAPS_LIBRARIES });
  return (
    <>
      <div className="grid gap-4 xl:grid-cols-2">
        <EnderecoCard titulo="Origem" descricao="De onde o passageiro sairá." valor={form.origem} onChange={(v) => setForm((f) => ({ ...f, origem: v }))} isLoaded={isLoaded} />
        <EnderecoCard titulo="Destino" descricao="Para onde o passageiro vai." valor={form.destino} onChange={(v) => setForm((f) => ({ ...f, destino: v }))} isLoaded={isLoaded} />
      </div>

      <div className="h-[60vh] min-h-[520px] overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <RotaMap
          isLoaded={isLoaded}
          origem={form.origem}
          destino={form.destino}
          onRotaCalculada={(km, min) => setForm((f) => ({ ...f, distanciaKm: km, duracaoMinutos: min }))}
        />
      </div>
    </>
  );
};

const NovaSolicitacao: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);

  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [clientesFrequentes, setClientesFrequentes] = useState<ClienteFrequente[]>([]);
  const [convenios, setConvenios] = useState<Convenio[]>([]);
  const [carregandoBase, setCarregandoBase] = useState(true);

  const [form, setForm] = useState<FormState>(FORM_INICIAL);
  const [valorEstimado, setValorEstimado] = useState<number | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  useEffect(() => {
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
  }, []);

  const carregarBase = () => {
    setCarregandoBase(true);
    Promise.all([
      listarPassageiros({ tenantId: rede.tenantId, limit: 500 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      serviceCategoriesService.list(rede.tenantId, true),
      clientesFrequentesService.list(rede.tenantId),
      conveniosService.list(rede.tenantId),
    ]).then(([p, c, cat, cf, cv]) => {
      setPassageiros(p.data); setCorridas(c.data); setCategorias(cat); setClientesFrequentes(cf); setConvenios(cv.filter((x) => x.ativo));
    }).finally(() => setCarregandoBase(false));
  };

  useEffect(carregarBase, [rede.tenantId]);

  const categoriaSelecionada = useMemo(() => categorias.find((c) => c.id === form.categoriaId) ?? null, [categorias, form.categoriaId]);
  const categoriaVeiculo = useMemo(() => (categoriaSelecionada ? categoriaParaVeiculo(categoriaSelecionada) : null), [categoriaSelecionada]);

  const resetForm = () => { setForm(FORM_INICIAL); setValorEstimado(null); };

  const validar = (): string | null => {
    if (!form.telefone.trim()) return "Informe o telefone do passageiro.";
    if (!form.clienteNome.trim()) return "Informe o nome do passageiro.";
    if (!form.origem.endereco || form.origem.lat == null) return "Selecione um endereço de origem válido.";
    if (!form.destino.endereco || form.destino.lat == null) return "Selecione um endereço de destino válido.";
    if (!form.categoriaId) return "Selecione uma categoria.";
    if (form.tipoAgendamento === "AGENDADA" && (!form.dataAgendamento || !form.horaAgendamento)) return "Informe data e hora do agendamento.";
    if (form.canal === "CONVENIO" && !form.convenioId) return "Selecione o convênio responsável.";
    return null;
  };

  const salvarRascunho = async () => {
    await rascunhosService.salvar({
      tenantId: rede.tenantId ?? "",
      clienteNome: form.clienteNome || "(sem nome)",
      clienteTelefone: form.telefone,
      origemEndereco: enderecoCompleto(form.origem),
      destinoEndereco: enderecoCompleto(form.destino),
      dadosJson: JSON.stringify(form),
    });
    setMensagem({ tipo: "sucesso", texto: "Rascunho salvo com sucesso." });
    setTimeout(() => setMensagem(null), 4000);
  };

  const solicitarCorrida = async () => {
    const erro = validar();
    if (erro) { setMensagem({ tipo: "erro", texto: erro }); setTimeout(() => setMensagem(null), 4000); return; }
    if (!rede.tenantId) {
      setMensagem({
        tipo: "erro",
        texto: rede.isMaster
          ? "Você está com Toda a Rede selecionado. Escolha uma franquia específica na barra \"Visualização da Rede\" acima antes de solicitar — a corrida pertence a uma unidade."
          : "Franquia não identificada para este operador.",
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const tenantId = rede.tenantId;

    setEnviando(true);
    try {
      let passageiroId = form.passageiroExistente?.id;
      if (!passageiroId) {
        const digits = form.telefone.replace(/\D/g, "");
        const novo = await criarPassageiro({
          tenantId, name: form.clienteNome, email: `central.${digits}@atendimento.techdriver.local`,
          phone: form.telefone,
        });
        passageiroId = novo.id;
      }

      const origemEndereco = enderecoCompleto(form.origem);
      const destinoEndereco = enderecoCompleto(form.destino);

      let corridaOuAgendadaId: string;
      if (form.tipoAgendamento === "AGENDADA") {
        const agendada = await corridasAgendadasService.create({
          tenantId, data: form.dataAgendamento, hora: form.horaAgendamento,
          passageiroId,
          origem: origemEndereco, destino: destinoEndereco,
          categoria: categoriaSelecionada?.name ?? "—", status: "AGENDADA",
          motoristaId: form.motoristaSelecionado?.id ?? null,
        });
        corridaOuAgendadaId = agendada.id;
      } else {
        const corrida = await criarCorrida({
          tenantId, passageiroId, origemEndereco, origemLat: form.origem.lat ?? undefined, origemLng: form.origem.lng ?? undefined,
          destinoEndereco, destinoLat: form.destino.lat ?? undefined, destinoLng: form.destino.lng ?? undefined,
          pagamentoMetodo: form.pagamentoMetodo,
        });
        if (form.motoristaSelecionado) {
          await aceitarCorrida(corrida.id, form.motoristaSelecionado.id, form.motoristaSelecionado.veiculoId);
        }
        corridaOuAgendadaId = corrida.id;
      }

      await atendimentosService.registrar({
        corridaId: corridaOuAgendadaId, tenantId, canal: form.canal,
        operadorNome: user?.name ?? "Operador", clienteNome: form.clienteNome, clienteTelefone: form.telefone,
        convenioId: form.convenioId, categoriaNome: categoriaSelecionada?.name ?? "—", valorEstimado: valorEstimado ?? 0,
      });

      const cfg = await configuracoesAtendimentoService.get();
      if (cfg.cadastroAutomaticoCliente && !form.clienteFrequente) {
        await clientesFrequentesService.create({
          tenantId, nome: form.clienteNome, telefone: form.telefone, whatsapp: form.whatsapp || undefined,
          enderecoPrincipal: origemEndereco, passageiroId,
        });
      }

      setMensagem({ tipo: "sucesso", texto: form.tipoAgendamento === "AGENDADA" ? "Corrida agendada com sucesso!" : "Corrida solicitada com sucesso!" });
      resetForm();
      carregarBase();
    } catch {
      setMensagem({ tipo: "erro", texto: "Não foi possível concluir a solicitação. Tente novamente." });
    } finally {
      setEnviando(false);
      setTimeout(() => setMensagem(null), 5000);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader icon={<PhoneCall size={20} />} title="Nova Solicitação" subtitle="Crie uma corrida completa em poucos segundos." />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />

      {carregandoBase ? (
        <p className="py-10 text-center text-sm text-neutral-500">Carregando dados operacionais...</p>
      ) : (
        <div className="space-y-4">
          <PassageiroCard form={form} setForm={setForm} passageiros={passageiros} corridas={corridas} clientesFrequentes={clientesFrequentes} />

          {form.canal === "CONVENIO" && (
            <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Convênio Responsável</label>
              <select
                value={form.convenioId ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, convenioId: e.target.value || null }))}
                className="mt-1.5 w-full max-w-sm rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2.5 text-sm text-white outline-none focus:border-blue-500"
              >
                <option value="">Selecione...</option>
                {convenios.map((c) => <option key={c.id} value={c.id}>{c.nomeFantasia}</option>)}
              </select>
            </div>
          )}

          {apiKey !== undefined && <MapaEnderecos apiKey={apiKey ?? ""} form={form} setForm={setForm} />}

          <ConfiguracaoCard form={form} setForm={setForm} categorias={categorias} />

          <EstimativaCard categoria={categoriaSelecionada} distanciaKm={form.distanciaKm} duracaoMinutos={form.duracaoMinutos} onValorCalculado={setValorEstimado} />

          <DespachoCard
            tenantId={rede.tenantId}
            origem={form.origem}
            categoriaVeiculo={categoriaVeiculo}
            motoristaSelecionado={form.motoristaSelecionado}
            onSelecionar={(m) => setForm((f) => ({ ...f, motoristaSelecionado: m }))}
          />

          <AgendamentoCard form={form} setForm={setForm} />

          <div className="sticky bottom-0 space-y-3 rounded-xl border border-neutral-800 bg-neutral-950/95 p-4 backdrop-blur">
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button type="button" onClick={resetForm} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-neutral-300 transition hover:bg-neutral-800">
                <XCircle size={15} /> Cancelar
              </button>
              <button type="button" onClick={() => void salvarRascunho()} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-neutral-300 transition hover:bg-neutral-800">
                <Save size={15} /> Salvar Rascunho
              </button>
              <button type="button" onClick={() => void solicitarCorrida()} disabled={enviando} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
                <Send size={15} /> {enviando ? "Enviando..." : "Solicitar Corrida"}
              </button>
            </div>

            {mensagem && (
              <div className="flex justify-end">
                <div
                  role="status"
                  aria-live="polite"
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs animate-fade-in ${mensagem.tipo === "sucesso" ? "border-emerald-700/50 bg-emerald-500/10 text-emerald-200" : "border-red-700/50 bg-red-500/10 text-red-200"}`}
                >
                  {mensagem.tipo === "sucesso" ? <CheckCircle2 size={13} className="shrink-0" /> : <XCircle size={13} className="shrink-0" />}
                  <span>{mensagem.texto}</span>
                  <button
                    type="button"
                    onClick={() => setMensagem(null)}
                    className="shrink-0 rounded p-0.5 text-current/70 transition hover:bg-white/10"
                    aria-label="Fechar"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NovaSolicitacao;
