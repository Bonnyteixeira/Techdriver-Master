import React from "react";
import { BadgeCheck, CreditCard, ListFilter, UserCog, UserPlus } from "lucide-react";
import { PassageirosPageHeader, PassageirosTopNav } from "../../components/shared";
import { ConfigFeedHistorico, FeedHistoricoAtividades } from "../../../../components/historico-atividades/FeedHistoricoAtividades";

// Histórico de Atividades dos passageiros — grupos espelham
// backend/src/passageiros/atividades.catalogo.ts.
type GrupoAtividadePassageiro = "CADASTRO" | "DADOS" | "STATUS" | "PAGAMENTO" | "OUTROS";

const CONFIG: ConfigFeedHistorico<GrupoAtividadePassageiro> = {
  endpoint: "/passageiros/atividades",
  grupos: {
    CADASTRO: { label: "Cadastro", icon: <UserPlus size={14} />, cor: "#3C82FF" },
    DADOS: { label: "Dados e perfil", icon: <UserCog size={14} />, cor: "#A3A3A3" },
    STATUS: { label: "Status e sanções", icon: <BadgeCheck size={14} />, cor: "#F59E0B" },
    PAGAMENTO: { label: "Formas de pagamento", icon: <CreditCard size={14} />, cor: "#34D399" },
    OUTROS: { label: "Outros", icon: <ListFilter size={14} />, cor: "#737373" },
  },
  ordemChips: ["CADASTRO", "DADOS", "STATUS", "PAGAMENTO", "OUTROS"],
  acoesAlerta: new Set(["PASSENGER_BLOCKED", "PASSENGER_SUSPENDED", "ADVERTENCIA", "SUSPENSAO", "BLOQUEIO_PERMANENTE", "EXCLUSAO"]),
  acoesPositivas: new Set(["PASSENGER_ACTIVATED", "CADASTRO_COMPLETADO_APP"]),
  linkFicha: (id) => `/passageiros/${id}`,
  textos: {
    autorProprio: "Pelo passageiro no app",
    excluido: "Passageiro excluído",
    vazio: "Nada foi registrado para os passageiros no período selecionado.",
    campoBusca: "Passageiro",
  },
};

const HistoricoAtividades: React.FC = () => (
  <FeedHistoricoAtividades
    cfg={CONFIG}
    cabecalho={(acoes) => (
      <>
        <PassageirosPageHeader
          title="Histórico de Atividades"
          subtitle="O que aconteceu com os passageiros: cadastros, dados, status, sanções e formas de pagamento."
          back
          actions={acoes}
        />
        <PassageirosTopNav />
      </>
    )}
  />
);

export default HistoricoAtividades;
