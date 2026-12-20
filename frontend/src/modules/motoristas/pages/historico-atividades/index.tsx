import React from "react";
import { BadgeCheck, Eye, FileText, Layers, ListFilter, UserCog, UserPlus, Wallet } from "lucide-react";
import { MotoristasPageHeader, MotoristasTopNav } from "../../components/shared";
import { ConfigFeedHistorico, FeedHistoricoAtividades } from "../../../../components/historico-atividades/FeedHistoricoAtividades";

// Histórico de Atividades dos motoristas — grupos espelham
// backend/src/motoristas/atividades.catalogo.ts.
type GrupoAtividade = "CADASTRO" | "DOCUMENTOS" | "STATUS" | "DADOS" | "CATEGORIAS" | "FINANCEIRO" | "ACESSOS" | "OUTROS";

const CONFIG: ConfigFeedHistorico<GrupoAtividade> = {
  endpoint: "/motoristas/atividades",
  grupos: {
    CADASTRO: { label: "Cadastro", icon: <UserPlus size={14} />, cor: "#3C82FF" },
    DOCUMENTOS: { label: "Documentos", icon: <FileText size={14} />, cor: "#38BDF8" },
    STATUS: { label: "Status", icon: <BadgeCheck size={14} />, cor: "#F59E0B" },
    DADOS: { label: "Dados e perfil", icon: <UserCog size={14} />, cor: "#A3A3A3" },
    CATEGORIAS: { label: "Categorias", icon: <Layers size={14} />, cor: "#A78BFA" },
    FINANCEIRO: { label: "Financeiro", icon: <Wallet size={14} />, cor: "#34D399" },
    OUTROS: { label: "Outros", icon: <ListFilter size={14} />, cor: "#737373" },
    ACESSOS: { label: "Acessos a documentos", icon: <Eye size={14} />, cor: "#737373" },
  },
  ordemChips: ["CADASTRO", "DOCUMENTOS", "STATUS", "DADOS", "CATEGORIAS", "FINANCEIRO", "OUTROS"],
  gruposSeparados: ["ACESSOS"],
  acoesAlerta: new Set(["BLOQUEIO", "SUSPENSAO", "ADVERTENCIA", "REPROVACAO", "REPROVACAO_CADASTRO", "MOTORISTA_BLOQUEIO_DIVIDA", "PROGRESSAO_CATEGORIA_REMOVIDA"]),
  acoesPositivas: new Set(["DRIVER_APPROVED", "DRIVER_ACTIVATED", "APROVACAO", "PROGRESSAO_CATEGORIA_CONCEDIDA", "CADASTRO_COMPLETADO_APP"]),
  linkFicha: (id) => `/motoristas/${id}`,
  textos: {
    autorProprio: "Pelo motorista no app",
    excluido: "Motorista excluído",
    vazio: "Nada foi registrado para os motoristas no período selecionado.",
    campoBusca: "Motorista",
  },
};

const HistoricoAtividades: React.FC = () => (
  <FeedHistoricoAtividades
    cfg={CONFIG}
    cabecalho={(acoes) => (
      <>
        <MotoristasPageHeader
          title="Histórico de Atividades"
          subtitle="O que aconteceu com os motoristas: cadastros, documentos, status, dados e categorias."
          back
          actions={acoes}
        />
        <MotoristasTopNav />
      </>
    )}
  />
);

export default HistoricoAtividades;
