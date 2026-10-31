import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useRedeVisao } from "../../contexts/RedeVisaoContext";
import { useMarcaPainel } from "../../contexts/MarcaPainelContext";
import { useToast } from "../../components/ui/toast";
import { ADMIN_ROLES } from "../../hooks/useVisibilidadeModulos";
import { useCarregamento } from "../../hooks/useCarregamento";
import { Tenant } from "../../services/tenants.service";
import {
  brandingService, Branding, HistoricoMarcaItem, TipoImagemMarca, UpdateBrandingPayload,
} from "../../services/branding.service";

/* Estado compartilhado pelas subpáginas da Minha Marca (White Label): a
   operação alvo, a marca salva, o formulário com alterações pendentes (que
   sobrevivem à troca de subpágina) e as ações de enviar imagem e salvar.
   Operação White Label edita a própria (GET/PATCH /branding); a Matriz escolhe
   a operação (/master/tenants/:id/branding). Cada salvamento é versionado na
   auditoria (RN-WL-005). */

const PAPEIS_MATRIZ_EDITAM = ["MASTER_ADMIN", "SUPER_ADMIN"]; // @Roles do PATCH /master/tenants/:id/branding
const PAPEIS_OPERACAO_EDITAM = ["TENANT_ADMIN", "MASTER_ADMIN"]; // @Roles do PATCH /branding

export type FormMarca = {
  appName: string;
  logoUrl: string | null;
  iconUrl: string | null;
  splashUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fontFamily: string;
  painelUsaMarca: boolean;
};

export const ROTULO_CAMPO: Record<keyof FormMarca, string> = {
  appName: "Nome do app", logoUrl: "Logo", iconUrl: "Ícone", splashUrl: "Abertura",
  primaryColor: "Cor primária", secondaryColor: "Cor secundária", accentColor: "Cor de destaque",
  fontFamily: "Fonte", painelUsaMarca: "Marca no painel",
};

const doBranding = (b: Branding): FormMarca => ({
  appName: b.appName ?? "",
  logoUrl: b.logoUrl,
  iconUrl: b.iconUrl,
  splashUrl: b.splashUrl,
  primaryColor: (b.primaryColor ?? "#0055FF").toUpperCase(),
  secondaryColor: (b.secondaryColor ?? "#111111").toUpperCase(),
  accentColor: (b.accentColor ?? "#FF6600").toUpperCase(),
  fontFamily: b.fontFamily || "Inter",
  painelUsaMarca: !!b.painelUsaMarca,
});

export const erroDaApi = (e: unknown, padrao: string) => {
  const m = (e as { response?: { data?: { message?: string | string[]; errors?: string[] } } })?.response?.data;
  const msg = m?.errors?.join(" ") ?? (Array.isArray(m?.message) ? m?.message.join(" ") : m?.message);
  return msg || padrao;
};

export type EstadoMarca = "carregando" | "erro" | "sem-operacao" | "nao-white-label" | "pronto";

interface MarcaContextValue {
  estado: EstadoMarca;
  erroCarga: string | null;
  recarregar: () => void;
  ehMatriz: boolean;
  operacoesWL: Tenant[];
  alvo: string;
  trocarAlvo: (id: string) => void;
  podeEditar: boolean;
  branding: Branding | null;
  form: FormMarca;
  set: <K extends keyof FormMarca>(k: K, v: FormMarca[K]) => void;
  aplicar: (parcial: Partial<FormMarca>) => void;
  alterados: (keyof FormMarca)[];
  descartar: () => void;
  salvar: () => Promise<void>;
  salvando: boolean;
  enviarImagem: (tipo: TipoImagemMarca) => (dataUrl: string, nome: string) => Promise<string>;
  historico: HistoricoMarcaItem[];
}

const MarcaContext = createContext<MarcaContextValue | null>(null);

const FORM_VAZIO: FormMarca = {
  appName: "", logoUrl: null, iconUrl: null, splashUrl: null,
  primaryColor: "#0055FF", secondaryColor: "#111111", accentColor: "#FF6600", fontFamily: "Inter", painelUsaMarca: false,
};

export function MarcaProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const rede = useRedeVisao();
  const { toast } = useToast();
  const { recarregar: recarregarMarcaPainel } = useMarcaPainel();
  const role = String(user?.role ?? "");
  const ehMatriz = ADMIN_ROLES.includes(role) && !user?.tenantId;

  // Matriz: escolhe entre as operações WHITE_LABEL (começa pela selecionada na visão da rede, se for WL).
  const operacoesWL = useMemo(() => rede.tenants.filter((t) => t.tenantType === "WHITE_LABEL"), [rede.tenants]);
  const [escolhido, setEscolhido] = useState("");
  const alvo = escolhido || (operacoesWL.find((t) => t.id === rede.franquiaId) ?? operacoesWL[0])?.id || "";
  const tenantAlvo = ehMatriz ? alvo || undefined : undefined;
  const podeEditar = ehMatriz ? PAPEIS_MATRIZ_EDITAM.includes(role) : PAPEIS_OPERACAO_EDITAM.includes(role);

  const [branding, setBranding] = useState<Branding | null>(null);
  const [form, setForm] = useState<FormMarca | null>(null);
  const [historico, setHistorico] = useState<HistoricoMarcaItem[]>([]);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const semAlvo = ehMatriz && !tenantAlvo;
  const { loading, recarregar } = useCarregamento(async (ativo) => {
    if (semAlvo) return;
    setErroCarga(null);
    try {
      const b = await brandingService.obter(tenantAlvo);
      if (!ativo()) return;
      setBranding(b);
      setForm(doBranding(b));
      const h = b.whiteLabel ? await brandingService.historico(tenantAlvo).catch(() => []) : [];
      if (ativo()) setHistorico(h);
    } catch (e) {
      // MM-07 — falha de carga NUNCA vira "marca não configurada": sem isto o form
      // abriria com os padrões e um Salvar sobrescreveria a marca real.
      if (ativo()) { setBranding(null); setForm(null); setErroCarga(erroDaApi(e, "Não foi possível carregar a identidade visual.")); }
    }
  }, [tenantAlvo ?? "", semAlvo]);

  const original = useMemo(() => (branding ? doBranding(branding) : null), [branding]);
  const alterados = useMemo(
    () => (form && original ? (Object.keys(form) as (keyof FormMarca)[]).filter((k) => form[k] !== original[k]) : []),
    [form, original],
  );

  // Aviso do navegador ao sair com alterações não salvas.
  useEffect(() => {
    if (!alterados.length) return;
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [alterados.length]);

  const marcaAtual = !!branding && (!tenantAlvo || branding.tenantId === tenantAlvo);
  const estado: EstadoMarca =
    ehMatriz && !rede.tenantsLoading && operacoesWL.length === 0 ? "sem-operacao"
    : loading || (semAlvo && rede.tenantsLoading) || (!erroCarga && (!form || !marcaAtual)) ? "carregando"
    : erroCarga ? "erro"
    : branding && !branding.whiteLabel ? "nao-white-label"
    : "pronto";

  const trocarAlvo = (id: string) => {
    if (alterados.length && !window.confirm("Há alterações não salvas. Trocar de operação descarta essas alterações. Continuar?")) return;
    setEscolhido(id);
  };

  const set = <K extends keyof FormMarca>(k: K, v: FormMarca[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const aplicar = (parcial: Partial<FormMarca>) => setForm((f) => (f ? { ...f, ...parcial } : f));
  const descartar = () => { if (original) setForm(original); };

  const enviarImagem = (tipo: TipoImagemMarca) => async (dataUrl: string, nome: string) => {
    const r = await brandingService.enviarImagem(tipo, dataUrl, nome, tenantAlvo);
    toast({ variant: "success", title: "Imagem enviada", description: "Confira na prévia e clique em Salvar para aplicar." });
    return r.url;
  };

  const salvar = async () => {
    if (!form || !alterados.length) return;
    if (!form.appName.trim()) { toast({ variant: "destructive", title: "Informe o nome do aplicativo", description: "Ele fica na subpágina Identidade." }); return; }
    setSalvando(true);
    try {
      // Só o que mudou; imagem removida vai como null (string vazia é recusada pela regra de URL segura).
      const payload = Object.fromEntries(alterados.map((k) => [k, k === "appName" ? form.appName.trim() : form[k]])) as UpdateBrandingPayload;
      const atualizada = await brandingService.salvar(payload, tenantAlvo);
      setBranding(atualizada);
      setForm(doBranding(atualizada));
      if (!tenantAlvo) recarregarMarcaPainel(); // própria operação: o painel aberto assume (ou deixa) a marca na hora
      // A auditoria grava de forma assíncrona: relê o histórico logo depois.
      setTimeout(() => { brandingService.historico(tenantAlvo).then(setHistorico).catch(() => undefined); }, 900);
      toast({ variant: "success", title: "Marca salva", description: `${alterados.length} ${alterados.length === 1 ? "alteração aplicada" : "alterações aplicadas"}.` });
    } catch (e) {
      toast({ variant: "destructive", title: "Não foi possível salvar", description: erroDaApi(e, "Verifique os campos e tente novamente.") });
    } finally {
      setSalvando(false);
    }
  };

  const valor: MarcaContextValue = {
    estado, erroCarga, recarregar: () => void recarregar(), ehMatriz, operacoesWL, alvo, trocarAlvo, podeEditar,
    branding, form: form ?? FORM_VAZIO, set, aplicar, alterados, descartar, salvar, salvando, enviarImagem, historico,
  };
  return <MarcaContext.Provider value={valor}>{children}</MarcaContext.Provider>;
}

export const useMarca = () => {
  const ctx = useContext(MarcaContext);
  if (!ctx) throw new Error("useMarca precisa estar dentro de MarcaProvider");
  return ctx;
};
