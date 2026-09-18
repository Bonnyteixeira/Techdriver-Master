import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Switch } from "../../../../components/ui/switch";
import { RegraSeguranca, regrasSegurancaService } from "../../../../services/seguranca-risco-mock.service";
import { SectionCard, SegurancaPageHeader, SegurancaTopNav } from "../../components/shared";

const CheckRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span>{label}</span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

const RegrasSegurancaPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [regra, setRegra] = useState<RegraSeguranca | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    if (!rede.tenantId) { setRegra(null); setLoading(false); return; }
    setLoading(true);
    regrasSegurancaService.get(rede.tenantId).then(setRegra).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const update = <K extends keyof RegraSeguranca>(key: K, value: RegraSeguranca[K]) => {
    if (!regra) return;
    setRegra({ ...regra, [key]: value });
  };

  const salvar = async () => {
    if (!regra) return;
    const atualizado = await regrasSegurancaService.update(regra, user?.name ?? "Sistema");
    setRegra(atualizado);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader title="Regras de Segurança" subtitle="Configurações de segurança operacional por franquia." />
      <SegurancaTopNav />
      <RedeVisaoBar />

      {!rede.tenantId ? (
        <SectionCard title="Selecione uma Franquia">
          <p className="text-sm text-neutral-400">As regras de segurança são configuradas por franquia. Selecione "Franquia" na barra acima para editar as regras dela.</p>
        </SectionCard>
      ) : loading || !regra ? (
        <p className="p-6 text-sm text-neutral-400">Carregando configurações...</p>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <SectionCard title="Verificação" accent="#0055FF">
              <div className="space-y-2">
                <CheckRow label="Exigir Selfie do Motorista" checked={regra.exigirSelfieMotorista} onChange={(v) => update("exigirSelfieMotorista", v)} />
                <CheckRow label="Exigir Selfie do Passageiro" checked={regra.exigirSelfiePassageiro} onChange={(v) => update("exigirSelfiePassageiro", v)} />
                <CheckRow label="Código de Segurança" checked={regra.codigoSeguranca} onChange={(v) => update("codigoSeguranca", v)} />
              </div>
            </SectionCard>

            <SectionCard title="Embarque" accent="#38BDF8">
              <div className="space-y-2">
                <CheckRow label="PIN de Embarque" checked={regra.pinEmbarque} onChange={(v) => update("pinEmbarque", v)} />
                <CheckRow label="PIN de Desembarque" checked={regra.pinDesembarque} onChange={(v) => update("pinDesembarque", v)} />
                <CheckRow label="Limite de Corridas Noturnas" checked={regra.limiteCorridasNoturnas} onChange={(v) => update("limiteCorridasNoturnas", v)} />
              </div>
            </SectionCard>

            <SectionCard title="Monitoramento e Bloqueio" className="xl:col-span-2" accent="#F97316">
              <div className="grid gap-2 sm:grid-cols-3">
                <CheckRow label="Monitoramento Automático" checked={regra.monitoramentoAutomatico} onChange={(v) => update("monitoramentoAutomatico", v)} />
                <CheckRow label="Alerta de Área de Risco" checked={regra.alertaAreaRisco} onChange={(v) => update("alertaAreaRisco", v)} />
                <CheckRow label="Bloqueio Automático por Fraude" checked={regra.bloqueioAutomaticoFraude} onChange={(v) => update("bloqueioAutomaticoFraude", v)} />
              </div>
            </SectionCard>

            <SectionCard title="Central SOS (App Motorista)" className="xl:col-span-2" description="Números do card 'Falar com a Central' e limite de contatos de emergência que o motorista pode cadastrar." accent="#FB7185">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Telefone da Central</label>
                  <input value={regra.sosTelefoneCentral ?? ""} onChange={(e) => update("sosTelefoneCentral", e.target.value || null)} placeholder="(00) 0000-0000" className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">WhatsApp da Central</label>
                  <input value={regra.sosWhatsappCentral ?? ""} onChange={(e) => update("sosWhatsappCentral", e.target.value || null)} placeholder="5500000000000" className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Máx. contatos de emergência</label>
                  <input type="number" min={1} max={10} value={regra.sosMaxContatosEmergencia} onChange={(e) => update("sosMaxContatosEmergencia", Number(e.target.value))} className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>
            </SectionCard>
          </div>

          <div className="flex items-center gap-3">
            <button onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition">Salvar Regras</button>
            {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={15} /> Salvo com sucesso!</span>}
          </div>
        </>
      )}
    </div>
  );
};

export default RegrasSegurancaPage;
