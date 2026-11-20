import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, XCircle, Smartphone, Car, RefreshCw, Loader2, Info } from "lucide-react";
import { getProntidaoApp } from "../services/franchisees.service";
import type { ProntidaoApp } from "../services/franchisees.service";

// RN-036 — "A cidade aparece no app, mas o cadastro diz que o serviço não
// está disponível": o app só deixa cadastrar/entrar/pedir corrida quando a
// operação está PRONTA para aquele público. Este card mostra exatamente o que
// o backend avalia (GET /franchisees/:id/production-readiness), separado por
// Passageiro e Motorista, com o atalho para a tela onde cada item se resolve.

type Contexto = "matriz" | "franquia";

interface Acao { rotulo: string; rota: string | null; dica?: string }

// Onde cada item se resolve no painel. `rota` null = não é ação desta tela
// (ex.: homologação é feita pela Matriz; modalidade só no wizard da Matriz).
function acaoDoItem(id: string, ctx: Contexto, tenantId: string): Acao | null {
  switch (id) {
    case "status":
      return ctx === "matriz"
        ? { rotulo: "Use o botão Ativar no topo desta página", rota: null }
        : { rotulo: "Aguardando homologação pela Matriz", rota: null };
    case "cidade":
      return ctx === "matriz" ? { rotulo: "Editar franquia", rota: `/franquias/${tenantId}/editar` } : { rotulo: "Solicite à Matriz", rota: null };
    case "tarifa":
      return { rotulo: "Categorias & Tarifas", rota: "/categorias", dica: "Crie uma categoria ativa com tarifa (bandeirada, km ou mínima)." };
    case "pagamento":
      return { rotulo: "Pagamentos", rota: "/pagamentos", dica: "Cadastre um gateway ativo ou habilite Dinheiro nos métodos de pagamento." };
    case "contratoMotorista":
      return { rotulo: "Jurídico › Contratos", rota: "/juridico-contratos/contratos", dica: "Crie um contrato do tipo \"Contrato de Parceria\" com status Ativo ou Pendente de Assinatura." };
    case "tiposDocumento":
      return { rotulo: "Motoristas › Documentos obrigatórios", rota: "/motoristas/documentos-obrigatorios", dica: "Cadastre ao menos um tipo de documento ativo (ex.: CNH)." };
    case "modalidade":
      return ctx === "matriz"
        ? { rotulo: "Editar franquia › Modelo de Operação", rota: `/franquias/${tenantId}/editar`, dica: "Defina ao menos uma forma de cobrança do motorista (assinatura, diária, porcentagem ou híbrido)." }
        : { rotulo: "Solicite à Matriz", rota: null, dica: "A forma de cobrança do motorista é definida pela Matriz no cadastro da franquia." };
    case "fcm":
      return { rotulo: "Central de Notificações › Configurações", rota: "/central-notificacoes", dica: "Opcional: sem configuração própria o push usa o projeto da Matriz." };
    default:
      return null;
  }
}

const ProntidaoAppCard: React.FC<{
  tenantId: string;
  contexto: Contexto;
  /** Abre a tela já escopada na franquia (Matriz) ou direto (franqueado). */
  onIr: (rota: string) => void;
  /** Esconde o card quando passageiro e motorista já estão liberados. */
  ocultarQuandoPronto?: boolean;
}> = ({ tenantId, contexto, onIr, ocultarQuandoPronto }) => {
  const [dados, setDados] = useState<ProntidaoApp | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    setCarregando(true);
    setErro(null);
    getProntidaoApp(tenantId)
      .then(setDados)
      .catch(() => setErro("Não foi possível verificar a prontidão da operação."))
      .finally(() => setCarregando(false));
  }, [tenantId]);

  useEffect(() => { carregar(); }, [carregar]);

  if (ocultarQuandoPronto && dados?.prontoPassageiro && dados?.prontoMotorista) return null;

  const Selo: React.FC<{ ok: boolean; rotulo: string; icone: React.ReactNode }> = ({ ok, rotulo, icone }) => (
    <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>
      {icone}
      {rotulo}: {ok ? "liberado no app" : "bloqueado no app"}
    </div>
  );

  return (
    <div className="rounded-2xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-base font-semibold text-white">Prontidão para o aplicativo</p>
          <p className="mt-1 max-w-2xl text-xs text-neutral-400">
            O que o app exige para passageiros e motoristas desta cidade conseguirem se cadastrar, entrar e pedir corridas.
            Item pendente faz o app mostrar "serviço ainda não disponível nesta cidade".
          </p>
        </div>
        <button type="button" onClick={carregar} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 px-3 py-1.5 text-xs font-semibold text-neutral-300 hover:bg-neutral-800">
          {carregando ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Verificar de novo
        </button>
      </div>

      {erro && <p className="mt-3 text-sm text-red-300">{erro}</p>}

      {dados && (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <Selo ok={dados.prontoPassageiro} rotulo="Passageiro" icone={<Smartphone size={15} />} />
            <Selo ok={dados.prontoMotorista} rotulo="Motorista" icone={<Car size={15} />} />
          </div>

          <ul className="mt-4 divide-y divide-neutral-800 overflow-hidden rounded-xl border border-neutral-800">
            {dados.itens.filter((i) => i.id !== "operacao").map((item) => {
              const acao = acaoDoItem(item.id, contexto, tenantId);
              const quem = item.bloqueiaPara.length === 0
                ? "Recomendado"
                : item.bloqueiaPara.length === 2 ? "Passageiro e motorista" : item.bloqueiaPara[0] === "PASSAGEIRO" ? "Passageiro" : "Motorista";
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-3 bg-neutral-950/60 px-4 py-3">
                  {item.ok
                    ? <CheckCircle2 size={18} className="shrink-0 text-emerald-400" />
                    : item.bloqueiaPara.length === 0
                      ? <Info size={18} className="shrink-0 text-amber-400" />
                      : <XCircle size={18} className="shrink-0 text-red-400" />}
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm ${item.ok ? "text-neutral-300" : "font-semibold text-white"}`}>{item.descricao}</p>
                    <p className="text-[11px] uppercase tracking-wider text-neutral-500">{quem}</p>
                    {!item.ok && acao?.dica && <p className="mt-1 text-xs text-neutral-400">{acao.dica}</p>}
                  </div>
                  {!item.ok && acao && (
                    acao.rota ? (
                      <button
                        type="button"
                        onClick={() => onIr(acao.rota!)}
                        className="rounded-lg bg-[#0055FF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1A6BFF]"
                      >
                        {acao.rotulo}
                      </button>
                    ) : (
                      <span className="text-xs text-neutral-400">{acao.rotulo}</span>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
};

export default ProntidaoAppCard;
