import React, { useState } from "react";
import { Navigate } from "react-router-dom";
import { Facebook, Instagram, Linkedin, Loader2, Music2, Save, Trash2, Youtube, type LucideIcon } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useToast } from "../../../components/ui/toast";
import { Input } from "../../../components/ui/input";
import { Switch } from "../../../components/ui/switch";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { companyService, CompanySocialLink, REDES_SOCIAIS, SocialNetwork } from "../../../services/company.service";
import { mensagemDeErro } from "../../../services/site-content.service";
import { SiteTopNav, SitePageHeader, SectionCard, SITE_ROLES, btnPrimario, btnSecundario } from "../components/shared";

const ICONE: Record<SocialNetwork, LucideIcon> = {
  INSTAGRAM: Instagram, FACEBOOK: Facebook, LINKEDIN: Linkedin, YOUTUBE: Youtube, TIKTOK: Music2,
};
const EXEMPLO: Record<SocialNetwork, string> = {
  INSTAGRAM: "https://instagram.com/seu-perfil",
  FACEBOOK: "https://facebook.com/sua-pagina",
  LINKEDIN: "https://linkedin.com/company/sua-empresa",
  YOUTUBE: "https://youtube.com/@seu-canal",
  TIKTOK: "https://tiktok.com/@seu-perfil",
};
const urlValida = (u: string) => /^https:\/\/[^\s]+\.[^\s]+$/i.test(u.trim());

interface Linha { rede: SocialNetwork; url: string; ativo: boolean; id?: string }

// Mesmas redes da tela "Sobre" do app (company_social_links, linha da Matriz).
// Não há rascunho aqui: salvar já vale para o site e para o app.
const RedesSociais: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [salvando, setSalvando] = useState<SocialNetwork | null>(null);

  const montar = (links: CompanySocialLink[]): Linha[] =>
    REDES_SOCIAIS.map(({ valor }) => {
      const l = links.find((x) => x.rede === valor);
      return { rede: valor, url: l?.url ?? "", ativo: l?.ativo ?? true, id: l?.id };
    });

  const { loading, recarregar } = useCarregamento(async (ativo) => {
    const links = await companyService.listSocialLinks().catch(() => []);
    if (ativo()) setLinhas(montar(links));
  }, []);

  if (!SITE_ROLES.includes(String(user?.role ?? ""))) return <Navigate to="/dashboard-corporativo" replace />;

  const mudar = (rede: SocialNetwork, patch: Partial<Linha>) => setLinhas((ls) => ls.map((l) => (l.rede === rede ? { ...l, ...patch } : l)));

  const salvar = async (l: Linha, patch: Partial<Linha> = {}) => {
    const alvo = { ...l, ...patch };
    if (!urlValida(alvo.url)) {
      toast({ variant: "destructive", title: "Link inválido", description: "Use o endereço completo do perfil, começando por https://" });
      return;
    }
    setSalvando(l.rede);
    try {
      await companyService.saveSocialLink({ rede: alvo.rede, url: alvo.url.trim(), ativo: alvo.ativo, ordem: REDES_SOCIAIS.findIndex((r) => r.valor === alvo.rede) });
      await recarregar();
      toast({ variant: "success", title: "Rede salva", description: alvo.ativo ? "Já aparece no site e no app." : "Salva, mas desligada — não aparece." });
    } catch (e) {
      toast({ variant: "destructive", title: "Não foi possível salvar", description: mensagemDeErro(e) });
    } finally {
      setSalvando(null);
    }
  };

  const remover = async (l: Linha) => {
    if (!l.id) { mudar(l.rede, { url: "" }); return; }
    try {
      await companyService.removeSocialLink(l.id);
      await recarregar();
      toast({ variant: "success", title: "Rede removida", description: "Saiu do site e do app." });
    } catch (e) {
      toast({ variant: "destructive", title: "Não foi possível remover", description: mensagemDeErro(e) });
    }
  };

  const noSite = linhas.filter((l) => l.id && l.ativo && urlValida(l.url));
  const nomeDe = (r: SocialNetwork) => REDES_SOCIAIS.find((x) => x.valor === r)?.rotulo ?? r;

  return (
    <div className="space-y-8 p-6 text-white">
      <SitePageHeader
        title="Redes Sociais"
        subtitle="Cole o link do perfil e salve. A rede aparece sozinha no rodapé do site e na tela Sobre do app; sem link, o ícone some."
      />
      <SiteTopNav />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <SectionCard title="Perfis da empresa" description="Valem na hora — não precisam de publicação.">
          {loading && linhas.length === 0 ? (
            <p className="text-sm text-neutral-500">Carregando…</p>
          ) : (
            <div className="divide-y divide-neutral-800">
              {linhas.map((l) => {
                const Icone = ICONE[l.rede];
                const salvo = !!l.id;
                const invalido = l.url !== "" && !urlValida(l.url);
                const status = !salvo ? { t: "Não configurada", c: "text-neutral-500" }
                  : !l.ativo ? { t: "Desligada — não aparece", c: "text-neutral-500" }
                  : { t: "Aparece no site e no app", c: "text-emerald-400" };
                return (
                  <div key={l.rede} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-neutral-700 bg-neutral-950 text-neutral-200">
                      <Icone size={18} />
                    </span>
                    <div className="min-w-[220px] flex-1">
                      <label htmlFor={`rede-${l.rede}`} className="mb-1 block text-xs font-semibold text-neutral-300">{nomeDe(l.rede)}</label>
                      <Input
                        id={`rede-${l.rede}`}
                        value={l.url}
                        placeholder={EXEMPLO[l.rede]}
                        error={invalido ? "inválido" : undefined}
                        onChange={(e) => mudar(l.rede, { url: e.target.value })}
                      />
                      <p className={`mt-1 text-[11px] font-semibold ${invalido ? "text-red-400" : status.c}`}>
                        {invalido ? "Use o endereço completo, começando por https://" : status.t}
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-neutral-300">
                      <Switch
                        checked={l.ativo}
                        disabled={!salvo}
                        onCheckedChange={(v) => { mudar(l.rede, { ativo: v }); void salvar(l, { ativo: v }); }}
                      />
                      Mostrar
                    </label>
                    <div className="flex gap-2">
                      <button type="button" className={btnPrimario} disabled={!l.url || invalido || salvando === l.rede} onClick={() => void salvar(l)}>
                        {salvando === l.rede ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Salvar
                      </button>
                      {salvo && (
                        <button type="button" aria-label={`Remover ${nomeDe(l.rede)}`} className={btnSecundario} onClick={() => void remover(l)}>
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <p className="mt-3 text-xs text-neutral-500">
            O WhatsApp de atendimento fica na aba Contato, Menu e Rodapé. Estas são as mesmas redes de Plataforma &amp; Integrações › Institucional.
          </p>
        </SectionCard>

        <SectionCard title="Como fica no rodapé do site">
          <div className="space-y-3 rounded-xl border border-neutral-800 bg-black p-5">
            <p className="text-lg font-bold">Tech<span className="text-[#1EA7E1]">Driver</span></p>
            {noSite.length > 0 ? (
              <div className="flex flex-wrap gap-2.5">
                {noSite.map((l) => {
                  const Icone = ICONE[l.rede];
                  return (
                    <a key={l.rede} href={l.url} target="_blank" rel="noopener noreferrer" aria-label={nomeDe(l.rede)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-neutral-300 transition hover:-translate-y-0.5 hover:text-white">
                      <Icone size={18} />
                    </a>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-neutral-700 p-3 text-xs text-neutral-500">Nenhuma rede ligada: o bloco de ícones não aparece no site.</p>
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  );
};

export default RedesSociais;
