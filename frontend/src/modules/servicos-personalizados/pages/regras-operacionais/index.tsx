import React from "react";
import ServicoConfigShell from "../../components/ServicoConfigShell";
import { SectionCard, Toggle } from "../../components/shared";
import { RegrasConfig } from "../../../../services/servicos-personalizados-mock.service";

const REGRAS: { key: keyof RegrasConfig; label: string; desc: string }[] = [
  { key: "exigirConfirmacaoMotorista", label: "Exigir Confirmação do Motorista", desc: "O motorista deve confirmar o serviço ao aceitar a corrida." },
  { key: "exigirConfirmacaoPassageiro", label: "Exigir Confirmação do Passageiro", desc: "O passageiro confirma o serviço antes do embarque." },
  { key: "permitirCancelamentoSemMulta", label: "Permitir Cancelamento sem Multa", desc: "Cancelamentos dentro da tolerância não geram cobrança." },
  { key: "aplicarMulta", label: "Aplicar Multa", desc: "Cobra multa em cancelamentos fora da tolerância." },
  { key: "bloquearDespachoIncompativel", label: "Bloquear Despacho Incompatível", desc: "Impede despachar motoristas que não atendem a elegibilidade." },
  { key: "solicitarObservacao", label: "Solicitar Observação", desc: "Exige uma observação do passageiro ao contratar." },
  { key: "solicitarUpload", label: "Solicitar Upload", desc: "Requer envio de foto/comprovante do serviço." },
  { key: "permitirAgendamento", label: "Permitir Agendamento", desc: "Serviço pode ser agendado para corridas futuras." },
  { key: "exigirAprovacaoOperacional", label: "Exigir Aprovação Operacional", desc: "Serviço passa por aprovação antes de ser executado." },
];

const RegrasOperacionaisPage: React.FC = () => (
  <ServicoConfigShell
    title="Regras Operacionais"
    subtitle="Ajuste o comportamento operacional do serviço."
    acaoAuditoria="ALTERACAO_REGRAS"
    buildPatch={(s) => ({ regras: s.regras })}
  >
    {(s, set) => {
      const r = s.regras;
      return (
        <SectionCard title="Regras" description={`Serviço: ${s.nome}`}>
          <div className="grid gap-3 sm:grid-cols-2">
            {REGRAS.map((reg) => (
              <div key={reg.key} className="rounded-lg border border-neutral-800 bg-neutral-950 p-3">
                <Toggle checked={r[reg.key]} onChange={(v) => set({ regras: { ...r, [reg.key]: v } })} label={reg.label} description={reg.desc} />
              </div>
            ))}
          </div>
        </SectionCard>
      );
    }}
  </ServicoConfigShell>
);

export default RegrasOperacionaisPage;
