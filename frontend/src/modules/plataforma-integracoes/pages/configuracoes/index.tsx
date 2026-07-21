import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { settingsService } from "../../../../services/settings.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard } from "../../components/shared";

interface FormState {
  PLATFORM_NAME: string;
  PLATFORM_VERSION: string;
  PLATFORM_FRONTEND_URL: string;
  PLATFORM_BACKEND_URL: string;
  PLATFORM_ENVIRONMENT: "PRODUCAO" | "HOMOLOGACAO";
}

const PADRAO: FormState = {
  PLATFORM_NAME: "TechDriver Master",
  PLATFORM_VERSION: "1.0.0",
  PLATFORM_FRONTEND_URL: typeof window !== "undefined" ? window.location.origin : "",
  PLATFORM_BACKEND_URL: import.meta.env.VITE_API_BASE_URL || "http://localhost:3001/api/v1",
  PLATFORM_ENVIRONMENT: "HOMOLOGACAO",
};

const ConfiguracoesPlataforma: React.FC = () => {
  const [form, setForm] = useState<FormState | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    settingsService.getAll().then((s) => setForm({
      PLATFORM_NAME: s.PLATFORM_NAME || PADRAO.PLATFORM_NAME,
      PLATFORM_VERSION: s.PLATFORM_VERSION || PADRAO.PLATFORM_VERSION,
      PLATFORM_FRONTEND_URL: s.PLATFORM_FRONTEND_URL || PADRAO.PLATFORM_FRONTEND_URL,
      PLATFORM_BACKEND_URL: s.PLATFORM_BACKEND_URL || PADRAO.PLATFORM_BACKEND_URL,
      PLATFORM_ENVIRONMENT: (s.PLATFORM_ENVIRONMENT as FormState["PLATFORM_ENVIRONMENT"]) || PADRAO.PLATFORM_ENVIRONMENT,
    })).catch(() => setForm(PADRAO));
  }, []);

  const salvar = async () => {
    if (!form) return;
    setSalvando(true);
    await settingsService.update({ ...form });
    setSalvando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  if (!form) {
    return (
      <div className="space-y-4 p-6 text-white">
        <PlataformaPageHeader title="Configurações da Plataforma" />
        <PlataformaTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="Configurações da Plataforma" subtitle="Parâmetros globais de identificação e ambiente." />
      <PlataformaTopNav />

      <SectionCard title="Plataforma">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Input label="Nome da Plataforma" value={form.PLATFORM_NAME} onChange={(e) => setForm({ ...form, PLATFORM_NAME: e.target.value })} />
          <Input label="Versão" value={form.PLATFORM_VERSION} onChange={(e) => setForm({ ...form, PLATFORM_VERSION: e.target.value })} />
          <Input label="URL Frontend" value={form.PLATFORM_FRONTEND_URL} onChange={(e) => setForm({ ...form, PLATFORM_FRONTEND_URL: e.target.value })} />
          <Input label="URL Backend" value={form.PLATFORM_BACKEND_URL} onChange={(e) => setForm({ ...form, PLATFORM_BACKEND_URL: e.target.value })} />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Ambiente</label>
            <Select value={form.PLATFORM_ENVIRONMENT} onValueChange={(v) => setForm({ ...form, PLATFORM_ENVIRONMENT: v as FormState["PLATFORM_ENVIRONMENT"] })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="PRODUCAO">Produção</SelectItem>
                <SelectItem value="HOMOLOGACAO">Homologação</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </SectionCard>

      <div className="flex items-center gap-3">
        <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Configurações"}</button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Configurações salvas.</span>}
      </div>
    </div>
  );
};

export default ConfiguracoesPlataforma;
