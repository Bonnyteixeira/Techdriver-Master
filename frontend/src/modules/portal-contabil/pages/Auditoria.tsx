import React, { useEffect, useState } from "react";
import { usePortal } from "../PortalContext";
import { portalContabilService } from "../../../services/portal-contabil.service";
import { Card, Empty, ErrorBox, Loading, PageTitle, SemFranquia } from "../ui";

const ACAO_LABEL: Record<string, string> = {
  CONTAB_PORTAL_INVITE_ACCEPT: "Convite aceito",
  CONTAB_PORTAL_REQUEST_CREATE: "Solicitação criada",
  CONTAB_PORTAL_REQUEST_UPDATE: "Solicitação atualizada",
  CONTAB_PORTAL_REQUEST_CANCEL: "Solicitação cancelada",
  CONTAB_PORTAL_PACKAGE_CREATE: "Pacote gerado",
  CONTAB_PORTAL_EXPORT_CREATE: "Exportação criada",
  CONTAB_PORTAL_EXPORT_DOWNLOAD: "Exportação baixada",
  CONTAB_PORTAL_DOCUMENTO_DOWNLOAD: "Documento baixado",
};

type Log = { id: string; action: string; resource_id: string; created_at: string; metadata: Record<string, unknown> };

const Auditoria: React.FC = () => {
  const { atual, franquias, carregando: ctxLoad } = usePortal();
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!atual) return;
    setLoading(true); setErro(null);
    portalContabilService.auditoria(atual.tenantId)
      .then(setLogs)
      .catch((e) => setErro(e?.response?.data?.message ?? "Sem permissão para auditoria nesta franquia."))
      .finally(() => setLoading(false));
  }, [atual]);

  if (ctxLoad) return <Loading />;
  if (franquias.length === 0) return <><PageTitle title="Auditoria" /><SemFranquia /></>;

  return (
    <>
      <PageTitle title="Auditoria" subtitle={`${atual?.nome ?? ""} — trilha das ações do seu escritório nesta franquia. Somente leitura, imutável.`} />
      {loading && <Loading />}
      {erro && <ErrorBox>{erro}</ErrorBox>}
      {!loading && !erro && (logs.length === 0 ? <Empty>Nenhuma ação registrada ainda.</Empty> : (
        <Card className="p-0" accent="#F59E0B">
          <ul className="divide-y divide-neutral-800">
            {logs.map((l) => (
              <li key={l.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="text-neutral-200">{ACAO_LABEL[l.action] ?? l.action}</span>
                <span className="text-xs text-neutral-500">{new Date(l.created_at).toLocaleString("pt-BR")}</span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </>
  );
};

export default Auditoria;
