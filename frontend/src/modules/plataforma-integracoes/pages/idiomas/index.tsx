import React, { useEffect, useState } from "react";
import { Plus, Trash2, Star, Languages as LanguagesIcon } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { AppLanguage, languagesService } from "../../../../services/languages.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard } from "../../components/shared";

const FORM_VAZIO = { codigo: "", nome: "", bandeira: "", ordem: 0 };

const IdiomasPage: React.FC = () => {
  const [itens, setItens] = useState<AppLanguage[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    languagesService.listAll().then(setItens).finally(() => setLoading(false));
  };
  useEffect(carregar, []);

  const abrirNovo = () => { setForm({ ...FORM_VAZIO, ordem: itens.length }); setModalAberto(true); };

  const salvar = async () => {
    if (!form.codigo.trim() || !form.nome.trim() || !form.bandeira.trim()) return;
    setSalvando(true);
    try {
      await languagesService.create(form);
      setModalAberto(false);
      carregar();
    } finally {
      setSalvando(false);
    }
  };

  const alternarAtivo = async (l: AppLanguage) => { await languagesService.update(l.id, { ativo: !l.ativo }); carregar(); };
  const definirPadrao = async (l: AppLanguage) => { await languagesService.update(l.id, { padrao: true }); carregar(); };
  const remover = async (l: AppLanguage) => { await languagesService.remove(l.id).catch((e) => alert(e?.response?.data?.message ?? "Não foi possível remover.")); carregar(); };

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader
        title="Idiomas"
        subtitle="Idiomas disponíveis na Central de Idiomas do app motorista — cada usuário escolhe o próprio, individualmente."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Idioma</button>}
      />
      <PlataformaTopNav />

      <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5 text-xs text-neutral-400">
        Isso é uma configuração <strong className="text-neutral-200">global da plataforma</strong> (não por franquia) — cadastrar um idioma aqui já é o suficiente pra ele aparecer no app; os textos de interface (menu, telas) só ficam traduzidos de fato se o idioma já tiver um dicionário embarcado no app (hoje: Português, Inglês e Espanhol).
      </div>

      <SectionCard title="Idiomas Cadastrados" description={`${itens.length} idioma(s).`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : (
          <div className="space-y-2.5">
            {itens.sort((a, b) => a.ordem - b.ordem).map((l) => (
              <div key={l.id} className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-950 p-3.5">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{l.bandeira}</span>
                  <div>
                    <p className="flex items-center gap-1.5 font-semibold text-white">
                      {l.nome}
                      {l.padrao && <Star size={13} className="text-amber-400" fill="currentColor" />}
                    </p>
                    <p className="text-xs text-neutral-500">{l.codigo}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {!l.padrao && (
                    <button onClick={() => void definirPadrao(l)} className="rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-400 hover:border-amber-500 hover:text-amber-300">
                      Definir como padrão
                    </button>
                  )}
                  <button onClick={() => void alternarAtivo(l)} className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${l.ativo ? "border-emerald-800/40 bg-emerald-500/10 text-emerald-300" : "border-neutral-700 bg-neutral-800 text-neutral-400"}`}>
                    {l.ativo ? "Ativo" : "Inativo"}
                  </button>
                  <button onClick={() => void remover(l)} disabled={l.padrao} className="rounded-lg border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-400 transition hover:border-red-600 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
            {itens.length === 0 && (
              <div className="flex flex-col items-center gap-2 py-10 text-neutral-500">
                <LanguagesIcon size={28} />
                <p className="text-sm">Nenhum idioma cadastrado.</p>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Novo Idioma</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Código (ex.: fr-FR)</label>
              <input value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Bandeira (emoji)</label>
              <input value={form.bandeira} onChange={(e) => setForm({ ...form, bandeira: e.target.value })} placeholder="🇫🇷" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Français" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900">Cancelar</button>
            <button type="button" disabled={!form.codigo.trim() || !form.nome.trim() || !form.bandeira.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Criar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default IdiomasPage;
