import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Save, Share2, Smartphone } from "lucide-react";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard } from "../../components/shared";
import {
  companyService, CompanyListItem, CompanyProfile, CompanySocialLink, AppVersion,
  AppPlatform, SocialNetwork, REDES_SOCIAIS, ICONES_TECNOLOGIA, ICONES_SEGURANCA,
} from "../../../../services/company.service";

// Conteúdo institucional da tela "Sobre o TechDriver" (app do motorista).
// É configuração GLOBAL da rede (tenant_id NULL no backend) — uma franquia que
// queira personalizar sobrepõe pelo próprio painel, sem alterar este padrão.
//
// O que NÃO é editado aqui, de propósito, porque já tem dono em outro módulo:
// - Termos de Uso / Privacidade / Segurança / LGPD -> Jurídico & Contratos →
//   Termos e Políticas (a tela Sobre lê a versão vigente de lá);
// - Nome/cidade/estado da franquia ("Minha Operação") -> cadastro da franquia;
// - Logo e cores -> White Label.
const CAMPO = "w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500";
const ROTULO = "text-xs uppercase tracking-[0.15em] text-neutral-400";
const BTN_SEC = "rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-400 transition hover:border-neutral-500 hover:text-neutral-200";

type ListaKey = "tecnologiaItens" | "segurancaItens" | "certificacoes";

const InstitucionalPage: React.FC = () => {
  const [perfil, setPerfil] = useState<Partial<CompanyProfile>>({});
  const [links, setLinks] = useState<CompanySocialLink[]>([]);
  const [versoes, setVersoes] = useState<AppVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  const [novoLink, setNovoLink] = useState<{ rede: SocialNetwork; url: string }>({ rede: "INSTAGRAM", url: "" });
  const [novaVersao, setNovaVersao] = useState({ plataforma: "ANDROID" as AppPlatform, versao: "", build: "", dataLancamento: "", notas: "" });

  const carregar = () => {
    setLoading(true);
    Promise.all([
      companyService.getProfile(),
      companyService.listSocialLinks(),
      companyService.listVersions(),
    ])
      .then(([p, l, v]) => { setPerfil(p ?? {}); setLinks(l); setVersoes(v); })
      .finally(() => setLoading(false));
  };
  useEffect(carregar, []);

  const salvarPerfil = async () => {
    setSalvando(true);
    try {
      const atualizado = await companyService.saveProfile({
        descricao: perfil.descricao ?? undefined,
        missao: perfil.missao ?? undefined,
        tecnologiaItens: perfil.tecnologiaItens ?? undefined,
        segurancaItens: perfil.segurancaItens ?? undefined,
        certificacoes: perfil.certificacoes ?? undefined,
        licenciamentoTexto: perfil.licenciamentoTexto ?? undefined,
        copyrightTexto: perfil.copyrightTexto ?? undefined,
        contatoTelefone: perfil.contatoTelefone ?? undefined,
        contatoWhatsapp: perfil.contatoWhatsapp ?? undefined,
        contatoEmail: perfil.contatoEmail ?? undefined,
        contatoWebsite: perfil.contatoWebsite ?? undefined,
      });
      setPerfil(atualizado);
      setSalvo(true);
      setTimeout(() => setSalvo(false), 2500);
    } catch (e: any) {
      alert(e?.response?.data?.message ?? "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  };

  /* ─── Listas (tecnologia / segurança / certificações) ──────────────────── */

  const lista = (key: ListaKey): CompanyListItem[] => perfil[key] ?? [];
  const setLista = (key: ListaKey, itens: CompanyListItem[]) => setPerfil((p) => ({ ...p, [key]: itens }));
  const addItem = (key: ListaKey) => setLista(key, [...lista(key), { titulo: "", icone: null }]);
  const removeItem = (key: ListaKey, i: number) => setLista(key, lista(key).filter((_, idx) => idx !== i));
  const editItem = (key: ListaKey, i: number, patch: Partial<CompanyListItem>) =>
    setLista(key, lista(key).map((it, idx) => (idx === i ? { ...it, ...patch } : it)));

  /* ─── Redes sociais ────────────────────────────────────────────────────── */

  const redesDisponiveis = useMemo(
    () => REDES_SOCIAIS.filter((r) => !links.some((l) => l.rede === r.valor)),
    [links],
  );

  const adicionarLink = async () => {
    if (!novoLink.url.trim()) return;
    try {
      await companyService.saveSocialLink({ rede: novoLink.rede, url: novoLink.url.trim(), ordem: links.length });
      setNovoLink({ rede: redesDisponiveis[0]?.valor ?? "INSTAGRAM", url: "" });
      carregar();
    } catch (e: any) {
      alert(e?.response?.data?.message ?? "URL inválida. Use o endereço completo, com https://");
    }
  };

  const alternarLink = async (l: CompanySocialLink) => {
    await companyService.saveSocialLink({ rede: l.rede, url: l.url, ativo: !l.ativo, ordem: l.ordem });
    carregar();
  };

  /* ─── Versões do app ───────────────────────────────────────────────────── */

  const adicionarVersao = async () => {
    const { versao, build, dataLancamento } = novaVersao;
    if (!versao.trim() || !build.trim() || !dataLancamento) return;
    try {
      await companyService.saveVersion({ ...novaVersao, notas: novaVersao.notas || undefined });
      setNovaVersao({ plataforma: "ANDROID", versao: "", build: "", dataLancamento: "", notas: "" });
      carregar();
    } catch (e: any) {
      alert(e?.response?.data?.message ?? "Não foi possível registrar a versão.");
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 p-6 text-white">
        <PlataformaPageHeader title="Institucional (Sobre o App)" />
        <PlataformaTopNav />
        <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader
        title="Institucional (Sobre o App)"
        subtitle="Conteúdo exibido na tela “Sobre o TechDriver” do aplicativo do motorista. Nada disso é fixo no app — o que estiver aqui é o que o motorista vê."
        actions={
          <button
            onClick={() => void salvarPerfil()}
            disabled={salvando}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"
          >
            <Save size={16} /> {salvando ? "Salvando..." : salvo ? "Salvo!" : "Salvar Alterações"}
          </button>
        }
      />
      <PlataformaTopNav />

      <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5 text-xs text-neutral-400">
        Configuração <strong className="text-neutral-200">global da rede</strong>. <strong className="text-neutral-200">Termos de Uso, Política de Privacidade, Política de Segurança e LGPD</strong> não são editados aqui — o app lê a versão vigente de <strong className="text-neutral-200">Jurídico &amp; Contratos → Termos e Políticas</strong>. Nome, cidade e data de adesão da franquia vêm do cadastro da própria franquia.
      </div>

      {/* ─── Institucional ─────────────────────────────────────────────── */}
      <SectionCard title="Apresentação Institucional" description="Bloco de abertura e missão da plataforma.">
        <div className="space-y-4">
          <div className="space-y-2.5">
            <label className={ROTULO}>Descrição da plataforma</label>
            <textarea rows={3} value={perfil.descricao ?? ""} onChange={(e) => setPerfil({ ...perfil, descricao: e.target.value })} className={CAMPO} />
          </div>
          <div className="space-y-2.5">
            <label className={ROTULO}>Nossa Missão</label>
            <textarea rows={3} value={perfil.missao ?? ""} onChange={(e) => setPerfil({ ...perfil, missao: e.target.value })} className={CAMPO} />
          </div>
        </div>
      </SectionCard>

      {/* ─── Listas com ícone ──────────────────────────────────────────── */}
      <ListaEditavel
        titulo="Tecnologia e Inovação"
        descricao="Itens exibidos em grade, com ícone."
        itens={lista("tecnologiaItens")}
        icones={ICONES_TECNOLOGIA}
        onAdd={() => addItem("tecnologiaItens")}
        onRemove={(i) => removeItem("tecnologiaItens", i)}
        onEdit={(i, patch) => editItem("tecnologiaItens", i, patch)}
      />

      <ListaEditavel
        titulo="Segurança da Plataforma"
        descricao="Itens exibidos em grade, com ícone."
        itens={lista("segurancaItens")}
        icones={ICONES_SEGURANCA}
        onAdd={() => addItem("segurancaItens")}
        onRemove={(i) => removeItem("segurancaItens", i)}
        onEdit={(i, patch) => editItem("segurancaItens", i, patch)}
      />

      <ListaEditavel
        titulo="Certificações e Conformidade"
        descricao="Exibidas em lista, com um texto de apoio opcional."
        itens={lista("certificacoes")}
        comDescricao
        onAdd={() => addItem("certificacoes")}
        onRemove={(i) => removeItem("certificacoes", i)}
        onEdit={(i, patch) => editItem("certificacoes", i, patch)}
      />

      {/* ─── Contato ───────────────────────────────────────────────────── */}
      <SectionCard title="Contato Institucional" description="Cada item vira um atalho no app (ligar, abrir WhatsApp, e-mail, site).">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2.5">
            <label className={ROTULO}>Telefone</label>
            <input value={perfil.contatoTelefone ?? ""} onChange={(e) => setPerfil({ ...perfil, contatoTelefone: e.target.value })} placeholder="0800 999 0001" className={CAMPO} />
          </div>
          <div className="space-y-2.5">
            <label className={ROTULO}>WhatsApp (com DDI)</label>
            <input value={perfil.contatoWhatsapp ?? ""} onChange={(e) => setPerfil({ ...perfil, contatoWhatsapp: e.target.value })} placeholder="+55 17 99999-0000" className={CAMPO} />
          </div>
          <div className="space-y-2.5">
            <label className={ROTULO}>E-mail</label>
            <input value={perfil.contatoEmail ?? ""} onChange={(e) => setPerfil({ ...perfil, contatoEmail: e.target.value })} placeholder="contato@techdriver.com.br" className={CAMPO} />
          </div>
          <div className="space-y-2.5">
            <label className={ROTULO}>Website</label>
            <input value={perfil.contatoWebsite ?? ""} onChange={(e) => setPerfil({ ...perfil, contatoWebsite: e.target.value })} placeholder="techdriver.com.br" className={CAMPO} />
          </div>
        </div>
      </SectionCard>

      {/* ─── Redes sociais ─────────────────────────────────────────────── */}
      <SectionCard
        title="Redes Sociais"
        description="Uma URL por rede. Links inativos somem do app sem precisar apagar o cadastro."
      >
        <div className="space-y-2.5">
          {links.map((l) => (
            <div key={l.id} className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-950 p-3.5">
              <div className="min-w-0">
                <p className="font-semibold text-white">{REDES_SOCIAIS.find((r) => r.valor === l.rede)?.rotulo ?? l.rede}</p>
                <p className="truncate text-xs text-neutral-500">{l.url}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button onClick={() => void alternarLink(l)} className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${l.ativo ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-neutral-700 bg-neutral-800 text-neutral-400"}`}>
                  {l.ativo ? "Ativo" : "Inativo"}
                </button>
                <button onClick={() => void companyService.removeSocialLink(l.id).then(carregar)} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
          {links.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-8 text-neutral-500">
              <Share2 size={26} />
              <p className="text-sm">Nenhuma rede cadastrada.</p>
            </div>
          )}

          {redesDisponiveis.length > 0 && (
            <div className="flex flex-col gap-2 rounded-xl border border-dashed border-neutral-700 p-3.5 sm:flex-row">
              <select value={novoLink.rede} onChange={(e) => setNovoLink({ ...novoLink, rede: e.target.value as SocialNetwork })} className={`${CAMPO} sm:w-48`}>
                {redesDisponiveis.map((r) => <option key={r.valor} value={r.valor}>{r.rotulo}</option>)}
              </select>
              <input value={novoLink.url} onChange={(e) => setNovoLink({ ...novoLink, url: e.target.value })} placeholder="https://instagram.com/suaconta" className={CAMPO} />
              <button onClick={() => void adicionarLink()} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF]">
                <Plus size={15} /> Adicionar
              </button>
            </div>
          )}
        </div>
      </SectionCard>

      {/* ─── Versões do app ────────────────────────────────────────────── */}
      <SectionCard
        title="Versões Publicadas do Aplicativo"
        description="A versão e o build exibidos no app são lidos do próprio binário instalado. O que se cadastra aqui é a data de lançamento e as notas — casadas pela versão + build."
      >
        <div className="space-y-2.5">
          {versoes.map((v) => (
            <div key={v.id} className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-950 p-3.5">
              <div className="min-w-0">
                <p className="font-semibold text-white">{v.plataforma === "ANDROID" ? "Android" : "iOS"} · {v.versao} <span className="text-neutral-500">(build {v.build})</span></p>
                <p className="truncate text-xs text-neutral-500">
                  {new Date(v.dataLancamento).toLocaleDateString("pt-BR", { timeZone: "UTC" })}
                  {v.notas ? ` — ${v.notas}` : ""}
                </p>
              </div>
              <button onClick={() => void companyService.removeVersion(v.id).then(carregar)} className="shrink-0 rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {versoes.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-8 text-neutral-500">
              <Smartphone size={26} />
              <p className="text-sm">Nenhuma versão registrada.</p>
            </div>
          )}

          <div className="grid gap-2 rounded-xl border border-dashed border-neutral-700 p-3.5 sm:grid-cols-5">
            <select value={novaVersao.plataforma} onChange={(e) => setNovaVersao({ ...novaVersao, plataforma: e.target.value as AppPlatform })} className={CAMPO}>
              <option value="ANDROID">Android</option>
              <option value="IOS">iOS</option>
            </select>
            <input value={novaVersao.versao} onChange={(e) => setNovaVersao({ ...novaVersao, versao: e.target.value })} placeholder="1.0.0" className={CAMPO} />
            <input value={novaVersao.build} onChange={(e) => setNovaVersao({ ...novaVersao, build: e.target.value })} placeholder="build (ex.: 1)" className={CAMPO} />
            <input type="date" value={novaVersao.dataLancamento} onChange={(e) => setNovaVersao({ ...novaVersao, dataLancamento: e.target.value })} className={CAMPO} />
            <button onClick={() => void adicionarVersao()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF]">
              <Plus size={15} /> Registrar
            </button>
            <input value={novaVersao.notas} onChange={(e) => setNovaVersao({ ...novaVersao, notas: e.target.value })} placeholder="Notas da versão (opcional)" className={`${CAMPO} sm:col-span-5`} />
          </div>
        </div>
      </SectionCard>

      {/* ─── Licenciamento / copyright ─────────────────────────────────── */}
      <SectionCard title="Licenciamento e Copyright" description="Rodapé institucional da tela.">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2.5">
            <label className={ROTULO}>Texto de licenciamento</label>
            <textarea rows={2} value={perfil.licenciamentoTexto ?? ""} onChange={(e) => setPerfil({ ...perfil, licenciamentoTexto: e.target.value })} className={CAMPO} />
          </div>
          <div className="space-y-2.5">
            <label className={ROTULO}>Texto de copyright</label>
            <textarea rows={2} value={perfil.copyrightTexto ?? ""} onChange={(e) => setPerfil({ ...perfil, copyrightTexto: e.target.value })} className={CAMPO} />
          </div>
        </div>
      </SectionCard>
    </div>
  );
};

/* ─── Editor genérico de lista (título + ícone [+ descrição]) ─────────────── */

const ListaEditavel: React.FC<{
  titulo: string;
  descricao: string;
  itens: CompanyListItem[];
  icones?: readonly { valor: string; rotulo: string }[];
  comDescricao?: boolean;
  onAdd: () => void;
  onRemove: (i: number) => void;
  onEdit: (i: number, patch: Partial<CompanyListItem>) => void;
}> = ({ titulo, descricao, itens, icones, comDescricao, onAdd, onRemove, onEdit }) => (
  <SectionCard
    title={titulo}
    description={descricao}
    actions={<button onClick={onAdd} className={BTN_SEC}><Plus size={13} className="mr-1 inline" /> Adicionar item</button>}
  >
    <div className="space-y-2.5">
      {itens.map((item, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-xl border border-neutral-800 bg-neutral-950 p-3.5 sm:flex-row sm:items-start">
          <input
            value={item.titulo}
            onChange={(e) => onEdit(i, { titulo: e.target.value })}
            placeholder="Título do item"
            className={CAMPO}
          />
          {icones && (
            <select value={item.icone ?? ""} onChange={(e) => onEdit(i, { icone: e.target.value || null })} className={`${CAMPO} sm:w-56`}>
              <option value="">Sem ícone</option>
              {icones.map((ic) => <option key={ic.valor} value={ic.valor}>{ic.rotulo}</option>)}
            </select>
          )}
          {comDescricao && (
            <input
              value={item.descricao ?? ""}
              onChange={(e) => onEdit(i, { descricao: e.target.value })}
              placeholder="Descrição (opcional)"
              className={CAMPO}
            />
          )}
          <button onClick={() => onRemove(i)} className="shrink-0 self-start rounded-lg border border-neutral-700 bg-neutral-900 p-2.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300">
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      {itens.length === 0 && <p className="py-6 text-center text-sm text-neutral-500">Nenhum item. Use “Adicionar item”.</p>}
    </div>
  </SectionCard>
);

export default InstitucionalPage;
