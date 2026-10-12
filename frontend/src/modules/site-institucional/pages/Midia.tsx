import React, { useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { Copy, Loader2, Trash2, Upload } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useToast } from "../../../components/ui/toast";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { SiteMidia, mensagemDeErro, siteContentService } from "../../../services/site-content.service";
import { SiteTopNav, SitePageHeader, SectionCard, SITE_ROLES, btnPrimario } from "../components/shared";
import { lerArquivoComoDataUrl } from "../components/editor";

const tamanho = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

const Midia: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [midias, setMidias] = useState<SiteMidia[]>([]);
  const [enviando, setEnviando] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const { loading, recarregar } = useCarregamento(async (ativo) => {
    const m = await siteContentService.listarMidia().catch(() => []);
    if (ativo()) setMidias(m);
  }, []);

  if (!SITE_ROLES.includes(String(user?.role ?? ""))) return <Navigate to="/dashboard-corporativo" replace />;

  const enviar = async (arquivos: FileList | null) => {
    if (!arquivos?.length) return;
    const lista = Array.from(arquivos);
    setEnviando(lista.length);
    for (const a of lista) {
      try {
        await siteContentService.enviarMidia(await lerArquivoComoDataUrl(a), a.name);
      } catch (e) {
        toast({ variant: "destructive", title: `“${a.name}” não foi enviado`, description: mensagemDeErro(e) });
      }
      setEnviando((n) => n - 1);
    }
    if (input.current) input.current.value = "";
    await recarregar();
  };

  const apagar = async (m: SiteMidia) => {
    try {
      await siteContentService.removerMidia(m.id);
      await recarregar();
      toast({ variant: "success", title: "Imagem apagada" });
    } catch (e) {
      toast({ variant: "destructive", title: "Não foi possível apagar", description: mensagemDeErro(e) });
    }
  };

  const copiar = async (m: SiteMidia) => {
    try {
      await navigator.clipboard.writeText(m.url);
      toast({ variant: "success", title: "Endereço copiado" });
    } catch {
      toast({ variant: "destructive", title: "Não foi possível copiar" });
    }
  };

  return (
    <div className="space-y-6 p-6 text-white">
      <SitePageHeader
        title="Biblioteca de Mídia"
        subtitle="Imagens usadas no site. Envie aqui ou direto pelo campo de imagem de cada seção."
        actions={
          <>
            <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void enviar(e.target.files)} />
            <button type="button" className={btnPrimario} disabled={enviando > 0} onClick={() => input.current?.click()}>
              {enviando > 0 ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
              {enviando > 0 ? `Enviando (${enviando})…` : "Enviar imagens"}
            </button>
          </>
        }
      />
      <SiteTopNav />

      <SectionCard title={`Imagens (${midias.length})`} description="JPG, PNG ou WEBP, até 5 MB cada. Uma imagem em uso no site não pode ser apagada.">
        {loading && midias.length === 0 ? (
          <p className="text-sm text-neutral-500">Carregando…</p>
        ) : midias.length === 0 ? (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-neutral-700 py-12 text-sm text-neutral-400 transition hover:border-[#0055FF] hover:text-white"
          >
            <Upload size={22} /> Nenhuma imagem ainda — clique para enviar a primeira.
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {midias.map((m) => (
              <figure key={m.id} className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
                <img src={m.url} alt={m.nome} loading="lazy" className="h-32 w-full object-cover" />
                <figcaption className="space-y-1 p-2.5">
                  <p className="truncate text-xs font-semibold text-neutral-200" title={m.nome}>{m.nome}</p>
                  <p className="text-[11px] text-neutral-500">{tamanho(m.tamanho)} · {new Date(m.createdAt).toLocaleDateString("pt-BR")}</p>
                  <div className="flex gap-1.5 pt-1">
                    <button type="button" onClick={() => void copiar(m)} className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-neutral-700 py-1 text-[11px] text-neutral-300 transition hover:border-neutral-500 hover:text-white">
                      <Copy size={12} /> Copiar
                    </button>
                    <button type="button" aria-label={`Apagar ${m.nome}`} onClick={() => void apagar(m)} className="rounded-lg border border-neutral-700 px-2 py-1 text-neutral-400 transition hover:border-red-700 hover:text-red-300">
                      <Trash2 size={12} />
                    </button>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
};

export default Midia;
