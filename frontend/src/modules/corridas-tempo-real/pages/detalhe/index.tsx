import React, { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Ban, Car, CheckCircle2, Clock, CreditCard, Flag, Gauge, MapPin, MessageSquare, Navigation, Radio, Route as RouteIcon, ShieldCheck, Star, UserRound, Wallet,
} from "lucide-react";
import { BotaoVoltar, Campo, GrupoCampos, Indicador, SemInformacao, moedaBR } from "../../../../components/PerfilPessoa";
import { CardGlow } from "../../../../components/ui/card-glow";
import { buscarCorrida, Corrida, listarEventosCorrida, PontoTrilha, RideEvent, trilhaDaCorrida } from "../../../../services/corridas.service";
import { buscarMotorista, Motorista } from "../../../../services/motoristas.service";
import { buscarPassageiro, Passageiro } from "../../../../services/passageiros.service";
import { buscarVeiculo, Veiculo } from "../../../../services/veiculos.service";
import { serviceCategoriesService } from "../../../../services/service-categories.service";
import { settingsService } from "../../../../services/settings.service";
import { CorridaStatusBadge, CorridasTopNav } from "../../components/shared";
import CorridaTrajetoMap from "../../components/CorridaTrajetoMap";
import { ReciboCorrida } from "../../components/ReciboCorrida";
import { PlacaVeiculo } from "../../../veiculos/components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

/* Detalhes de uma corrida — o histórico completo do registro: mapa com o
   trajeto (trilha de GPS real quando existe), valores e composição da tarifa,
   pagamento, participantes, linha do tempo, avaliações e cancelamento. Só lê
   dados existentes; campo sem registro aparece como "Não informado". */

const PAGAMENTO: Record<string, string> = {
  PIX: "Pix", CARTAO_CREDITO: "Cartão de crédito", CARTAO_DEBITO: "Cartão de débito", CARTEIRA_DIGITAL: "Carteira digital", DINHEIRO: "Dinheiro",
};
const PAGAMENTO_STATUS: Record<string, { rotulo: string; cls: string }> = {
  PENDENTE: { rotulo: "Pendente", cls: "border-amber-800/40 bg-amber-500/10 text-amber-300" },
  APROVADO: { rotulo: "Aprovado", cls: "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" },
  RECUSADO: { rotulo: "Recusado", cls: "border-red-800/40 bg-red-500/10 text-red-300" },
  ESTORNADO: { rotulo: "Estornado", cls: "border-neutral-700 bg-neutral-800 text-neutral-300" },
};
const CANCELAMENTO: Record<string, string> = {
  PASSAGEIRO_CANCELOU: "Cancelada pelo passageiro", MOTORISTA_CANCELOU: "Cancelada pelo motorista", TEMPO_ESGOTADO: "Tempo de busca esgotado",
  PROBLEMA_TECNICO: "Problema técnico", MOTORISTA_NAO_ENCONTRADO: "Nenhum motorista encontrado", PASSAGEIRO_AUSENTE: "Passageiro ausente no embarque",
};
const EVENTO_LABEL: Record<string, string> = {
  RIDE_ACCEPTED: "Corrida aceita", DRIVER_EN_ROUTE: "Motorista a caminho", DRIVER_ARRIVED: "Motorista chegou ao embarque",
  WAITING_PASSENGER: "Aguardando passageiro", RIDE_STARTED: "Corrida iniciada", RIDE_IN_PROGRESS: "Corrida em andamento",
  RIDE_FINISHING: "Chegando ao destino", RIDE_COMPLETED: "Corrida finalizada",
};

const dataHora = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : null);
const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const duracaoEntre = (a?: string | null, b?: string | null) => {
  if (!a || !b) return null;
  const min = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
  return min >= 0 ? (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`) : null;
};

const mensagemErro = (e: unknown) => {
  const status = (e as { response?: { status?: number } })?.response?.status;
  if (status === 403) return "Você não tem permissão para ver esta corrida. A consulta é restrita à gestão da franquia da corrida e à Matriz.";
  if (status === 404 || status === 400) return "Corrida não encontrada.";
  return "Não foi possível carregar a corrida agora. Tente novamente em instantes.";
};

const Cartao: React.FC<{ titulo: string; icone: React.ReactNode; cor?: string; acao?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ titulo, icone, cor = "#3C82FF", acao, children, className }) => (
  <section className={`relative overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-4 ${className ?? ""}`} style={{ boxShadow: `0 16px 40px -28px ${cor}66` }}>
    <CardGlow accent={cor} />
    <div className="relative mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.12em] text-neutral-300">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: `${cor}1f`, color: cor }}>{icone}</span>
        {titulo}
      </h2>
      {acao}
    </div>
    <div className="relative">{children}</div>
  </section>
);


const Pessoa: React.FC<{ nome?: string | null; foto?: string | null; cor: string; papel: string; para?: string; extra?: React.ReactNode; vazio: string }> = ({ nome, foto, cor, papel, para, extra, vazio }) => {
  const [falhou, setFalhou] = useState(false);
  if (!nome) return <p className="rounded-lg border border-dashed border-neutral-800 px-3 py-4 text-center text-sm text-neutral-500">{vazio}</p>;
  const conteudo = (
    <div className="group flex items-center gap-3 rounded-lg border border-neutral-800 bg-neutral-950/60 p-3 transition hover:border-neutral-700">
      {foto && !falhou ? (
        <img src={foto} alt={`Foto de ${nome}`} onError={() => setFalhou(true)} className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-white/10" />
      ) : (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-bold" style={{ background: `${cor}1f`, color: cor }}>{nome.trim().charAt(0).toUpperCase()}</span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">{papel}</p>
        <p className="truncate font-semibold text-white transition group-hover:text-[#6B9BFF]">{nome}</p>
        {extra}
      </div>
    </div>
  );
  return para ? <Link to={para}>{conteudo}</Link> : conteudo;
};

const DetalheCorrida: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [corrida, setCorrida] = useState<Corrida | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [eventos, setEventos] = useState<RideEvent[]>([]);
  const [trilha, setTrilha] = useState<PontoTrilha[]>([]);
  const [motorista, setMotorista] = useState<Motorista | null>(null);
  const [passageiro, setPassageiro] = useState<Passageiro | null>(null);
  const [veiculo, setVeiculo] = useState<Veiculo | null>(null);
  const [categoria, setCategoria] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState<string | null | undefined>(undefined);

  const { loading } = useCarregamento(() => {
    if (!id) return;
    setErro(null);
    settingsService.getAll().then((s) => setApiKey(s.GOOGLE_MAPS_API_KEY || null)).catch(() => setApiKey(null));
    return buscarCorrida(id).then(setCorrida).catch((e) => { setCorrida(null); setErro(mensagemErro(e)); });
  }, [id]);

  // Secundários: cada um falha sozinho, sem derrubar a página.
  useCarregamento((ativo) => {
    if (!corrida) return;
    return Promise.all([
      listarEventosCorrida(corrida.id).catch(() => []),
      trilhaDaCorrida(corrida.id).catch(() => []),
      corrida.motoristaId ? buscarMotorista(corrida.motoristaId).catch(() => null) : null,
      buscarPassageiro(corrida.passageiroId).catch(() => null),
      corrida.veiculoId ? buscarVeiculo(corrida.veiculoId).catch(() => null) : null,
      corrida.categoriaId ? serviceCategoriesService.get(corrida.categoriaId).catch(() => null) : null,
    ]).then(([ev, tr, m, p, v, cat]) => {
      if (!ativo()) return;
      setEventos(ev); setTrilha(tr); setMotorista(m); setPassageiro(p); setVeiculo(v); setCategoria(cat?.name ?? null);
    });
  }, [corrida?.id]);

  const pontosTrilha = useMemo(() => trilha.filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)).map((p) => ({ lat: p.latitude, lng: p.longitude })), [trilha]);
  // Memorizados: o mapa reenquadra quando os pontos mudam, não a cada renderização.
  const paradas = useMemo(() => (corrida?.paradas ?? []).filter((p) => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))), [corrida]);
  const pontosParadas = useMemo(() => paradas.map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) })), [paradas]);
  const origem = useMemo(() => (corrida && num(corrida.origemLat) !== null && num(corrida.origemLng) !== null ? { lat: Number(corrida.origemLat), lng: Number(corrida.origemLng) } : null), [corrida]);
  const destino = useMemo(() => (corrida && num(corrida.destinoLat) !== null && num(corrida.destinoLng) !== null ? { lat: Number(corrida.destinoLat), lng: Number(corrida.destinoLng) } : null), [corrida]);

  const cabecalho = (
    <div className="space-y-1">
      <BotaoVoltar lista="/corridas-tempo-real/lista" rotulo="Voltar" />
      <h1 className="text-2xl font-bold text-white">Detalhes da Corrida</h1>
      <p className="text-sm text-neutral-400">Histórico completo: trajeto, valores, participantes e linha do tempo.</p>
    </div>
  );

  if (loading) {
    return (
      <div className="space-y-8 p-6 text-white">
        {cabecalho}<CorridasTopNav />
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]"><div className="h-96 animate-pulse rounded-xl bg-neutral-900" /><div className="h-96 animate-pulse rounded-xl bg-neutral-900" /></div>
      </div>
    );
  }
  if (!corrida) {
    return (
      <div className="space-y-8 p-6 text-white">
        {cabecalho}<CorridasTopNav />
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-6 text-sm text-neutral-400">{erro ?? "Corrida não encontrada."}</div>
      </div>
    );
  }

  const c = corrida;
  const codigo = c.id.slice(0, 8).toUpperCase();
  const finalizada = c.status === "FINALIZADA";
  const cancelada = c.status === "CANCELADA";
  const multiplicador = num(c.tarifaDinamicaMultiplicador) ?? 1;
  const pagStatus = PAGAMENTO_STATUS[c.pagamentoStatus] ?? null;

  // Linha do tempo: marcos gravados no próprio registro + eventos operacionais (sem duplicar).
  const marcos: { em: string; titulo: string; cor: string; icone: React.ReactNode }[] = [
    { em: c.createdAt, titulo: "Corrida solicitada", cor: "#3C82FF", icone: <Radio size={12} /> },
    ...(c.aceitoAt ? [{ em: c.aceitoAt, titulo: "Motorista aceitou", cor: "#A855F7", icone: <CheckCircle2 size={12} /> }] : []),
    ...(c.arrivedAt ? [{ em: c.arrivedAt, titulo: "Motorista chegou ao embarque", cor: "#38BDF8", icone: <MapPin size={12} /> }] : []),
    ...(c.iniciadoAt ? [{ em: c.iniciadoAt, titulo: "Corrida iniciada", cor: "#F59E0B", icone: <Navigation size={12} /> }] : []),
    ...(c.finalizadoAt ? [{ em: c.finalizadoAt, titulo: "Corrida finalizada", cor: "#00C896", icone: <Flag size={12} /> }] : []),
    ...(c.canceladoAt ? [{ em: c.canceladoAt, titulo: CANCELAMENTO[c.cancelamentoMotivo ?? ""] ?? "Corrida cancelada", cor: "#EF4444", icone: <Ban size={12} /> }] : []),
  ];
  const cobertos = new Set(["RIDE_ACCEPTED", "DRIVER_ARRIVED", "RIDE_STARTED", "RIDE_COMPLETED"].filter((e) =>
    (e === "RIDE_ACCEPTED" && c.aceitoAt) || (e === "DRIVER_ARRIVED" && c.arrivedAt) || (e === "RIDE_STARTED" && c.iniciadoAt) || (e === "RIDE_COMPLETED" && c.finalizadoAt)));
  const linhaDoTempo = [
    ...marcos,
    ...eventos.filter((e) => !cobertos.has(e.event)).map((e) => ({ em: e.createdAt, titulo: EVENTO_LABEL[e.event] ?? e.event, cor: "#737373", icone: <Clock size={12} /> })),
  ].sort((a, b) => new Date(a.em).getTime() - new Date(b.em).getTime());

  return (
    <div className="space-y-8 p-6 text-white">
      {cabecalho}
      <CorridasTopNav />

      {/* Identificação */}
      <section className="relative overflow-hidden rounded-xl border bg-gradient-to-b from-neutral-900 to-neutral-950 p-4 sm:p-5" style={{ borderColor: "#3C82FF40", boxShadow: "0 24px 50px -36px #3C82FF" }}>
        <CardGlow accent={cancelada ? "#EF4444" : finalizada ? "#00C896" : "#3C82FF"} secondary="#0055FF" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-0.5 font-mono text-xs text-neutral-300">#{codigo}</span>
              <CorridaStatusBadge status={c.status} />
              {categoria && <span className="rounded-full border border-[#A855F7]/40 bg-[#A855F7]/10 px-2.5 py-0.5 text-xs font-semibold text-[#C084FC]">{categoria}</span>}
            </div>
            <p className="flex min-w-0 items-start gap-2 text-sm text-neutral-200"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-400" /><span className="break-words">{c.origemEndereco}</span></p>
            <p className="flex min-w-0 items-start gap-2 text-sm text-neutral-200"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-400" /><span className="break-words">{c.destinoEndereco}</span></p>
          </div>
          <div className="shrink-0 text-left lg:text-right">
            <p className="text-xs uppercase tracking-[0.12em] text-neutral-500">{finalizada ? "Valor da corrida" : "Valor"}</p>
            <p className="text-3xl font-bold tabular-nums">{num(c.valorTotal) !== null ? moedaBR(c.valorTotal) : <SemInformacao />}</p>
            <p className="text-xs text-neutral-500">Solicitada em {dataHora(c.createdAt)}</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador icone={<RouteIcon size={18} />} cor="#3C82FF" rotulo="Distância" valor={num(c.distanciaKm) !== null ? `${Number(c.distanciaKm).toFixed(1)} km` : null} detalhe={pontosTrilha.length > 1 ? `${pontosTrilha.length} pontos de GPS registrados` : "sem trilha de GPS"} />
        <Indicador icone={<Clock size={18} />} cor="#F59E0B" rotulo="Duração" valor={c.duracaoMinutos != null ? `${c.duracaoMinutos} min` : duracaoEntre(c.iniciadoAt, c.finalizadoAt)} detalhe={c.iniciadoAt ? `início às ${new Date(c.iniciadoAt).toLocaleTimeString("pt-BR", { timeStyle: "short" })}` : "não iniciada"} />
        <Indicador icone={<Wallet size={18} />} cor="#00C896" rotulo="Ganho do motorista" valor={num(c.valorMotorista) !== null ? moedaBR(c.valorMotorista) : null} detalhe={finalizada ? "repasse da corrida" : "só em corrida finalizada"} />
        <Indicador icone={<Gauge size={18} />} cor="#A855F7" rotulo="Tarifa dinâmica" valor={multiplicador !== 1 ? `${multiplicador.toFixed(2).replace(".", ",")}×` : "Normal"} detalhe={num(c.tarifaDinamicaValorFixo) ? `+ ${moedaBR(c.tarifaDinamicaValorFixo)} fixo` : "sem acréscimo fixo"} />
      </div>

      {/* Mapa + valores */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Cartao titulo="Trajeto" icone={<MapPin size={14} />}>
          <div className="h-[420px] overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950">
            <CorridaTrajetoMap apiKey={apiKey} origem={origem} destino={destino} trilha={pontosTrilha} paradas={pontosParadas} />
          </div>
          {/* Legenda */}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-neutral-400">
            <span className="flex items-center gap-1.5"><span className="h-1 w-5 rounded-full bg-[#0055FF]" style={pontosTrilha.length > 1 ? { background: "#93B4FF", opacity: 0.6 } : undefined} /> Rota completa pelas ruas{paradas.length ? ", com as paradas" : ""}</span>
            {pontosTrilha.length > 1 && <span className="flex items-center gap-1.5"><span className="h-1 w-5 rounded-full bg-[#00C896]" /> Caminho real percorrido (GPS)</span>}
            <span className="flex items-center gap-1.5"><b className="text-neutral-200">O</b> origem · <b className="text-neutral-200">D</b> destino{paradas.length ? <> · <b className="text-neutral-200">1, 2…</b> paradas</> : null}</span>
          </div>
          {/* Itinerário */}
          <ol className="mt-3 space-y-2 border-t border-neutral-800 pt-3 text-xs">
            <li className="flex gap-2.5"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-[10px] font-bold text-emerald-300">O</span><span className="break-words text-neutral-300">{c.origemEndereco}</span></li>
            {paradas.map((p, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-[10px] font-bold text-amber-300">{i + 1}</span>
                <span className="break-words text-neutral-300">{p.endereco}{p.chegadaAt && <span className="text-neutral-500"> · chegada {new Date(p.chegadaAt).toLocaleTimeString("pt-BR", { timeStyle: "short" })}</span>}</span>
              </li>
            ))}
            <li className="flex gap-2.5"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-500/15 text-[10px] font-bold text-rose-300">D</span><span className="break-words text-neutral-300">{c.destinoEndereco}</span></li>
          </ol>
        </Cartao>

        <div className="relative overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-4" style={{ boxShadow: "0 16px 40px -28px #00C89666" }}>
          <CardGlow accent="#00C896" />
          <div className="relative">
            <ReciboCorrida
              corrida={c}
              passageiro={passageiro?.name}
              motorista={motorista?.name}
              veiculo={veiculo ? `${veiculo.marca} ${veiculo.modelo}` : null}
              placa={veiculo?.placa}
              categoria={categoria}
            />
            {pagStatus && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2 text-sm">
                <span className="flex items-center gap-2 text-neutral-300"><CreditCard size={15} className="text-neutral-500" /> {c.pagamentoMetodo ? PAGAMENTO[c.pagamentoMetodo] ?? c.pagamentoMetodo : <SemInformacao />}</span>
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${pagStatus.cls}`}>{pagStatus.rotulo}</span>
              </div>
            )}
            {cancelada && c.multaCancelamentoMotivo && (
              <p className="mt-3 rounded-lg border border-amber-800/40 bg-amber-950/20 p-2.5 text-xs text-amber-300">Motivo da multa: {c.multaCancelamentoMotivo}</p>
            )}
          </div>
        </div>
      </div>

      {cancelada && (
        <div className="flex items-start gap-2 rounded-xl border border-red-800/40 bg-red-950/20 p-3.5 text-sm text-red-300">
          <Ban size={16} className="mt-0.5 shrink-0" />
          <span><b>{CANCELAMENTO[c.cancelamentoMotivo ?? ""] ?? "Corrida cancelada"}</b>{c.canceladoAt ? ` em ${dataHora(c.canceladoAt)}` : ""}{c.cancelamentoDescricao ? ` — ${c.cancelamentoDescricao}` : ""}</span>
        </div>
      )}

      {/* Participantes + linha do tempo */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Cartao titulo="Participantes" icone={<UserRound size={14} />} cor="#A855F7">
          <div className="space-y-2.5">
            <Pessoa papel="Passageiro" nome={passageiro?.name} foto={passageiro?.profilePhotoUrl} cor="#00C896" para={passageiro ? `/passageiros/${passageiro.id}` : undefined} vazio="Cadastro do passageiro indisponível." />
            <Pessoa
              papel="Motorista"
              nome={motorista?.name}
              foto={motorista?.profilePhotoUrl}
              cor="#3C82FF"
              para={motorista ? `/motoristas/${motorista.id}` : undefined}
              vazio={c.motoristaId ? "Cadastro do motorista indisponível." : "Nenhum motorista aceitou esta corrida."}
              extra={motorista?.phone ? <p className="text-xs text-neutral-500">{motorista.phone}</p> : undefined}
            />
            {veiculo ? (
              <Link to={`/veiculos/${veiculo.id}`} className="group flex items-center gap-3 rounded-lg border border-neutral-800 bg-neutral-950/60 p-3 transition hover:border-neutral-700">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#3C82FF]/10 text-[#6B9BFF]"><Car size={20} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">Veículo</p>
                  <p className="truncate font-semibold text-white transition group-hover:text-[#6B9BFF]">{veiculo.marca} {veiculo.modelo} <span className="font-normal text-neutral-500">{veiculo.cor}</span></p>
                </div>
                <PlacaVeiculo valor={veiculo.placa} tamanho="sm" />
              </Link>
            ) : c.veiculoId ? <p className="text-xs text-neutral-500">Cadastro do veículo indisponível.</p> : null}
          </div>
        </Cartao>

        <Cartao titulo="Linha do tempo" icone={<Clock size={14} />} cor="#F59E0B">
          <ol className="relative space-y-3.5 border-l border-neutral-800 pl-5">
            {linhaDoTempo.map((m, i) => (
              <li key={`${m.titulo}-${m.em}-${i}`} className="relative">
                <span className="absolute -left-[29px] top-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-neutral-950 text-white" style={{ background: m.cor }}>{m.icone}</span>
                <p className="text-sm font-medium text-neutral-200">{m.titulo}</p>
                <p className="text-xs text-neutral-500">{dataHora(m.em)}</p>
              </li>
            ))}
          </ol>
          {c.aceitoAt && <p className="mt-4 text-xs text-neutral-500">Tempo até o aceite: <b className="text-neutral-300">{duracaoEntre(c.createdAt, c.aceitoAt)}</b>{c.arrivedAt && c.aceitoAt ? <> · até a chegada: <b className="text-neutral-300">{duracaoEntre(c.aceitoAt, c.arrivedAt)}</b></> : null}</p>}
        </Cartao>
      </div>

      <GrupoCampos icone={<Star size={15} />} titulo="Avaliações e observações">
        <Campo rotulo="Nota dada ao motorista" valor={num(c.ratingMotorista) !== null ? `${Number(c.ratingMotorista).toFixed(1)} ★` : null} />
        <Campo rotulo="Nota dada ao passageiro" valor={num(c.ratingPassageiro) !== null ? `${Number(c.ratingPassageiro).toFixed(1)} ★` : null} />
        <Campo rotulo="Comentário do passageiro" valor={c.comentarioPassageiro} className="sm:col-span-2" />
        <Campo rotulo="Observação na solicitação" valor={c.observacaoPassageiro} className="sm:col-span-2 xl:col-span-4" />
      </GrupoCampos>

      <GrupoCampos icone={<ShieldCheck size={15} />} titulo="Operação">
        <Campo rotulo="Código da corrida" valor={<span className="font-mono">{c.id}</span>} umaLinha className="sm:col-span-2" />
        <Campo rotulo="Método de despacho" valor={c.metodoDespacho} />
        <Campo rotulo="Ondas de busca" valor={c.dispatchWave ? String(c.dispatchWave) : null} />
        <Campo rotulo="Raio de busca final" valor={num(c.raioAtualKm) !== null ? `${Number(c.raioAtualKm).toFixed(1)} km` : null} />
        <Campo rotulo="Aprovação operacional" valor={c.aprovacaoOperacionalStatus && c.aprovacaoOperacionalStatus !== "NAO_REQUERIDA" ? `${c.aprovacaoOperacionalStatus.charAt(0)}${c.aprovacaoOperacionalStatus.slice(1).toLowerCase()}${c.aprovacaoOperacionalMotivo ? ` — ${c.aprovacaoOperacionalMotivo}` : ""}` : "Não requerida"} />
        <Campo rotulo="Última atualização" valor={dataHora(c.updatedAt)} />
        {eventos.length === 0 && <Campo rotulo="Eventos operacionais" valor={<span className="flex items-center gap-1.5 text-neutral-400"><MessageSquare size={13} /> Nenhum evento registrado</span>} />}
      </GrupoCampos>
    </div>
  );
};

export default DetalheCorrida;
