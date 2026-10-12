import React, { useState } from "react";
import { Navigate } from "react-router-dom";
import { History, Loader2, RotateCcw, Upload } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useToast } from "../../../components/ui/toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { CampoSchema, SecaoSchema, SiteVersao, mensagemDeErro, siteContentService } from "../../../services/site-content.service";
import { SiteTopNav, SitePageHeader, SectionCard, SITE_ROLES, btnPrimario, btnSecundario } from "../components/shared";
import { useSiteDados } from "../components/editor";

const curto = (v: unknown): string => {
  if (Array.isArray(v)) return `${v.length} ${v.length === 1 ? "item" : "itens"}`;
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  const s = String(v ?? "");
  return s === "" ? "(vazio)" : s.length > 140 ? `${s.slice(0, 140)}…` : s;
};

/** Campos que mudaram entre o que está no ar e o rascunho. */
function diferencas(secao: SecaoSchema, antes: Record<string, unknown>, depois: Record<string, unknown>) {
  const campos: (CampoSchema | { chave: string; rotulo: string })[] = [...secao.campos, ...(secao.ocultavel ? [{ chave: "_visivel", rotulo: "Visível no site" }] : [])];
  return campos
    .filter((c) => JSON.stringify(antes[c.chave] ?? (c.chave === "_visivel" ? true : undefined)) !== JSON.stringify(depois[c.chave] ?? (c.chave === "_visivel" ? true : undefined)))
    .map((c) => ({
      rotulo: c.rotulo,
      antes: c.chave === "_visivel" ? curto(antes._visivel !== false) : curto(antes[c.chave]),
      depois: c.chave === "_visivel" ? curto(depois._visivel !== false) : Array.isArray(depois[c.chave]) ? `${curto(depois[c.chave])} (conteúdo da lista alterado)` : curto(depois[c.chave]),
    }));
}

const Publicacao: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const { schema, pendentes, recarregar } = useSiteDados();
  const [marcadas, setMarcadas] = useState<Set<string> | null>(null);
  const [publicando, setPublicando] = useState(false);
  const [versoes, setVersoes] = useState<SiteVersao[]>([]);
  const [restaurar, setRestaurar] = useState<SiteVersao | null>(null);
  const { recarregar: recarregarVersoes } = useCarregamento(async (ativo) => {
    const v = await siteContentService.versoes().catch(() => []);
    if (ativo()) setVersoes(v);
  }, []);

  if (!SITE_ROLES.includes(String(user?.role ?? ""))) return <Navigate to="/dashboard-corporativo" replace />;

  // Padrão: tudo marcado (null = todas as pendentes).
  const selecao = marcadas ?? new Set(pendentes.map((p) => p.chave));
  const alternar = (c: string) => {
    const s = new Set(selecao);
    if (s.has(c)) s.delete(c); else s.add(c);
    setMarcadas(s);
  };
  const nomeDa = (chave: string) => {
    const s = schema?.secoes.find((x) => x.chave === chave);
    if (!s) return chave;
    const pagina = schema?.paginas.find((p) => p.id === s.pagina)?.nome;
    return `${pagina} › ${s.nome}`;
  };

  const publicar = async () => {
    setPublicando(true);
    try {
      const todas = selecao.size === pendentes.length;
      const r = await siteContentService.publicar(todas ? undefined : Array.from(selecao));
      toast({ variant: "success", title: r ? `Versão ${r.numero} publicada` : "Nada para publicar", description: r ? "O site já mostra as alterações." : undefined });
      setMarcadas(null);
      await Promise.all([recarregar(), recarregarVersoes()]);
    } catch (e) {
      toast({ variant: "destructive", title: "Não foi possível publicar", description: mensagemDeErro(e) });
    } finally {
      setPublicando(false);
    }
  };

  const confirmarRestauracao = async () => {
    if (!restaurar) return;
    try {
      const r = await siteContentService.restaurarVersao(restaurar.id);
      toast({
        variant: "success",
        title: `Versão ${restaurar.numero} trazida como rascunho`,
        description: r.secoesAlteradas.length ? `${r.secoesAlteradas.length} seção(ões) diferente(s) do que está no ar. Revise e publique.` : "Igual ao que já está no ar.",
      });
      setRestaurar(null);
      setMarcadas(null);
      await recarregar();
    } catch (e) {
      toast({ variant: "destructive", title: "Não foi possível restaurar", description: mensagemDeErro(e) });
    }
  };

  return (
    <div className="space-y-6 p-6 text-white">
      <SitePageHeader
        title="Publicação"
        subtitle="Revise o que mudou e coloque no ar. Cada publicação vira uma versão que pode ser restaurada."
        actions={
          <button type="button" className={btnPrimario} disabled={publicando || selecao.size === 0} onClick={() => void publicar()}>
            {publicando ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
            Publicar {selecao.size} {selecao.size === 1 ? "alteração" : "alterações"}
          </button>
        }
      />
      <SiteTopNav />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <SectionCard title={`Alterações não publicadas (${pendentes.length})`}>
          {pendentes.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-500">Nada pendente — o site está igual ao que foi editado.</p>
          ) : (
            <div className="space-y-3">
              {pendentes.map((p) => {
                const secao = schema?.secoes.find((s) => s.chave === p.chave);
                const difs = secao ? diferencas(secao, p.publicado, p.conteudo) : [];
                return (
                  <div key={p.chave} className="rounded-lg border border-neutral-800 bg-neutral-950 p-3">
                    <label className="flex flex-wrap items-center gap-2.5">
                      <input type="checkbox" checked={selecao.has(p.chave)} onChange={() => alternar(p.chave)} className="h-4 w-4 accent-[#0055FF]" />
                      <span className="text-sm font-semibold">{nomeDa(p.chave)}</span>
                      <span className="ml-auto text-xs text-neutral-500">
                        {p.rascunhoAtualizadoPor ?? ""}{p.rascunhoAtualizadoEm ? ` · ${new Date(p.rascunhoAtualizadoEm).toLocaleString("pt-BR")}` : ""}
                      </span>
                    </label>
                    <div className="mt-2.5 space-y-2">
                      {difs.map((d) => (
                        <div key={d.rotulo} className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-[140px_1fr_1fr]">
                          <span className="font-semibold text-neutral-400">{d.rotulo}</span>
                          <span className="rounded-md border border-red-900/50 bg-red-950/30 px-2 py-1 text-red-200"><span className="block text-[10px] text-red-400">No ar hoje</span>{d.antes}</span>
                          <span className="rounded-md border border-emerald-900/50 bg-emerald-950/30 px-2 py-1 text-emerald-200"><span className="block text-[10px] text-emerald-400">Vai ficar</span>{d.depois}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <p className="mt-3 text-xs text-neutral-500">Redes sociais não passam por aqui: valem assim que são salvas.</p>
        </SectionCard>

        <SectionCard title={<span className="flex items-center gap-2"><History size={17} className="text-[#3C82FF]" /> Histórico de versões</span>}>
          {versoes.length === 0 ? (
            <p className="text-sm text-neutral-500">Nenhuma publicação ainda — o site mostra o conteúdo original.</p>
          ) : (
            <ul className="divide-y divide-neutral-800">
              {versoes.map((v, i) => (
                <li key={v.id} className="flex items-center gap-3 py-2.5">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${i === 0 ? "bg-emerald-400" : "bg-neutral-600"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">Versão {v.numero}{i === 0 && <span className="ml-2 text-xs font-normal text-emerald-400">no ar</span>}</p>
                    <p className="truncate text-xs text-neutral-500" title={v.chaves.map(nomeDa).join(", ")}>
                      {new Date(v.createdAt).toLocaleString("pt-BR")} · {v.autorNome ?? "—"} · {v.chaves.length} {v.chaves.length === 1 ? "seção" : "seções"}
                    </p>
                  </div>
                  {i > 0 && (
                    <button type="button" className={`${btnSecundario} px-2.5 py-1 text-xs`} onClick={() => setRestaurar(v)}>
                      <RotateCcw size={13} /> Restaurar
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <Dialog open={!!restaurar} onOpenChange={(v) => !v && setRestaurar(null)}>
        <DialogContent className="border-neutral-800 bg-neutral-950 text-white">
          <DialogHeader>
            <DialogTitle>Restaurar a versão {restaurar?.numero}?</DialogTitle>
            <DialogDescription>
              O conteúdo dessa versão volta como rascunho, substituindo os rascunhos atuais. Nada muda no site até você publicar.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" className={btnSecundario} onClick={() => setRestaurar(null)}>Cancelar</button>
            <button type="button" className={btnPrimario} onClick={() => void confirmarRestauracao()}><RotateCcw size={15} /> Restaurar como rascunho</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Publicacao;
