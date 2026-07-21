import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Send, Save, X, Users2, CheckCircle2 } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { Input } from "../../../../components/ui/input";
import { Textarea } from "../../../../components/ui/textarea";
import { Checkbox } from "../../../../components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { fmtNum } from "../../../../lib/utils";
import { estatisticasMotoristas, listarMotoristas } from "../../../../services/motoristas.service";
import { estatisticasPassageiros, listarPassageiros } from "../../../../services/passageiros.service";
import { listarCidades, City } from "../../../../services/cities.service";
import { serviceCategoriesService, ServiceCategory } from "../../../../services/service-categories.service";
import {
  notificacoesService, modelosService, TIPOS_DESTINATARIO, TipoDestinatario, TipoEnvio,
  CriteriosSegmentacao, criteriosVazios, CATEGORIAS_MODELO, CategoriaModelo, Notificacao, ModeloNotificacao,
} from "../../../../services/central-notificacoes-mock.service";
import { CentralNotifPageHeader, CentralNotifTopNav, SectionCard, ImageUploadArea, NotificationPreviewCard } from "../../components/shared";

const NovaNotificacao: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const rede = useRedeVisao();
  const state = location.state as { duplicar?: Notificacao; modelo?: ModeloNotificacao } | null;
  const duplicarDe = state?.duplicar ?? null;
  const modeloDe = state?.modelo ?? null;
  const prefil = duplicarDe ?? modeloDe;

  const [tipoEnvio, setTipoEnvio] = useState<TipoEnvio>("AGORA");
  const [destinatarioTipo, setDestinatarioTipo] = useState<TipoDestinatario>(duplicarDe?.destinatarioTipo ?? "TODOS_USUARIOS");
  const [criterios, setCriterios] = useState<CriteriosSegmentacao>(duplicarDe?.criterios ?? criteriosVazios());

  const [titulo, setTitulo] = useState(prefil?.titulo ?? "");
  const [mensagem, setMensagem] = useState(prefil?.mensagem ?? "");
  const [imagem, setImagem] = useState<string | null>(prefil?.imagem ?? null);
  const [imagemNome, setImagemNome] = useState<string | null>(prefil?.imagemNome ?? null);
  const [urlDestino, setUrlDestino] = useState(duplicarDe?.urlDestino ?? "");

  const [dataAgendada, setDataAgendada] = useState("");
  const [horaAgendada, setHoraAgendada] = useState("");

  const [statsMotoristas, setStatsMotoristas] = useState({ total: 0, ativos: 0 });
  const [statsPassageiros, setStatsPassageiros] = useState({ total: 0, ativos: 0 });
  const [cidades, setCidades] = useState<City[]>([]);
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [audiencia, setAudiencia] = useState<number | null>(null);
  const [calculandoAudiencia, setCalculandoAudiencia] = useState(false);

  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [salvandoModelo, setSalvandoModelo] = useState(false);
  const [nomeModelo, setNomeModelo] = useState("");
  const [categoriaModelo, setCategoriaModelo] = useState<CategoriaModelo>("Comunicado");
  const [modeloSalvo, setModeloSalvo] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    Promise.all([
      estatisticasMotoristas(rede.tenantId),
      estatisticasPassageiros(rede.tenantId),
      listarCidades({ tenantId: rede.tenantId }).catch(() => []),
      serviceCategoriesService.list(rede.tenantId).catch(() => []),
    ]).then(([mot, pax, ct, cat]) => {
      setStatsMotoristas({ total: mot.total, ativos: mot.ativos });
      setStatsPassageiros({ total: pax.total, ativos: pax.ativos });
      setCidades(ct);
      setCategorias(cat);
    });
  }, [rede.tenantId]);

  useEffect(() => {
    let cancelado = false;
    setCalculandoAudiencia(true);
    (async () => {
      let total = 0;
      if (destinatarioTipo === "TODOS_USUARIOS") total = statsMotoristas.total + statsPassageiros.total;
      else if (destinatarioTipo === "TODOS_MOTORISTAS") total = statsMotoristas.total;
      else if (destinatarioTipo === "TODOS_PASSAGEIROS") total = statsPassageiros.total;
      else if (destinatarioTipo === "MOTORISTAS") total = statsMotoristas.ativos;
      else if (destinatarioTipo === "PASSAGEIROS") total = statsPassageiros.ativos;
      else if (destinatarioTipo === "SEGMENTACAO_PERSONALIZADA") {
        const tenantIds = rede.isMaster && criterios.franquiaIds.length > 0 ? criterios.franquiaIds : [rede.tenantId];
        let contagem = 0;
        for (const tId of tenantIds) {
          const [motRes, paxRes] = await Promise.all([
            criterios.publico !== "PASSAGEIROS" ? listarMotoristas({ tenantId: tId, status: criterios.status === "ATIVOS" ? "ATIVO" : criterios.status === "INATIVOS" ? "INATIVO" : undefined, limit: 500 }) : Promise.resolve({ data: [], meta: { total: 0, page: 1, limit: 0, totalPages: 0 } }),
            criterios.publico !== "MOTORISTAS" ? listarPassageiros({ tenantId: tId, status: criterios.status === "ATIVOS" ? "ATIVO" : criterios.status === "INATIVOS" ? "INATIVO" : undefined, limit: 500 }) : Promise.resolve({ data: [], meta: { total: 0, page: 1, limit: 0, totalPages: 0 } }),
          ]);
          const filtrarCidade = <T extends { city?: string | null }>(lista: T[]) => criterios.cidades.length > 0 ? lista.filter((i) => i.city && criterios.cidades.includes(i.city)) : lista;
          const filtrarData = <T extends { createdAt: string }>(lista: T[]) => criterios.cadastradoApos ? lista.filter((i) => new Date(i.createdAt) >= new Date(criterios.cadastradoApos!)) : lista;
          const filtrarUso = <T extends { totalRides: number }>(lista: T[]) => lista.filter((i) =>
            (criterios.faixaUtilizacaoMin === null || i.totalRides >= criterios.faixaUtilizacaoMin) &&
            (criterios.faixaUtilizacaoMax === null || i.totalRides <= criterios.faixaUtilizacaoMax));
          contagem += filtrarUso(filtrarData(filtrarCidade(motRes.data))).length + filtrarUso(filtrarData(filtrarCidade(paxRes.data))).length;
        }
        total = contagem;
      }
      if (!cancelado) { setAudiencia(total); setCalculandoAudiencia(false); }
    })();
    return () => { cancelado = true; };
  }, [destinatarioTipo, criterios, statsMotoristas, statsPassageiros, rede.isMaster, rede.tenantId]);

  const formValido = titulo.trim().length > 0 && mensagem.trim().length > 0 && (tipoEnvio === "AGORA" || (dataAgendada && horaAgendada));

  const toggleEmLista = (lista: string[], valor: string) => lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];

  const enviar = async () => {
    if (!formValido) return;
    setErro("");
    setEnviando(true);
    try {
      await notificacoesService.create({
        tenantId: rede.tenantId ?? "REDE",
        titulo: titulo.trim(),
        mensagem: mensagem.trim(),
        imagem, imagemNome,
        urlDestino: urlDestino.trim() || null,
        tipoEnvio,
        dataAgendada: tipoEnvio === "AGENDADO" ? dataAgendada : null,
        horaAgendada: tipoEnvio === "AGENDADO" ? horaAgendada : null,
        destinatarioTipo,
        segmentacaoNome: destinatarioTipo === "SEGMENTACAO_PERSONALIZADA" ? "Segmentação Personalizada" : null,
        criterios: destinatarioTipo === "SEGMENTACAO_PERSONALIZADA" ? criterios : null,
        destinatariosCount: audiencia ?? 0,
      });
      setEnviado(true);
      setTimeout(() => navigate(tipoEnvio === "AGORA" ? "/central-notificacoes/historico" : "/central-notificacoes/agendamentos"), 900);
    } catch {
      setErro("Não foi possível processar o envio. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  };

  const salvarModelo = async () => {
    if (!nomeModelo.trim() || !titulo.trim() || !mensagem.trim()) return;
    await modelosService.create({
      tenantId: rede.tenantId ?? "REDE", nome: nomeModelo.trim(), categoria: categoriaModelo,
      titulo: titulo.trim(), mensagem: mensagem.trim(), imagem, imagemNome,
    });
    setSalvandoModelo(false);
    setModeloSalvo(true);
    setNomeModelo("");
    setTimeout(() => setModeloSalvo(false), 2500);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralNotifPageHeader
        title="Nova Notificação"
        subtitle={duplicarDe ? `Duplicado de "${duplicarDe.titulo}" — ajuste e envie novamente.` : modeloDe ? `Preenchido a partir do modelo "${modeloDe.nome}".` : "Monte, segmente e envie (ou agende) uma campanha Push."}
        back
      />
      <CentralNotifTopNav />
      <RedeVisaoBar />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <SectionCard title="Tipo de Envio">
            <div className="flex flex-wrap gap-4">
              {(["AGORA", "AGENDADO"] as TipoEnvio[]).map((t) => (
                <label key={t} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="radio" name="tipoEnvio" checked={tipoEnvio === t} onChange={() => setTipoEnvio(t)} className="h-4 w-4 accent-[#0055FF]" />
                  {t === "AGORA" ? "Enviar Agora" : "Agendar Envio"}
                </label>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Destinatários">
            <Select value={destinatarioTipo} onValueChange={(v) => setDestinatarioTipo(v as TipoDestinatario)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TIPOS_DESTINATARIO.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="mt-3 flex items-center gap-2 text-sm text-neutral-400">
              <Users2 size={15} className="text-[#3C82FF]" />
              {calculandoAudiencia ? "Calculando audiência..." : <>Alcança aproximadamente <span className="font-semibold text-white">{fmtNum(audiencia ?? 0)}</span> usuário(s).</>}
            </div>
          </SectionCard>

          {destinatarioTipo === "SEGMENTACAO_PERSONALIZADA" && (
            <SectionCard title="Segmentação" description="Refine o público-alvo desta campanha.">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-neutral-400">Público</label>
                  <Select value={criterios.publico} onValueChange={(v) => setCriterios((c) => ({ ...c, publico: v as CriteriosSegmentacao["publico"] }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="AMBOS">Motoristas e Passageiros</SelectItem>
                      <SelectItem value="MOTORISTAS">Somente Motoristas</SelectItem>
                      <SelectItem value="PASSAGEIROS">Somente Passageiros</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-neutral-400">Status</label>
                  <Select value={criterios.status} onValueChange={(v) => setCriterios((c) => ({ ...c, status: v as CriteriosSegmentacao["status"] }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TODOS">Ativos e Inativos</SelectItem>
                      <SelectItem value="ATIVOS">Somente Ativos</SelectItem>
                      <SelectItem value="INATIVOS">Somente Inativos</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Input label="Cadastrados a partir de" type="date" value={criterios.cadastradoApos ?? ""} onChange={(e) => setCriterios((c) => ({ ...c, cadastradoApos: e.target.value || null }))} />
                <div className="grid grid-cols-2 gap-2">
                  <Input label="Corridas — mínimo" type="number" min={0} value={criterios.faixaUtilizacaoMin ?? ""} onChange={(e) => setCriterios((c) => ({ ...c, faixaUtilizacaoMin: e.target.value ? Number(e.target.value) : null }))} />
                  <Input label="Corridas — máximo" type="number" min={0} value={criterios.faixaUtilizacaoMax ?? ""} onChange={(e) => setCriterios((c) => ({ ...c, faixaUtilizacaoMax: e.target.value ? Number(e.target.value) : null }))} />
                </div>
              </div>

              {rede.isMaster && (
                <div className="mt-4">
                  <label className="mb-1.5 block text-sm font-medium text-neutral-400">Franquias {criterios.franquiaIds.length === 0 && "(nenhuma selecionada = toda a rede)"}</label>
                  <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-neutral-800 bg-neutral-950/60 p-3 sm:grid-cols-3">
                    {rede.tenants.map((t) => (
                      <label key={t.id} className="flex cursor-pointer items-center gap-2 text-xs text-neutral-300">
                        <Checkbox checked={criterios.franquiaIds.includes(t.id)} onCheckedChange={() => setCriterios((c) => ({ ...c, franquiaIds: toggleEmLista(c.franquiaIds, t.id) }))} />
                        {t.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-4">
                <label className="mb-1.5 block text-sm font-medium text-neutral-400">Cidades {criterios.cidades.length === 0 && "(nenhuma selecionada = todas)"}</label>
                <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-neutral-800 bg-neutral-950/60 p-3 sm:grid-cols-3">
                  {cidades.length === 0 && <p className="col-span-full text-xs text-neutral-500">Nenhuma cidade cadastrada.</p>}
                  {cidades.map((c) => (
                    <label key={c.id} className="flex cursor-pointer items-center gap-2 text-xs text-neutral-300">
                      <Checkbox checked={criterios.cidades.includes(c.name)} onCheckedChange={() => setCriterios((cr) => ({ ...cr, cidades: toggleEmLista(cr.cidades, c.name) }))} />
                      {c.name}
                    </label>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <label className="mb-1.5 block text-sm font-medium text-neutral-400">Categorias {criterios.categorias.length === 0 && "(nenhuma selecionada = todas)"}</label>
                <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-neutral-800 bg-neutral-950/60 p-3 sm:grid-cols-3">
                  {categorias.length === 0 && <p className="col-span-full text-xs text-neutral-500">Nenhuma categoria cadastrada.</p>}
                  {categorias.map((c) => (
                    <label key={c.id} className="flex cursor-pointer items-center gap-2 text-xs text-neutral-300">
                      <Checkbox checked={criterios.categorias.includes(c.name)} onCheckedChange={() => setCriterios((cr) => ({ ...cr, categorias: toggleEmLista(cr.categorias, c.name) }))} />
                      {c.name}
                    </label>
                  ))}
                </div>
              </div>
            </SectionCard>
          )}

          <SectionCard title="Conteúdo">
            <div className="space-y-3.5">
              <Input label="Título *" value={titulo} onChange={(e) => setTitulo(e.target.value.slice(0, 65))} placeholder="Ex: Nova promoção disponível!" />
              <Textarea label="Mensagem *" value={mensagem} onChange={(e) => setMensagem(e.target.value.slice(0, 240))} placeholder="Escreva o conteúdo da notificação..." rows={3} />
              <ImageUploadArea value={imagem} nomeArquivo={imagemNome} onChange={(dataUrl, nome) => { setImagem(dataUrl); setImagemNome(nome); }} onClear={() => { setImagem(null); setImagemNome(null); }} />
              <Input label="URL de Destino (opcional)" value={urlDestino} onChange={(e) => setUrlDestino(e.target.value)} placeholder="https://..." />
            </div>
          </SectionCard>

          {tipoEnvio === "AGENDADO" && (
            <SectionCard title="Agendamento">
              <div className="grid grid-cols-2 gap-3">
                <Input label="Data *" type="date" value={dataAgendada} onChange={(e) => setDataAgendada(e.target.value)} />
                <Input label="Hora *" type="time" value={horaAgendada} onChange={(e) => setHoraAgendada(e.target.value)} />
              </div>
            </SectionCard>
          )}

          {erro && <p className="text-sm text-red-400">{erro}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <button onClick={() => void enviar()} disabled={!formValido || enviando} className="flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:cursor-not-allowed disabled:opacity-50">
              <Send size={15} /> {enviando ? "Processando..." : tipoEnvio === "AGORA" ? "Enviar Notificação" : "Agendar Notificação"}
            </button>

            {!salvandoModelo ? (
              <button onClick={() => setSalvandoModelo(true)} disabled={!titulo || !mensagem} className="flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50">
                <Save size={15} /> Salvar como Modelo
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-900 p-2">
                <input value={nomeModelo} onChange={(e) => setNomeModelo(e.target.value)} placeholder="Nome do modelo" className="rounded-md border border-neutral-700 bg-neutral-800 px-2.5 py-1.5 text-sm text-white outline-none" />
                <select value={categoriaModelo} onChange={(e) => setCategoriaModelo(e.target.value as CategoriaModelo)} className="rounded-md border border-neutral-700 bg-neutral-800 px-2.5 py-1.5 text-sm text-white outline-none">
                  {CATEGORIAS_MODELO.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <button onClick={() => void salvarModelo()} disabled={!nomeModelo.trim()} className="rounded-md bg-[#0055FF] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Confirmar</button>
                <button onClick={() => setSalvandoModelo(false)} className="rounded-md border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300">Cancelar</button>
              </div>
            )}

            <button onClick={() => navigate("/central-notificacoes")} className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-neutral-400 transition hover:text-neutral-200">
              <X size={15} /> Cancelar
            </button>

            {enviado && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> {tipoEnvio === "AGORA" ? "Notificação enviada!" : "Notificação agendada!"}</span>}
            {modeloSalvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Modelo salvo!</span>}
          </div>
        </div>

        <div className="xl:col-span-1">
          <SectionCard title="Preview" description="Exatamente como aparece no aplicativo.">
            <NotificationPreviewCard titulo={titulo} mensagem={mensagem} imagem={imagem} />
          </SectionCard>
        </div>
      </div>
    </div>
  );
};

export default NovaNotificacao;
