import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Car, ChevronLeft, ChevronRight, ExternalLink, FileText, ImageOff, Loader2, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../../components/ui/dialog";
import { CardGlow } from "../../../components/ui/card-glow";
import { dataBR, dataPassou } from "../../../components/PerfilPessoa";
import { Veiculo, PosicaoFotoVeiculo, baixarFotoVeiculo, listarFotosVeiculo, listarVeiculos } from "../../../services/veiculos.service";
import { serviceCategoriesService } from "../../../services/service-categories.service";
import { carregarPosicoes } from "../../veiculos/components/fotos";
import { PlacaVeiculo, VeiculoStatusBadge } from "../../veiculos/components/shared";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { VisualizadorDocumento, FonteDocumento } from "./DocumentosMotorista";

/* Veículos do motorista (Análise de Cadastro) — TODOS os veículos vinculados,
   cada um com os dados que importam para aprovar (placa, RENAVAM, chassi,
   categoria, vencimentos) e a galeria completa de fotos: a principal
   (`fotoUrl`) e as demais posições configuradas pela plataforma (servidas por
   rota autenticada, baixadas como blob só para esta tela). CRLV e vistoria
   abrem no mesmo visualizador dos documentos. */

const ACCENT = "#3C82FF";

interface FotoExibida { rotulo: string; url: string }

const Info: React.FC<{ rotulo: string; valor?: React.ReactNode; alerta?: boolean }> = ({ rotulo, valor, alerta }) => (
  <div className="min-w-0 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">{rotulo}</p>
    <p className={`mt-0.5 truncate text-sm font-semibold ${alerta ? "text-red-400" : "text-white"}`}>{valor || "—"}</p>
  </div>
);

/** Galeria de um veículo: principal + posições configuradas; mostra também as posições sem foto. */
const GaleriaVeiculo: React.FC<{ veiculo: Veiculo; posicoes: PosicaoFotoVeiculo[] }> = ({ veiculo, posicoes }) => {
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [carregando, setCarregando] = useState(true);
  const [ampliada, setAmpliada] = useState<number | null>(null);

  useEffect(() => {
    let ativo = true;
    const criadas: string[] = [];
    listarFotosVeiculo(veiculo.id)
      .then((lista) => Promise.all(lista.map(async (f) => {
        const url = await baixarFotoVeiculo(veiculo.id, f.id).catch(() => null);
        if (url) criadas.push(url);
        return [f.tipo, url] as const;
      })))
      .then((pares) => { if (ativo) setFotos(Object.fromEntries(pares.filter(([, u]) => !!u)) as Record<string, string>); })
      .catch(() => undefined)
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; criadas.forEach((u) => URL.revokeObjectURL(u)); };
  }, [veiculo.id]);

  // Posições na ordem da configuração; a principal vem do cadastro do veículo.
  const slots = posicoes.length
    ? posicoes.map((p) => ({ rotulo: p.rotulo, url: p.principal ? veiculo.fotoUrl ?? null : fotos[p.tipo] ?? null }))
    : [{ rotulo: "Foto principal", url: veiculo.fotoUrl ?? null }];
  const comFoto: FotoExibida[] = slots.filter((s): s is FotoExibida => !!s.url);
  const totalComFoto = comFoto.length;

  return (
    <>
      <div className="mb-2 flex items-center justify-between text-xs text-neutral-500">
        <span className="inline-flex items-center gap-1.5"><Camera size={13} /> Fotos do veículo</span>
        <span className="tabular-nums">{carregando ? "carregando…" : `${totalComFoto} de ${slots.length}`}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {slots.map((s) => {
          const idx = s.url ? comFoto.findIndex((f) => f.url === s.url) : -1;
          return s.url ? (
            <button key={s.rotulo} type="button" onClick={() => setAmpliada(idx)} className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-neutral-800 bg-black/40 transition hover:border-[#3C82FF]/60">
              <img src={s.url} alt={s.rotulo} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2 pb-1.5 pt-5 text-left text-[11px] font-semibold text-white">{s.rotulo}</span>
            </button>
          ) : (
            <div key={s.rotulo} className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-neutral-800 bg-neutral-950/50 text-center">
              {carregando && !s.rotulo.toLowerCase().includes("principal") ? <Loader2 size={16} className="animate-spin text-neutral-600" /> : <ImageOff size={16} className="text-neutral-600" />}
              <span className="px-2 text-[11px] text-neutral-500">{s.rotulo}</span>
              {!carregando && <span className="text-[10px] text-amber-400/80">não enviada</span>}
            </div>
          );
        })}
      </div>

      <Dialog open={ampliada !== null} onOpenChange={(o) => !o && setAmpliada(null)}>
        <DialogContent className="z-[70] max-w-5xl border-neutral-800 bg-neutral-950 p-3 sm:p-4">
          {ampliada !== null && comFoto[ampliada] && (
            <>
              <DialogTitle className="pr-8 text-base">{veiculo.marca} {veiculo.modelo} · {comFoto[ampliada].rotulo}</DialogTitle>
              <DialogDescription className="sr-only">Foto ampliada do veículo.</DialogDescription>
              <div className="relative mt-3 flex items-center justify-center overflow-hidden rounded-lg border border-neutral-800 bg-black/40">
                <img src={comFoto[ampliada].url} alt={comFoto[ampliada].rotulo} className="max-h-[72vh] max-w-full object-contain" />
                {totalComFoto > 1 && (
                  <>
                    <button type="button" aria-label="Foto anterior" onClick={() => setAmpliada((i) => ((i ?? 0) - 1 + totalComFoto) % totalComFoto)} className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"><ChevronLeft size={18} /></button>
                    <button type="button" aria-label="Próxima foto" onClick={() => setAmpliada((i) => ((i ?? 0) + 1) % totalComFoto)} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"><ChevronRight size={18} /></button>
                  </>
                )}
              </div>
              <div className="mt-2 flex gap-1.5 overflow-x-auto">
                {comFoto.map((f, i) => (
                  <button key={f.rotulo} type="button" onClick={() => setAmpliada(i)} className={`h-14 w-20 shrink-0 overflow-hidden rounded-md border ${i === ampliada ? "border-[#3C82FF]" : "border-neutral-800 opacity-60 hover:opacity-100"}`}>
                    <img src={f.url} alt={f.rotulo} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

const CardVeiculo: React.FC<{ veiculo: Veiculo; posicoes: PosicaoFotoVeiculo[]; abrirArquivo: (f: FonteDocumento) => void }> = ({ veiculo, posicoes, abrirArquivo }) => {
  const [categoria, setCategoria] = useState<string | null>(null);
  useEffect(() => {
    if (!veiculo.serviceCategoryId) return undefined;
    let ativo = true;
    serviceCategoriesService.get(veiculo.serviceCategoryId).then((c) => { if (ativo) setCategoria(c?.name ?? null); }).catch(() => undefined);
    return () => { ativo = false; };
  }, [veiculo.serviceCategoryId]);

  const vistoriaVencida = veiculo.vistoriaExpiry ? dataPassou(veiculo.vistoriaExpiry) : false;
  const seguroVencido = veiculo.seguroExpiry ? dataPassou(veiculo.seguroExpiry) : false;
  const arquivos = [
    { rotulo: "CRLV", url: veiculo.crlvUrl },
    { rotulo: "Laudo de vistoria", url: veiculo.vistoriaUrl },
  ].filter((a): a is { rotulo: string; url: string } => !!a.url);

  return (
    <article className="rounded-xl border border-neutral-800 bg-neutral-950/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${ACCENT}1f`, color: ACCENT }}><Car size={18} /></span>
          <div>
            <p className="font-semibold text-white">{veiculo.marca} {veiculo.modelo} <span className="font-normal text-neutral-400">· {veiculo.ano} · {veiculo.cor}</span></p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <PlacaVeiculo valor={veiculo.placa} tamanho="sm" />
              <VeiculoStatusBadge status={veiculo.status} />
            </div>
          </div>
        </div>
        <Link to={`/veiculos/${veiculo.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B9BFF] hover:text-white">
          Ficha do veículo <ExternalLink size={12} />
        </Link>
      </div>

      <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <Info rotulo="Categoria" valor={categoria ?? veiculo.categoria} />
        <Info rotulo="RENAVAM" valor={veiculo.renavam} />
        <Info rotulo="Chassi" valor={veiculo.chassi} />
        <Info rotulo="Carroceria" valor={veiculo.carroceria ? veiculo.carroceria.charAt(0) + veiculo.carroceria.slice(1).toLowerCase() : null} />
        <Info rotulo="Vistoria até" valor={veiculo.vistoriaExpiry ? dataBR(veiculo.vistoriaExpiry) : null} alerta={vistoriaVencida} />
        <Info rotulo="Seguro até" valor={veiculo.seguroExpiry ? dataBR(veiculo.seguroExpiry) : null} alerta={seguroVencido} />
      </div>
      {veiculo.blockReason && <p className="mt-2 rounded-md border border-red-900/40 bg-red-950/20 px-2.5 py-1.5 text-xs text-red-300">Motivo do bloqueio: {veiculo.blockReason}</p>}

      <div className="mt-4"><GaleriaVeiculo veiculo={veiculo} posicoes={posicoes} /></div>

      {arquivos.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {arquivos.map((a) => (
            <button key={a.rotulo} type="button" onClick={() => abrirArquivo({ tipo: "cadastro", url: a.url, titulo: `${a.rotulo} — ${veiculo.placa}` })} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:border-[#3C82FF]/60 hover:text-white">
              <FileText size={13} /> {a.rotulo}
            </button>
          ))}
        </div>
      )}
    </article>
  );
};

export const VeiculosMotoristaSection: React.FC<{ motoristaId: string; tenantId?: string }> = ({ motoristaId, tenantId }) => {
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [posicoes, setPosicoes] = useState<PosicaoFotoVeiculo[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<FonteDocumento | null>(null);

  const { loading } = useCarregamento((ativo) =>
    Promise.all([listarVeiculos({ motoristaId, tenantId, limit: 20 }), carregarPosicoes().catch(() => [] as PosicaoFotoVeiculo[])])
      .then(([r, p]) => { if (ativo()) { setVeiculos(r.data); setPosicoes(p); setErro(null); } })
      .catch(() => { if (ativo()) setErro("Não foi possível carregar os veículos agora."); }),
  [motoristaId, tenantId]);

  return (
    <section className="relative overflow-hidden rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950 p-4" style={{ boxShadow: `0 16px 40px -26px ${ACCENT}55` }}>
      <CardGlow accent={ACCENT} />
      <div className="relative">
        <h2 className="text-lg font-semibold text-white">Veículos {veiculos.length > 1 && <span className="text-sm font-normal text-neutral-400">({veiculos.length})</span>}</h2>
        <p className="mt-0.5 text-sm text-neutral-400">Veículos cadastrados pelo motorista, com todas as fotos enviadas. Clique numa foto para ampliar.</p>
        <div className="mt-4 space-y-3">
          {loading ? (
            <div className="h-56 animate-pulse rounded-xl bg-neutral-800/40" />
          ) : erro ? (
            <p className="rounded-lg border border-red-800/40 bg-red-950/20 p-3 text-sm text-red-300">{erro}</p>
          ) : veiculos.length === 0 ? (
            <p className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-amber-800/50 bg-amber-950/10 px-4 py-8 text-sm text-amber-300"><X size={15} /> Nenhum veículo cadastrado para este motorista.</p>
          ) : (
            veiculos.map((v) => <CardVeiculo key={v.id} veiculo={v} posicoes={posicoes} abrirArquivo={setArquivo} />)
          )}
        </div>
      </div>
      <VisualizadorDocumento fonte={arquivo} onClose={() => setArquivo(null)} />
    </section>
  );
};
