import React from "react";
import { usePortal } from "../PortalContext";
import { Badge, Card, ErrorBox, Loading, PageTitle, SemFranquia } from "../ui";

const ACOES: Record<string, string> = {
  view: "consultar", download: "baixar", create: "criar", export: "exportar",
};

const MinhasFranquias: React.FC = () => {
  const { franquias, carregando, erro, atual, selecionarFranquia } = usePortal();
  if (carregando) return <Loading />;
  if (erro) return <ErrorBox>{erro}</ErrorBox>;

  return (
    <>
      <PageTitle title="Minhas Franquias" subtitle="As franquias que o seu escritório atende e que o seu usuário pode acessar. As permissões abaixo são a interseção do que a franquia liberou para o escritório com o que o escritório liberou para você." />
      {franquias.length === 0 ? <SemFranquia /> : (
        <div className="grid gap-3 md:grid-cols-2">
          {franquias.map((f) => {
            const modulos = Object.entries(f.permissoes ?? {}).filter(([, v]) => Object.values(v).some(Boolean));
            const ativa = atual?.tenantId === f.tenantId;
            return (
              <Card key={f.tenantId} className={ativa ? "ring-1 ring-blue-500" : ""} accent={ativa ? "#3C82FF" : undefined}>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold text-white">{f.nome}</p>
                    <p className="text-xs text-neutral-500">{f.cidade ? `${f.cidade}/${f.estado}` : "—"}</p>
                  </div>
                  {ativa ? <Badge>ATUAL</Badge> : (
                    <button onClick={() => selecionarFranquia(f.tenantId)} className="rounded-md border border-neutral-700 px-2.5 py-1 text-xs text-neutral-300 hover:bg-neutral-800">Selecionar</button>
                  )}
                </div>
                <div className="mt-3 space-y-1">
                  {modulos.length === 0 && <p className="text-xs text-neutral-600">Sem permissões configuradas para esta franquia.</p>}
                  {modulos.map(([mod, acoes]) => (
                    <p key={mod} className="text-xs text-neutral-400">
                      <span className="capitalize text-neutral-300">{mod}</span>: {Object.entries(acoes).filter(([, v]) => v).map(([a]) => ACOES[a] ?? a).join(", ")}
                    </p>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
};

export default MinhasFranquias;
