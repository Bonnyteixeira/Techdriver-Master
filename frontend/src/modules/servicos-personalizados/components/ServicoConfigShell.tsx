import React, { useEffect, useState } from "react";
import { Save } from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../contexts/AuthContext";
import { useToast } from "../../../components/ui/toast";
import { ServicosPageHeader, ServicosTopNav, SectionCard, ServicoIcon, FranquiaGuard } from "./shared";
import {
  servicosPersonalizadosService, Servico, AcaoAuditoria,
} from "../../../services/servicos-personalizados-mock.service";

/**
 * Shell reutilizado pelas telas de configuração por serviço (Precificação,
 * Compatibilidades, Elegibilidade, Distribuição, Regras, Disponibilidade
 * Geográfica). Carrega os serviços da franquia, oferece um seletor e entrega
 * ao filho o serviço selecionado + um setter local; ao salvar, persiste o
 * patch informado e registra auditoria.
 */
export interface ServicoConfigShellProps {
  title: string;
  subtitle: string;
  acaoAuditoria: AcaoAuditoria;
  /** Extrai do serviço editado o patch a ser salvo. */
  buildPatch: (servico: Servico) => Partial<Servico>;
  /** Renderiza o editor da faceta; `set` atualiza o serviço em memória. */
  children: (servico: Servico, set: (patch: Partial<Servico>) => void) => React.ReactNode;
  /** Validação opcional — retorna mensagem de erro ou null. */
  validate?: (servico: Servico) => string | null;
}

const ServicoConfigShell: React.FC<ServicoConfigShellProps> = ({ title, subtitle, acaoAuditoria, buildPatch, children, validate }) => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const { toast } = useToast();

  const [servicos, setServicos] = useState<Servico[]>([]);
  const [loading, setLoading] = useState(true);
  const [selId, setSelId] = useState<string>("");
  const [rascunho, setRascunho] = useState<Servico | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setLoading(true);
    servicosPersonalizadosService.list(rede.tenantId).then((s) => {
      setServicos(s);
      const first = s[0]?.id ?? "";
      setSelId(first);
      setRascunho(s.find((x) => x.id === first) ?? null);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const selecionar = (id: string) => {
    setSelId(id);
    setRascunho(servicos.find((x) => x.id === id) ?? null);
  };

  const set = (patch: Partial<Servico>) => setRascunho((r) => (r ? { ...r, ...patch } : r));

  const salvar = async () => {
    if (!rascunho) return;
    const erro = validate?.(rascunho);
    if (erro) { toast({ variant: "destructive", title: "Verifique os dados", description: erro }); return; }
    setSalvando(true);
    try {
      await servicosPersonalizadosService.update(rascunho.id, buildPatch(rascunho), user?.name, acaoAuditoria, `${title} — “${rascunho.nome}”.`);
      setServicos((prev) => prev.map((s) => (s.id === rascunho.id ? { ...s, ...buildPatch(rascunho) } : s)));
      toast({ variant: "success", title: "Configuração salva", description: `${title} de “${rascunho.nome}” atualizada.` });
    } catch {
      toast({ variant: "destructive", title: "Erro ao salvar", description: "Tente novamente." });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <ServicosPageHeader title={title} subtitle={subtitle} />
      <ServicosTopNav />
      <RedeVisaoBar />

      <FranquiaGuard>
        {loading ? (
          <p className="py-10 text-center text-sm text-neutral-500">Carregando serviços...</p>
        ) : servicos.length === 0 ? (
          <SectionCard><p className="py-8 text-center text-sm text-neutral-400">Nenhum serviço cadastrado. Crie um serviço primeiro na aba “Serviços”.</p></SectionCard>
        ) : (
          <>
            <SectionCard title="Selecione o Serviço">
              <div className="flex flex-wrap gap-2">
                {servicos.map((s) => (
                  <button key={s.id} type="button" onClick={() => selecionar(s.id)} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition ${selId === s.id ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"}`}>
                    <span style={{ color: s.cor }}><ServicoIcon name={s.icone} size={16} /></span> {s.nome}
                  </button>
                ))}
              </div>
            </SectionCard>

            {rascunho && (
              <>
                {children(rascunho, set)}
                <div className="sticky bottom-0 flex justify-end rounded-xl border border-neutral-800 bg-neutral-950/95 p-4 backdrop-blur">
                  <button type="button" onClick={() => void salvar()} disabled={salvando} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"><Save size={15} /> {salvando ? "Salvando..." : "Salvar Configuração"}</button>
                </div>
              </>
            )}
          </>
        )}
      </FranquiaGuard>
    </div>
  );
};

export default ServicoConfigShell;
