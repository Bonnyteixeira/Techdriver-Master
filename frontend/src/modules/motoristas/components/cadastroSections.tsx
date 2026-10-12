import React, { useState } from "react";
import { Eye } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { Motorista } from "../../../services/motoristas.service";
import { Veiculo } from "../../../services/veiculos.service";
import { Contract } from "../../../services/contracts.service";
import { BillingPlan } from "../../../services/billing-plans.service";
import { DocumentoEnviado, StatusDocumento } from "../../../services/motoristas-mock.service";
import { ServicoPersonalizadoMotorista } from "../../../services/motoristas.service";
import { SectionCard } from "./shared";

// Componentes de seção do cadastro do motorista (Veículo/Documentos/Dados
// Bancários/Contrato/Modalidade) — só leitura por padrão, reaproveitados
// tanto em `visualizar/` (perfil, sem ações) quanto na tela de Análise de
// Cadastro (`aprovacoes/:id/`, com ações via `renderAcoes`).

export const InfoCard: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="group relative overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-br from-neutral-900/80 to-neutral-950 p-3.5 transition-all duration-300 hover:border-neutral-700 hover:shadow-lg hover:shadow-black/20">
    <span className="pointer-events-none absolute inset-y-0 left-0 w-0.5 bg-[#0055FF]/0 transition-colors duration-300 group-hover:bg-[#0055FF]/60" aria-hidden="true" />
    <p className="text-xs uppercase tracking-[0.15em] text-neutral-500">{label}</p>
    {/* Texto vazio também conta como "sem informação" (antes virava um card em branco). */}
    <p className="mt-1.5 text-sm text-neutral-200">{value === null || value === undefined || value === "" ? "—" : value}</p>
  </div>
);

const BILLING_TYPE_LABEL: Record<string, string> = {
  MONTHLY_SUBSCRIPTION: "Mensalidade",
  HYBRID: "Híbrido",
  COMMISSION: "Porcentagem",
  DAILY_FEE: "Diária",
};

/* ─── Veículo ────────────────────────────────────────────────────────────── */

export const VeiculoSection: React.FC<{ veiculo: Veiculo | null; categoriaNome?: string | null; loading?: boolean }> = ({ veiculo, categoriaNome, loading }) => (
  <SectionCard title="Veículo">
    {loading ? (
      <p className="text-sm text-neutral-500">Carregando veículo...</p>
    ) : !veiculo ? (
      <p className="text-sm text-neutral-400">Nenhum veículo cadastrado.</p>
    ) : (
      <>
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-4">
          <InfoCard label="Marca" value={veiculo.marca} />
          <InfoCard label="Modelo" value={veiculo.modelo} />
          <InfoCard label="Ano" value={veiculo.ano} />
          <InfoCard label="Cor" value={veiculo.cor} />
          <InfoCard label="Placa" value={veiculo.placa} />
          <InfoCard label="Categoria" value={categoriaNome ?? veiculo.categoria} />
        </div>
        {veiculo.fotoUrl && (
          <img src={veiculo.fotoUrl} alt="Foto do veículo" className="mt-3.5 max-h-64 rounded-lg border border-neutral-800 object-cover" />
        )}
      </>
    )}
  </SectionCard>
);

/* ─── Documentos ─────────────────────────────────────────────────────────── */

const DOC_STATUS_CLS: Record<StatusDocumento, string> = {
  PENDENTE: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  APROVADO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  REPROVADO: "text-red-300 bg-red-500/10 border-red-800/40",
};
const DOC_STATUS_LABEL: Record<StatusDocumento, string> = { PENDENTE: "Pendente", APROVADO: "Aprovado", REPROVADO: "Reprovado" };

export const DocumentosSection: React.FC<{
  documentos: DocumentoEnviado[];
  loading?: boolean;
  renderAcoes?: (doc: DocumentoEnviado) => React.ReactNode;
}> = ({ documentos, loading, renderAcoes }) => {
  const [visualizando, setVisualizando] = useState<DocumentoEnviado | null>(null);

  return (
    <SectionCard title="Documentos">
      {loading ? (
        <p className="text-sm text-neutral-500">Carregando documentos...</p>
      ) : documentos.length === 0 ? (
        <p className="text-sm text-neutral-400">Nenhum documento enviado ainda.</p>
      ) : (
        <div className="space-y-2.5">
          {documentos.map((doc) => (
            <div key={doc.id} className="flex flex-col gap-2 rounded-lg border border-neutral-800 bg-neutral-950 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-white">{doc.tipoDocumentoNome}</p>
                  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${DOC_STATUS_CLS[doc.status]}`}>{DOC_STATUS_LABEL[doc.status]}</span>
                </div>
                <p className="text-xs text-neutral-500">Enviado em {new Date(doc.dataEnvio).toLocaleDateString("pt-BR")}</p>
                {doc.motivoReprovacao && <p className="mt-1 text-xs text-red-400">Motivo: {doc.motivoReprovacao}</p>}
              </div>
              <div className="flex shrink-0 flex-wrap gap-1.5">
                <button onClick={() => setVisualizando(doc)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-blue-500 hover:text-white transition" title="Visualizar">
                  <Eye size={14} />
                </button>
                {renderAcoes?.(doc)}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!visualizando} onOpenChange={(open) => !open && setVisualizando(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{visualizando?.tipoDocumentoNome}</DialogTitle></DialogHeader>
          {visualizando && (
            visualizando.arquivoUrl.startsWith("data:application/pdf") ? (
              <a href={visualizando.arquivoUrl} download={`${visualizando.tipoDocumentoNome}.pdf`} className="text-sm font-semibold text-blue-400 underline">Baixar PDF</a>
            ) : (
              <img src={visualizando.arquivoUrl} alt={visualizando.tipoDocumentoNome} className="w-full rounded-lg border border-neutral-800" />
            )
          )}
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
};

/* ─── Dados Bancários ────────────────────────────────────────────────────── */

export const BancariosSection: React.FC<{ motorista: Motorista; actions?: React.ReactNode }> = ({ motorista, actions }) => (
  <SectionCard title="Dados Bancários">
    <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-4">
      <InfoCard label="Banco" value={motorista.bank} />
      <InfoCard label="Agência" value={motorista.agency} />
      <InfoCard label="Conta" value={motorista.account} />
      <InfoCard label="Tipo de Conta" value={motorista.accountType} />
      <InfoCard label="Tipo de Chave Pix" value={motorista.pixKeyType} />
      <InfoCard label="Chave Pix" value={motorista.pixKey} />
    </div>
    {actions && <div className="mt-3.5 flex flex-wrap gap-2">{actions}</div>}
  </SectionCard>
);

/* ─── Contrato ───────────────────────────────────────────────────────────── */

export const ContratoSection: React.FC<{ contrato: Contract | null; motorista: Motorista; loading?: boolean }> = ({ contrato, motorista, loading }) => {
  const aceito = !!motorista.contractAcceptedAt;
  const data = motorista.contractAcceptedAt ? new Date(motorista.contractAcceptedAt) : null;
  return (
    <SectionCard title="Contrato">
      {loading ? (
        <p className="text-sm text-neutral-500">Carregando contrato...</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-4">
          <InfoCard label="Contrato Aceito" value={aceito ? "Sim" : "Não"} />
          <InfoCard label="Data" value={data ? data.toLocaleDateString("pt-BR") : "—"} />
          <InfoCard label="Hora" value={data ? data.toLocaleTimeString("pt-BR") : "—"} />
          <InfoCard label="Versão" value={contrato?.version ?? "—"} />
          <InfoCard label="IP" value={motorista.contractAcceptedIp} />
          <InfoCard label="Título do Contrato" value={contrato?.title} />
        </div>
      )}
    </SectionCard>
  );
};

/* ─── Serviços Personalizados ────────────────────────────────────────────── */

export const ServicosSection: React.FC<{ servicos: ServicoPersonalizadoMotorista[]; loading?: boolean }> = ({ servicos, loading }) => (
  <SectionCard title="Serviços Personalizados">
    {loading ? (
      <p className="text-sm text-neutral-500">Carregando serviços...</p>
    ) : servicos.length === 0 ? (
      <p className="text-sm text-neutral-400">Nenhum serviço personalizado selecionado no cadastro.</p>
    ) : (
      <div className="flex flex-wrap gap-2">
        {servicos.map((s) => (
          <span
            key={s.id}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold"
            style={{ borderColor: `${s.cor}66`, backgroundColor: `${s.cor}1A`, color: s.cor }}
            title={s.descricao ?? undefined}
          >
            {s.nome}
          </span>
        ))}
      </div>
    )}
  </SectionCard>
);

/* ─── Modalidade ─────────────────────────────────────────────────────────── */

export const ModalidadeSection: React.FC<{ plano: BillingPlan | null; loading?: boolean }> = ({ plano, loading }) => (
  <SectionCard title="Modalidade Operacional">
    {loading ? (
      <p className="text-sm text-neutral-500">Carregando modalidade...</p>
    ) : !plano ? (
      <p className="text-sm text-neutral-400">Nenhuma modalidade selecionada.</p>
    ) : (
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <InfoCard label="Modalidade Escolhida" value={BILLING_TYPE_LABEL[plano.billingType] ?? plano.name} />
        <InfoCard label="Plano" value={plano.name} />
        <InfoCard
          label="Valor"
          value={plano.billingType === "COMMISSION" ? `${plano.value}%` : plano.billingType === "HYBRID" ? `R$ ${plano.value} + ${plano.secondaryValue}%` : `R$ ${plano.value}`}
        />
      </div>
    )}
  </SectionCard>
);
