import React, { useEffect, useMemo, useState } from "react";
import { useJsApiLoader } from "@react-google-maps/api";
import { CheckCircle2, XCircle, Send, X, PhoneCall } from "lucide-react";
import { listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import { serviceCategoriesService, ServiceCategory } from "../../../../services/service-categories.service";
import {
  centralAtendimentoService, clientesFrequentesService, configuracoesAtendimentoService,
  ClienteFrequente, ConfiguracaoAtendimento, CriarAtendimentoPayload,
} from "../../../../services/central-atendimento.service";
import { settingsService } from "../../../../services/settings.service";
import { GOOGLE_MAPS_LIBRARIES } from "../../../../lib/googleMapsLibraries";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav } from "../../components/shared";
import PassageiroCard from "./PassageiroCard";
import EnderecoCard from "./EnderecoCard";
import RotaMap from "./RotaMap";
import ConfiguracaoCard from "./ConfiguracaoCard";
import EstimativaCard from "./EstimativaCard";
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
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);

  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [clientesFrequentes, setClientesFrequentes] = useState<ClienteFrequente[]>([]);
  const [config, setConfig] = useState<ConfiguracaoAtendimento | null>(null);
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
      configuracoesAtendimentoService.get(rede.tenantId).catch(() => null),
    ]).then(([p, c, cat, cf, cfg]) => {
      setPassageiros(p.data); setCorridas(c.data); setCategorias(cat); setClientesFrequentes(cf); setConfig(cfg);
    }).finally(() => setCarregandoBase(false));
  };

  useEffect(carregarBase, [rede.tenantId]);

  const resetForm = () => { setForm(FORM_INICIAL); setValorEstimado(null); };

  const canaisPermitidos = useMemo<readonly ("TELEFONE" | "WHATSAPP")[]>(() => {
    if (!config) return ["TELEFONE", "WHATSAPP"];
    const lista: ("TELEFONE" | "WHATSAPP")[] = [];
    if (config.permitirTelefone) lista.push("TELEFONE");
    if (config.permitirWhatsapp) lista.push("WHATSAPP");
    return lista.length ? lista : ["TELEFONE", "WHATSAPP"];
  }, [config]);

  // Canal efetivo — se o canal escolhido deixou de ser permitido, cai no
  // primeiro disponível (sem useEffect: derivado direto do render).
  const canalEfetivo = canaisPermitidos.includes(form.canal) ? form.canal : canaisPermitidos[0];

  const validar = (): string | null => {
    if (!form.telefone.trim()) return "Informe o telefone do passageiro.";
    if (!form.clienteNome.trim()) return "Informe o nome do passageiro.";
    if (!form.origem.endereco || form.origem.lat == null) return "Selecione um endereço de origem válido.";
    if (!form.destino.endereco || form.destino.lat == null) return "Selecione um endereço de destino válido.";
    if (!form.categoriaId) return "Selecione uma categoria.";
    if (form.tipoAgendamento === "AGENDADA" && (!form.dataAgendamento || !form.horaAgendamento)) return "Informe data e hora do agendamento.";
    if (!canalEfetivo) return "Nenhum canal de atendimento está habilitado nas configurações.";
    if (config && form.tipoAgendamento === "AGENDADA" && !config.permitirAgendamento) return "Corridas agendadas estão desabilitadas nas configurações.";
    return null;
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

    setEnviando(true);
    try {
      // Endpoint orquestrador: o servidor resolve/cria o passageiro avulso,
      // cria a corrida (DispatchService assume o despacho) ou o agendamento, e
      // grava o atendimento com o operador do JWT. Nenhum passageiro sintético,
      // nenhuma atribuição manual de motorista (auditoria A-C3/A-C4).
      const payload: CriarAtendimentoPayload = {
        canal: canalEfetivo,
        clienteNome: form.clienteNome,
        clienteTelefone: form.telefone,
        whatsapp: form.whatsapp || undefined,
        clienteFrequenteId: form.clienteFrequente?.id,
        categoriaId: form.categoriaId,
        origemEndereco: enderecoCompleto(form.origem),
        origemLat: form.origem.lat as number,
        origemLng: form.origem.lng as number,
        destinoEndereco: enderecoCompleto(form.destino),
        destinoLat: form.destino.lat as number,
        destinoLng: form.destino.lng as number,
        pagamentoMetodo: form.pagamentoMetodo,
        observacoes: form.observacoesCorrida || undefined,
        tipo: form.tipoAgendamento,
        dataAgendamento: form.tipoAgendamento === "AGENDADA" ? form.dataAgendamento : undefined,
        horaAgendamento: form.tipoAgendamento === "AGENDADA" ? form.horaAgendamento : undefined,
      };
      await centralAtendimentoService.criarAtendimento(payload);

      setMensagem({ tipo: "sucesso", texto: form.tipoAgendamento === "AGENDADA" ? "Corrida agendada com sucesso!" : "Corrida solicitada com sucesso!" });
      resetForm();
      carregarBase();
    } catch (err) {
      const detalhe = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setMensagem({ tipo: "erro", texto: detalhe || "Não foi possível concluir a solicitação. Tente novamente." });
    } finally {
      setEnviando(false);
      setTimeout(() => setMensagem(null), 6000);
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
          <PassageiroCard
            form={form}
            setForm={setForm}
            passageiros={passageiros}
            corridas={corridas}
            clientesFrequentes={clientesFrequentes}
            canais={canaisPermitidos}
            mostrarHistorico={config?.historicoEnderecos ?? true}
            mostrarFavoritos={config?.enderecosFavoritos ?? true}
          />

          {apiKey !== undefined && <MapaEnderecos apiKey={apiKey ?? ""} form={form} setForm={setForm} />}

          <ConfiguracaoCard form={form} setForm={setForm} categorias={categorias} />

          <EstimativaCard
            tenantId={rede.tenantId}
            categoriaId={form.categoriaId}
            origem={form.origem}
            destino={form.destino}
            onValorCalculado={setValorEstimado}
          />

          <AgendamentoCard form={form} setForm={setForm} />

          <div className="sticky bottom-0 space-y-3 rounded-xl border border-neutral-800 bg-neutral-950/95 p-4 backdrop-blur">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <span className="text-xs text-neutral-500">
                {valorEstimado != null ? `Estimativa: ${valorEstimado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}` : "Preencha origem, destino e categoria para a estimativa."}
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                <button type="button" onClick={resetForm} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-neutral-300 transition hover:bg-neutral-800">
                  <XCircle size={15} /> Limpar
                </button>
                <button type="button" onClick={() => void solicitarCorrida()} disabled={enviando} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
                  <Send size={15} /> {enviando ? "Enviando..." : "Solicitar Corrida"}
                </button>
              </div>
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
