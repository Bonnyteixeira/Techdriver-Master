import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  BadgeCheck, CalendarClock, Car, Download, Edit3, ExternalLink, FileText, Layers, MapPin, Phone, ShieldAlert, Sparkles, Star, UserRound, UserX,
} from "lucide-react";
import { BotaoVoltar, Campo, GrupoCampos, Indicador, SemInformacao, dataBR, dataPassou } from "../../../../components/PerfilPessoa";
import { CardGlow } from "../../../../components/ui/card-glow";
import { buscarVeiculo, Veiculo, VeiculoCategoria } from "../../../../services/veiculos.service";
import { buscarMotorista, Motorista } from "../../../../services/motoristas.service";
import { serviceCategoriesService } from "../../../../services/service-categories.service";
import {
  categoriasPermitidasVeiculoService, CategoriasPermitidasVeiculo, detalhesExtrasVeiculoService, DetalhesExtrasVeiculo,
} from "../../../../services/veiculos-mock.service";
import { MotoristaStatusBadge, StarRating } from "../../../motoristas/components/shared";
import { PlacaVeiculo, VeiculosTopNav, VeiculoStatusBadge } from "../../components/shared";
import { GaleriaVeiculo } from "../../components/GaleriaVeiculo";
import { carregarFotosServidor, FotoGaleria, fotosLegadas, usePosicoesFoto } from "../../components/fotos";
import { useCarregamento } from "../../../../hooks/useCarregamento";

/* Detalhes do veículo — todos os dados do cadastro, as fotos cadastradas e o
   motorista vinculado. Nada é inventado: campo sem registro aparece como
   "Não informado"; dados que o formulário guarda só neste navegador
   (características, categorias marcadas) são identificados como tal. */

const LISTA = "/veiculos/lista";
const TIPO = "MOTORISTA" as const; // azul do módulo nos blocos de campos

const CATEGORIA: Record<VeiculoCategoria, string> = {
  ECONOMICO: "Econômico", CONFORTO: "Conforto", PREMIUM: "Premium", SUV: "SUV", VAN: "Van", MOTO: "Moto",
};
const CARROCERIA: Record<string, string> = {
  SEDAN: "Sedã", SUV: "SUV", MINIVAN: "Minivan", UTILITARIO: "Utilitário", MOTO: "Moto", COMPACTO: "Compacto",
};

const mensagemErro = (e: unknown) => {
  const status = (e as { response?: { status?: number } })?.response?.status;
  if (status === 403) return "Você não tem permissão para ver os detalhes deste veículo. A consulta completa é restrita à gestão da franquia dona do cadastro e à Matriz.";
  if (status === 404 || status === 400) return "Veículo não encontrado — o cadastro pode ter sido excluído.";
  return "Não foi possível carregar o veículo agora. Tente novamente em instantes.";
};

/** Documento digitalizado: data URL baixa; endereço http(s) abre em nova aba; qualquer outra coisa não vira link. */
const LinkDocumento: React.FC<{ url?: string | null; nome: string }> = ({ url, nome }) => {
  if (!url) return <SemInformacao />;
  if (url.startsWith("data:")) {
    return <a href={url} download={nome} className="inline-flex items-center gap-1.5 text-[#6B9BFF] transition hover:text-white"><Download size={13} /> Baixar arquivo</a>;
  }
  if (/^(https?:\/\/|\/)/i.test(url)) {
    return <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[#6B9BFF] transition hover:text-white"><ExternalLink size={13} /> Abrir documento</a>;
  }
  return <span className="text-neutral-400">Arquivo registrado</span>;
};

const simNao = (v: boolean | undefined) => (v === undefined ? null : v ? "Sim" : "Não");

const VisualizarVeiculo: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [veiculo, setVeiculo] = useState<Veiculo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [extras, setExtras] = useState<DetalhesExtrasVeiculo | null>(null);
  const [categorias, setCategorias] = useState<CategoriasPermitidasVeiculo | null>(null);
  const [categoriaCorrida, setCategoriaCorrida] = useState<string | null>(null);
  const [motorista, setMotorista] = useState<Motorista | null>(null);
  const [erroMotorista, setErroMotorista] = useState<string | null>(null);
  const [fotosServidor, setFotosServidor] = useState<Record<string, string>>({});
  const urlsCriadas = useRef<string[]>([]);
  useEffect(() => () => urlsCriadas.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const { posicoes, carregando: carregandoPosicoes } = usePosicoesFoto();

  const { loading } = useCarregamento(() => {
    if (!id) return;
    setErro(null);
    return Promise.all([buscarVeiculo(id), detalhesExtrasVeiculoService.buscar(id), categoriasPermitidasVeiculoService.buscar(id)])
      .then(([v, ext, cats]) => { setVeiculo(v); setExtras(ext); setCategorias(cats); })
      .catch((e) => { setVeiculo(null); setErro(mensagemErro(e)); });
  }, [id]);

  // Secundários: falha em qualquer um não derruba a página.
  const { loading: carregandoFotos } = useCarregamento((ativo) => {
    if (!veiculo) return;
    return carregarFotosServidor(veiculo.id).catch(() => ({})).then((f) => {
      const urls = Object.values(f).filter((u): u is string => !!u);
      urlsCriadas.current.push(...urls);
      if (ativo()) setFotosServidor(f);
    });
  }, [veiculo?.id]);

  const { loading: carregandoMotorista } = useCarregamento((ativo) => {
    setMotorista(null); setErroMotorista(null); setCategoriaCorrida(null);
    if (!veiculo) return;
    const tarefas: Promise<unknown>[] = [];
    if (veiculo.motoristaId) {
      tarefas.push(buscarMotorista(veiculo.motoristaId)
        .then((m) => { if (ativo()) setMotorista(m); })
        .catch((e) => {
          const st = (e as { response?: { status?: number } })?.response?.status;
          if (ativo()) setErroMotorista(st === 404 ? "O motorista vinculado não foi encontrado — o cadastro dele pode ter sido excluído." : st === 403 ? "Sem permissão para ver o cadastro deste motorista." : "Não foi possível carregar o motorista agora.");
        }));
    }
    if (veiculo.serviceCategoryId) {
      tarefas.push(serviceCategoriesService.get(veiculo.serviceCategoryId).then((c) => { if (ativo()) setCategoriaCorrida(c?.name ?? null); }).catch(() => undefined));
    }
    return Promise.all(tarefas);
  }, [veiculo?.id, veiculo?.motoristaId, veiculo?.serviceCategoryId]);

  // Galeria: principal (fotoUrl) + servidor; foto antiga só do navegador entra onde o servidor não tem.
  const fotos: FotoGaleria[] = useMemo(() => {
    if (!veiculo) return [];
    const legadas = fotosLegadas(extras);
    return (posicoes ?? []).flatMap((p): FotoGaleria[] => {
      if (p.principal) return veiculo.fotoUrl ? [{ tipo: p.tipo, rotulo: p.rotulo, url: veiculo.fotoUrl }] : [];
      const doServidor = fotosServidor[p.tipo];
      if (doServidor) return [{ tipo: p.tipo, rotulo: p.rotulo, url: doServidor }];
      const local = legadas[p.tipo];
      return local ? [{ tipo: p.tipo, rotulo: p.rotulo, url: local, local: true }] : [];
    });
  }, [veiculo, extras, fotosServidor, posicoes]);

  const cabecalho = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <BotaoVoltar lista={LISTA} rotulo="Voltar para Veículos" />
        <h1 className="text-2xl font-bold text-white">Detalhes do Veículo</h1>
        <p className="text-sm text-neutral-400">Cadastro completo, fotos e motorista vinculado.</p>
      </div>
      {veiculo && (
        <button onClick={() => navigate(`/veiculos/${veiculo.id}/editar`)} className="inline-flex items-center gap-1.5 self-start rounded-lg bg-[#0055FF] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] sm:self-auto">
          <Edit3 size={15} /> Editar
        </button>
      )}
    </div>
  );

  if (loading) {
    return (
      <div className="space-y-8 p-6 text-white">
        {cabecalho}<VeiculosTopNav />
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="h-80 animate-pulse rounded-xl bg-neutral-900" />
          <div className="h-80 animate-pulse rounded-xl bg-neutral-900" />
        </div>
      </div>
    );
  }
  if (!veiculo) {
    return (
      <div className="space-y-8 p-6 text-white">
        {cabecalho}<VeiculosTopNav />
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-6 text-sm text-neutral-400">{erro ?? "Veículo não encontrado."}</div>
      </div>
    );
  }

  const v = veiculo;
  const vistoriaVencida = dataPassou(v.vistoriaExpiry);
  const seguroVencido = dataPassou(v.seguroExpiry);
  const categoriasMarcadas = categorias
    ? [categorias.economico && "Econômico", categorias.executivo && "Executivo", categorias.suv && "SUV", categorias.taxi && "Táxi", categorias.moto && "Moto"].filter(Boolean) as string[]
    : null;

  return (
    <div className="space-y-8 p-6 text-white">
      {cabecalho}
      <VeiculosTopNav />

      {/* Identificação */}
      <section className="relative overflow-hidden rounded-xl border bg-gradient-to-b from-neutral-900 to-neutral-950 p-4 sm:p-5" style={{ borderColor: "#3C82FF40", boxShadow: "0 24px 50px -36px #3C82FF" }}>
        <CardGlow accent="#3C82FF" secondary="#0055FF" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3C82FF]/40 bg-[#3C82FF]/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B9BFF]"><Car size={13} /> Veículo</span>
            <h2 className="break-words text-xl font-semibold sm:text-2xl">{v.marca} {v.modelo}{extras?.versao ? <span className="text-neutral-400"> {extras.versao}</span> : null}</h2>
            <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-400">
              <VeiculoStatusBadge status={v.status} />
              <span>{v.ano}</span><span className="text-neutral-700">•</span>
              <span>{v.cor}</span><span className="text-neutral-700">•</span>
              <span>{CATEGORIA[v.categoria] ?? v.categoria}</span>
            </div>
          </div>
          <PlacaVeiculo valor={v.placa} tamanho="lg" />
        </div>
      </section>

      {v.blockReason && (
        <div className="flex items-start gap-2 rounded-xl border border-red-800/40 bg-red-950/20 p-3.5 text-sm text-red-300">
          <ShieldAlert size={16} className="mt-0.5 shrink-0" /><span><span className="font-semibold">Motivo da restrição atual:</span> {v.blockReason}</span>
        </div>
      )}

      {/* Fotos + motorista */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <GaleriaVeiculo fotos={fotos} posicoes={posicoes ?? []} carregando={carregandoFotos || carregandoPosicoes} />
        <MotoristaVinculado motorista={motorista} temVinculo={!!v.motoristaId} carregando={carregandoMotorista} erro={erroMotorista} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador icone={<BadgeCheck size={18} />} cor={vistoriaVencida ? "#EF4444" : "#00C896"} rotulo="Vistoria" valor={dataBR(v.vistoriaExpiry)} detalhe={!v.vistoriaExpiry ? "vencimento não cadastrado" : vistoriaVencida ? "vistoria vencida" : "dentro da validade"} />
        <Indicador icone={<ShieldAlert size={18} />} cor={seguroVencido ? "#EF4444" : "#00C896"} rotulo="Seguro" valor={dataBR(v.seguroExpiry)} detalhe={!v.seguroExpiry ? "vencimento não cadastrado" : seguroVencido ? "seguro vencido" : "dentro da validade"} />
        <Indicador icone={<Layers size={18} />} cor="#A855F7" rotulo="Categoria de corrida" valor={categoriaCorrida ?? (v.serviceCategoryId ? "…" : null)} detalhe={v.serviceCategoryId ? "usada pelo despacho e pelo app" : "sem categoria dinâmica"} />
        <Indicador icone={<CalendarClock size={18} />} cor="#F59E0B" rotulo="Cadastrado em" valor={dataBR(v.createdAt)} detalhe={`atualizado em ${dataBR(v.updatedAt) ?? "—"}`} />
      </div>

      <GrupoCampos tipo={TIPO} icone={<Car size={15} />} titulo="Dados do veículo">
        <Campo rotulo="Placa" valor={v.placa} />
        <Campo rotulo="RENAVAM" valor={v.renavam} />
        <Campo rotulo="Chassi" valor={v.chassi} umaLinha />
        <Campo rotulo="Marca" valor={v.marca} />
        <Campo rotulo="Modelo" valor={v.modelo} />
        <Campo rotulo="Versão" valor={extras?.versao} />
        <Campo rotulo="Ano de fabricação" valor={v.ano} />
        <Campo rotulo="Ano do modelo" valor={extras?.anoModelo} />
        <Campo rotulo="Cor" valor={v.cor} />
        <Campo rotulo="Carroceria" valor={v.carroceria ? CARROCERIA[v.carroceria] ?? v.carroceria : null} />
        <Campo rotulo="Faixa comercial" valor={CATEGORIA[v.categoria] ?? v.categoria} />
        <Campo rotulo="Situação" valor={<VeiculoStatusBadge status={v.status} />} />
      </GrupoCampos>

      <GrupoCampos tipo={TIPO} icone={<Sparkles size={15} />} titulo="Características">
        <Campo rotulo="Portas" valor={extras?.quantidadePortas} />
        <Campo rotulo="Lugares" valor={extras?.quantidadeLugares} />
        <Campo rotulo="Ar-condicionado" valor={simNao(extras?.arCondicionado)} />
        <Campo rotulo="Porta-malas grande" valor={simNao(extras?.portaMalasGrande)} />
        <Campo rotulo="Acessibilidade" valor={simNao(extras?.acessibilidade)} />
        <Campo
          rotulo="Categorias permitidas"
          className="sm:col-span-2 xl:col-span-3"
          valor={categoriasMarcadas === null ? null : categoriasMarcadas.length ? (
            <span className="flex flex-wrap gap-1.5">{categoriasMarcadas.map((c) => <span key={c} className="rounded-full border border-emerald-800/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">{c}</span>)}</span>
          ) : "Nenhuma marcada"}
        />
      </GrupoCampos>
      {(extras || categorias) && (
        <p className="-mt-5 px-1 text-[11px] text-neutral-600">Características e categorias permitidas são registradas pelo formulário do painel neste navegador.</p>
      )}

      <GrupoCampos tipo={TIPO} icone={<FileText size={15} />} titulo="Documentos e registro">
        <Campo rotulo="CRLV" valor={<LinkDocumento url={v.crlvUrl} nome={`crlv-${v.placa}`} />} />
        <Campo rotulo="Laudo de vistoria" valor={<LinkDocumento url={v.vistoriaUrl} nome={`vistoria-${v.placa}`} />} />
        <Campo rotulo="Vencimento da vistoria" valor={dataBR(v.vistoriaExpiry)} />
        <Campo rotulo="Vencimento do seguro" valor={dataBR(v.seguroExpiry)} />
        <Campo rotulo="Cadastrado em" valor={dataBR(v.createdAt)} />
        <Campo rotulo="Última atualização" valor={dataBR(v.updatedAt)} />
      </GrupoCampos>
    </div>
  );
};

/* ─── Motorista vinculado ─────────────────────────────────────────────── */

const MotoristaVinculado: React.FC<{ motorista: Motorista | null; temVinculo: boolean; carregando: boolean; erro: string | null }> = ({ motorista: m, temVinculo, carregando, erro }) => {
  const [fotoFalhou, setFotoFalhou] = useState(false);
  const cor = "#00C896";
  const casca = (conteudo: React.ReactNode) => (
    <section className="relative flex flex-col overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-4" style={{ boxShadow: `0 16px 40px -26px ${cor}55` }}>
      <CardGlow accent={cor} />
      <h2 className="relative mb-3 text-sm font-semibold uppercase tracking-[0.12em] text-neutral-300">Motorista vinculado</h2>
      <div className="relative flex flex-1 flex-col">{conteudo}</div>
    </section>
  );

  if (!temVinculo) {
    return casca(
      <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-700 px-4 py-10 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-800 text-neutral-500"><UserX size={22} /></span>
        <p className="text-sm font-semibold text-neutral-200">Sem motorista vinculado</p>
        <p className="max-w-xs text-xs text-neutral-500">Este veículo não está vinculado a nenhum motorista. O vínculo é feito em Editar → Motorista Responsável.</p>
      </div>,
    );
  }
  if (carregando) return casca(<div className="flex-1 animate-pulse rounded-xl bg-neutral-800/50" style={{ minHeight: 240 }} />);
  if (!m) return casca(<p className="rounded-xl border border-amber-800/40 bg-amber-950/20 p-3.5 text-sm text-amber-300">{erro ?? "Motorista não encontrado."}</p>);

  const cnhVencida = dataPassou(m.cnhExpiry);
  const linha = (icone: React.ReactNode, rotulo: string, valor: React.ReactNode) => (
    <div className="flex items-start gap-2.5 py-2">
      <span className="mt-0.5 text-neutral-500">{icone}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-[0.12em] text-neutral-500">{rotulo}</p>
        <div className="break-words text-sm text-neutral-200">{valor === null || valor === undefined || valor === "" ? <SemInformacao /> : valor}</div>
      </div>
    </div>
  );

  return casca(
    <>
      <div className="flex items-center gap-3.5">
        {m.profilePhotoUrl && !fotoFalhou ? (
          <img src={m.profilePhotoUrl} alt={`Foto de ${m.name}`} onError={() => setFotoFalhou(true)} className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-2 ring-[#00C896]/40" />
        ) : (
          <div role="img" aria-label={`${m.name} não tem foto cadastrada`} className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-neutral-800 text-[#00C896] ring-2 ring-[#00C896]/20">
            <span className="text-2xl font-bold">{m.name.trim().charAt(0).toUpperCase() || "?"}</span>
          </div>
        )}
        <div className="min-w-0">
          <p className="break-words text-base font-semibold text-white">{m.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2"><MotoristaStatusBadge status={m.status} /><StarRating value={m.rating} /></div>
        </div>
      </div>

      <div className="mt-3 divide-y divide-neutral-800/80">
        {linha(<UserRound size={14} />, "CPF", m.cpf)}
        {linha(<Phone size={14} />, "Contato", m.phone || m.email ? <>{m.phone && <span className="block">{m.phone}</span>}{m.email && <span className="block truncate text-neutral-400" title={m.email}>{m.email}</span>}</> : null)}
        {linha(<BadgeCheck size={14} />, "CNH", m.cnhNumber || m.cnhCategory || m.cnhExpiry ? (
          <span>
            {[m.cnhNumber, m.cnhCategory && `Cat. ${m.cnhCategory}`].filter(Boolean).join(" · ") || "—"}
            {m.cnhExpiry && <span className={`block text-xs ${cnhVencida ? "text-red-400" : "text-neutral-500"}`}>{cnhVencida ? "Vencida em" : "Válida até"} {dataBR(m.cnhExpiry)}</span>}
          </span>
        ) : null)}
        {linha(<MapPin size={14} />, "Cidade", m.city ? `${m.city}${m.state ? ` / ${m.state}` : ""}` : null)}
        {linha(<Star size={14} />, "Corridas", `${m.totalRides.toLocaleString("pt-BR")} na plataforma`)}
      </div>

      <div className="mt-auto pt-4">
        <Link to={`/motoristas/${m.id}`} className="group flex items-center justify-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm font-semibold text-neutral-200 transition hover:border-[#00C896]/60 hover:text-white">
          Ver perfil completo <ExternalLink size={13} className="transition group-hover:translate-x-0.5" />
        </Link>
      </div>
    </>,
  );
};

export default VisualizarVeiculo;
