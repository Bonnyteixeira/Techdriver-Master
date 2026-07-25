import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { Payment, buscarPagamento } from "../../../services/payments.service";
import { buscarPassageiro, Passageiro } from "../../../services/passageiros.service";
import { fmtBRL, fmtDate, fmtDateTime } from "../../../lib/utils";
import { PagamentoStatusBadge, METODO_LABEL } from "./shared";
import GlobalHelp from "../../../components/help/GlobalHelp";

const Campo: React.FC<{ label: string; value: React.ReactNode; helpKey?: string }> = ({ label, value, helpKey }) => (
  <div>
    <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.15em] text-neutral-500">
      {label}
      {helpKey && <GlobalHelp helpKey={helpKey} />}
    </p>
    <p className="mt-0.5 text-sm text-white">{value}</p>
  </div>
);

const VisualizarTransacaoModal: React.FC<{ paymentId: string | null; onClose: () => void }> = ({ paymentId, onClose }) => {
  const [payment, setPayment] = useState<Payment | null>(null);
  const [passageiro, setPassageiro] = useState<Passageiro | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!paymentId) { setPayment(null); setPassageiro(null); return; }
    setLoading(true);
    buscarPagamento(paymentId)
      .then((p) => { setPayment(p); return buscarPassageiro(p.passengerId).catch(() => null); })
      .then(setPassageiro)
      .finally(() => setLoading(false));
  }, [paymentId]);

  return (
    <Dialog open={!!paymentId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Detalhes da Transação</DialogTitle>
        </DialogHeader>

        {loading || !payment ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : (
          <div className="space-y-4">
            <section className="space-y-2.5 rounded-lg border border-neutral-800 bg-neutral-950 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados Gerais</p>
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Código" value={`#${payment.id.slice(0, 8).toUpperCase()}`} />
                <Campo label="Status" value={<PagamentoStatusBadge status={payment.status} />} />
                <Campo label="Data" value={fmtDate(payment.createdAt)} />
                <Campo label="Hora" value={new Date(payment.createdAt).toLocaleTimeString("pt-BR")} />
                <Campo label="Gateway" value={payment.asaasPaymentId ? "Asaas" : "—"} helpKey="pagamentos.gateway" />
                <Campo label="Método" value={METODO_LABEL[payment.method] ?? payment.method} />
              </div>
            </section>

            <section className="space-y-2.5 rounded-lg border border-neutral-800 bg-neutral-950 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados do Pagador</p>
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Nome" value={passageiro?.name ?? "—"} />
                <Campo label="Telefone" value={passageiro?.phone ?? "—"} />
                <Campo label="E-mail" value={passageiro?.email ?? "—"} />
              </div>
            </section>

            <section className="space-y-2.5 rounded-lg border border-neutral-800 bg-neutral-950 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Dados Financeiros</p>
              <div className="grid grid-cols-3 gap-3">
                <Campo label="Valor Original" value={fmtBRL(Number(payment.amount))} />
                <Campo label="Taxas" value={fmtBRL(Number(payment.platformFee))} />
                <Campo label="Valor Líquido" value={fmtBRL(Number(payment.amount) - Number(payment.platformFee))} />
              </div>
            </section>

            <p className="text-[11px] text-neutral-600">Atualizado em {fmtDateTime(payment.updatedAt)}</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default VisualizarTransacaoModal;
