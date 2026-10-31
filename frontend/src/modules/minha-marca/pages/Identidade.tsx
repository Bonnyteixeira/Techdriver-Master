import React from "react";
import { Check, Copy, Globe, Sparkles } from "lucide-react";
import { useToast } from "../../../components/ui/toast";
import { useMarca } from "../MarcaContext";
import { ComPrevia } from "../components/Layout";
import { Secao } from "../components/campos";

/* Identidade — nome do aplicativo e endereço público por onde o app carrega a marca. */

const LIMITE_NOME = 60;

const Identidade: React.FC = () => {
  const { form: f, set, podeEditar, branding } = useMarca();
  const { toast } = useToast();
  const urlPublica = branding ? `${window.location.origin}/api/v1/branding/public/${branding.slug}` : "";
  const vazio = !f.appName.trim();

  const copiar = async () => {
    try { await navigator.clipboard.writeText(urlPublica); toast({ variant: "success", title: "Endereço copiado" }); }
    catch { toast({ variant: "destructive", title: "Não foi possível copiar" }); }
  };

  return (
    <ComPrevia>
      <Secao icone={<Sparkles size={17} />} titulo="Nome do aplicativo" descricao="Como o app se apresenta para passageiros e motoristas." cor="#A855F7">
        <label className="flex max-w-xl flex-col gap-2">
          <span className="flex justify-between text-sm font-medium text-neutral-200">
            Nome exibido
            <span className={`text-xs tabular-nums ${f.appName.length >= LIMITE_NOME ? "text-amber-400" : "text-neutral-500"}`}>{f.appName.length}/{LIMITE_NOME}</span>
          </span>
          <input
            value={f.appName}
            maxLength={LIMITE_NOME}
            disabled={!podeEditar}
            onChange={(e) => set("appName", e.target.value)}
            placeholder="Ex.: Move Brasil"
            aria-invalid={vazio}
            className={`h-12 rounded-xl border bg-neutral-950 px-4 text-base text-white outline-none transition focus:border-blue-500 disabled:opacity-60 ${vazio ? "border-rose-700/70" : "border-neutral-700"}`}
          />
          {vazio && <span className="text-xs text-rose-300">O nome é obrigatório para salvar a marca.</span>}
        </label>

        <div className="mt-6 border-t border-neutral-800 pt-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-neutral-500">Onde o nome aparece</p>
          <ul className="grid gap-2.5 text-sm text-neutral-300 sm:grid-cols-3">
            {["Topo do aplicativo", "Tela de abertura", "Abaixo do ícone no celular"].map((l) => (
              <li key={l} className="flex items-center gap-2"><Check size={14} className="shrink-0 text-[#A855F7]" /> {l}</li>
            ))}
          </ul>
        </div>
      </Secao>

      <Secao icone={<Globe size={17} />} titulo="Endereço público da marca" descricao="O aplicativo lê a marca por este endereço antes do login. Não é preciso alterá-lo." cor="#38BDF8">
        <div className="flex max-w-xl items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-950/60 py-1.5 pl-4 pr-1.5">
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-neutral-300" title={urlPublica}>/branding/public/{branding?.slug}</span>
          <button type="button" onClick={() => void copiar()} className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-neutral-700 px-3 text-xs font-semibold text-neutral-300 transition hover:border-[#3C82FF] hover:text-white">
            <Copy size={13} /> Copiar
          </button>
        </div>
        <p className="mt-3 text-xs text-neutral-500">Identificador da operação: <span className="font-mono text-neutral-400">{branding?.slug}</span></p>
      </Secao>
    </ComPrevia>
  );
};

export default Identidade;
