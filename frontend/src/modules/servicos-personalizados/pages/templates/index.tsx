import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { useToast } from "../../../../components/ui/toast";
import { ServicosPageHeader, ServicosTopNav, ServicoIcon, FranquiaGuard } from "../../components/shared";
import {
  servicosPersonalizadosService, servicoVazio, TEMPLATES, TemplateServico, mensagemErroServicos,
} from "../../../../services/servicos-personalizados-mock.service";

const TemplatesServico: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const { user } = useAuth();
  const { toast } = useToast();
  const [criandoChave, setCriandoChave] = useState<string | null>(null);

  const tid = rede.tenantId ?? rede.tenants[0]?.id ?? "";

  const criarDeTemplate = async (t: TemplateServico) => {
    if (!tid) { toast({ variant: "destructive", title: "Selecione uma franquia", description: "Escolha a franquia em “Visualização da Rede”." }); return; }
    setCriandoChave(t.chave);
    try {
      const base = t.aplicar(servicoVazio(tid));
      const novo = await servicosPersonalizadosService.create({ ...base, nomeInterno: t.chave, codigo: t.chave.toUpperCase() }, user?.name);
      toast({ variant: "success", title: "Serviço criado do template", description: `“${t.nome}” pronto para configurar.` });
      navigate(`/servicos-personalizados/servicos/${novo.id}`);
    } catch (error) {
      toast({ variant: "destructive", title: "Erro ao criar", description: mensagemErroServicos(error, "Não foi possível criar o serviço.") });
    } finally {
      setCriandoChave(null);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <ServicosPageHeader title="Templates" subtitle="Biblioteca de modelos prontos — crie um serviço em segundos." />
      <ServicosTopNav />
      <RedeVisaoBar />

      <FranquiaGuard>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TEMPLATES.map((t) => (
            <div key={t.chave} className="flex flex-col rounded-xl border border-neutral-800 bg-neutral-900 p-4 transition hover:border-neutral-700">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: `${t.cor}22`, color: t.cor }}><ServicoIcon name={t.icone} size={22} /></span>
                <div>
                  <p className="font-semibold text-white">{t.nome}</p>
                  <p className="text-xs text-neutral-500">{t.categoriaNome} · {t.precoSugerido > 0 ? fmtBRL(t.precoSugerido) : "Grátis"}</p>
                </div>
              </div>
              <p className="mt-3 flex-1 text-sm text-neutral-400">{t.descricao}</p>
              <button
                onClick={() => void criarDeTemplate(t)}
                disabled={criandoChave === t.chave}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0055FF] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"
              >
                <Sparkles size={15} /> {criandoChave === t.chave ? "Criando..." : "Criar Serviço a partir do Template"}
              </button>
            </div>
          ))}
        </div>
      </FranquiaGuard>
    </div>
  );
};

export default TemplatesServico;
