import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../components/ui/select";
import { Progress } from "../../../components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";

const estados = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

const STEPS = [
  "Tipo de Unidade",
  "Dados Empresariais",
  "Responsável Legal",
  "Endereço",
  "Contrato Comercial",
  "Modelo de Operação",
  "Integrações",
  "Módulos Liberados",
  "White Label",
  "Administrador da Franquia",
  "Revisão e Ativação",
];

type FormState = {
  unitType: "Franquia" | "Unidade Própria" | "White Label" | "";
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  inscricaoEstadual: string;
  inscricaoMunicipal: string;
  responsavelNome: string;
  responsavelCPF: string;
  responsavelRG: string;
  responsavelEmail: string;
  responsavelTelefone: string;
  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  estado: string;
  valorSetup: string;
  valorMensalidade: string;
  percentualRoyalties: string;
  prazoContratual: string;
  dataInicio: string;
  dataRenovacao: string;
  renovacaoAutomatica: boolean;
  modeloOperacao: "Assinatura" | "Diária" | "Percentual" | "Híbrido" | "";
  valorMensal: string;
  diaVencimento: string;
  valorDiaria: string;
  percentualCorrida: string;
  assinaturaPercentual: boolean;
  diariaPercentual: boolean;
  assinaturaDiaria: boolean;
  integracaoGoogleMaps: boolean;
  integracaoGooglePlaces: boolean;
  integracaoGoogleRoutes: boolean;
  gateway: string;
  gatewayKey: string;
  integracaoWhatsApp: boolean;
  integracaoSMS: boolean;
  integracaoEmail: boolean;
  modulos: Record<string, boolean>;
  whiteLabelAppName: string;
  whiteLabelLogo: string;
  whiteLabelIcon: string;
  whiteLabelSplash: string;
  whiteLabelPrimaryColor: string;
  whiteLabelSecondaryColor: string;
  adminNome: string;
  adminEmail: string;
  adminTelefone: string;
  adminLogin: string;
};

const initialState: FormState = {
  unitType: "",
  razaoSocial: "",
  nomeFantasia: "",
  cnpj: "",
  inscricaoEstadual: "",
  inscricaoMunicipal: "",
  responsavelNome: "",
  responsavelCPF: "",
  responsavelRG: "",
  responsavelEmail: "",
  responsavelTelefone: "",
  cep: "",
  rua: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  estado: "",
  valorSetup: "",
  valorMensalidade: "",
  percentualRoyalties: "",
  prazoContratual: "",
  dataInicio: "",
  dataRenovacao: "",
  renovacaoAutomatica: true,
  modeloOperacao: "",
  valorMensal: "",
  diaVencimento: "",
  valorDiaria: "",
  percentualCorrida: "",
  assinaturaPercentual: false,
  diariaPercentual: false,
  assinaturaDiaria: false,
  integracaoGoogleMaps: false,
  integracaoGooglePlaces: false,
  integracaoGoogleRoutes: false,
  gateway: "",
  gatewayKey: "",
  integracaoWhatsApp: false,
  integracaoSMS: false,
  integracaoEmail: false,
  modulos: {
    corridas: true,
    motoristas: true,
    passageiros: true,
    veiculos: true,
    financeiro: false,
    pagamentos: false,
    carteiraDigital: false,
    analytics: false,
    relatorios: false,
    auditoria: false,
    comunicacao: false,
    marketing: false,
    fidelizacao: false,
  },
  whiteLabelAppName: "",
  whiteLabelLogo: "",
  whiteLabelIcon: "",
  whiteLabelSplash: "",
  whiteLabelPrimaryColor: "#0055FF",
  whiteLabelSecondaryColor: "#F59E0B",
  adminNome: "",
  adminEmail: "",
  adminTelefone: "",
  adminLogin: "",
};

const STORAGE_KEY = "techdriver-franquias-cadastro-draft";

const stepFields: Record<number, (state: FormState) => boolean> = {
  0: (state) => !!state.unitType,
  1: (state) => !!state.razaoSocial && !!state.nomeFantasia && state.cnpj.length >= 18,
  2: (state) => !!state.responsavelNome && state.responsavelCPF.length >= 14 && !!state.responsavelEmail,
  3: (state) => !!state.cep && !!state.rua && !!state.numero && !!state.bairro && !!state.cidade && !!state.estado,
  4: (state) => !!state.valorSetup && !!state.valorMensalidade && !!state.percentualRoyalties && !!state.prazoContratual && !!state.dataInicio && !!state.dataRenovacao,
  5: (state) => !!state.modeloOperacao && ((state.modeloOperacao === "Assinatura" && !!state.valorMensal && !!state.diaVencimento) || (state.modeloOperacao === "Diária" && !!state.valorDiaria) || (state.modeloOperacao === "Percentual" && !!state.percentualCorrida) || (state.modeloOperacao === "Híbrido" && (state.assinaturaPercentual || state.diariaPercentual || state.assinaturaDiaria))),
  6: (state) => !!state.gateway && !!state.gatewayKey,
  7: (state) => true,
  8: (state) => state.unitType !== "Franquia" ? true : true,
  9: (state) => !!state.adminNome && !!state.adminEmail && !!state.adminTelefone && !!state.adminLogin,
  10: () => true,
};

const CadastroFranquia: React.FC = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(initialState);
  const [activeStep, setActiveStep] = useState(0);
  const [saved, setSaved] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [draftFound, setDraftFound] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState("");

  useEffect(() => {
    const draft = localStorage.getItem(STORAGE_KEY);
    if (draft) {
      setDraftFound(true);
    }
  }, []);

  const handleChange = (field: keyof FormState, value: string | boolean) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const updateModule = (module: keyof FormState["modulos"], value: boolean) => {
    setForm((current) => ({
      ...current,
      modulos: {
        ...current.modulos,
        [module]: value,
      },
    }));
  };

  const canAdvance = useMemo(() => stepFields[activeStep]?.(form), [activeStep, form]);
  const progress = useMemo(() => ((activeStep + 1) / STEPS.length) * 100, [activeStep]);

  const saveDraft = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  const restoreDraft = () => {
    const draft = localStorage.getItem(STORAGE_KEY);
    if (draft) {
      setForm(JSON.parse(draft));
      setDraftFound(true);
    }
  };

  const clearDraft = () => {
    localStorage.removeItem(STORAGE_KEY);
    setDraftFound(false);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!stepFields[activeStep]?.(form)) {
      return;
    }
    if (activeStep < STEPS.length - 1) {
      setActiveStep((current) => current + 1);
      return;
    }
    clearDraft();
    setSubmitted(true);
  };

  const formatDocument = (value: string, mask: string) => {
    const digits = value.replace(/\D/g, "");
    let result = "";
    let index = 0;
    for (const char of mask) {
      if (index >= digits.length) break;
      if (char === "#") {
        result += digits[index];
        index += 1;
      } else {
        result += char;
      }
    }
    return result;
  };

  const handleCNPJ = (value: string) => {
    handleChange("cnpj", formatDocument(value, "##.###.###/####-##"));
  };

  const handleCPF = (value: string) => {
    handleChange("responsavelCPF", formatDocument(value, "###.###.###-##"));
  };

  const handleCEP = async (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 8);
    const formatted = digits.replace(/^(\d{5})(\d)/, "$1-$2");
    handleChange("cep", formatted);
    setCepError("");

    if (digits.length !== 8) return;

    setCepLoading(true);
    try {
      const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await response.json();
      if (data.erro) {
        setCepError("CEP não encontrado.");
      } else {
        setForm((current) => ({
          ...current,
          rua: data.logradouro || current.rua,
          bairro: data.bairro || current.bairro,
          cidade: data.localidade || current.cidade,
          estado: data.uf || current.estado,
        }));
      }
    } catch {
      setCepError("Não foi possível buscar o CEP. Preencha o endereço manualmente.");
    } finally {
      setCepLoading(false);
    }
  };

  const handleTelefone = (field: "responsavelTelefone" | "adminTelefone", value: string) => {
    const formatted = value
      .replace(/\D/g, "")
      .slice(0, 11)
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4,5})(\d{4})$/, "$1-$2");
    handleChange(field, formatted);
  };

  if (submitted) {
    return (
      <div className="flex flex-col gap-4 px-6 pb-6 pt-2 text-white">
        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft size={16} /> Voltar
          </Button>
        </div>
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-8 text-center">
          <CheckCircle size={48} className="mx-auto text-emerald-400" />
          <h1 className="mt-4 text-2xl font-bold">Franquia ativada com sucesso</h1>
          <p className="mt-3 text-sm text-neutral-300 max-w-2xl mx-auto">
            O tenant, a franquia e o usuário administrador foram criados. O convite de acesso foi enviado automaticamente.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {[
              { label: "Tenant ID", value: "tnr-00X" },
              { label: "Franquia ID", value: "frq-00X" },
              { label: "Administrador", value: form.adminEmail },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 text-left">
                <p className="text-xs uppercase tracking-[0.24em] text-neutral-400">{item.label}</p>
                <p className="mt-3 text-lg font-semibold text-white">{item.value}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Button variant="default" size="lg" onClick={() => navigate("/franquias")}>Ir para Lista de Franquias</Button>
            <Button variant="secondary" size="lg" onClick={() => navigate("/franquias/novo")}>Cadastrar outra franquia</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 pb-6 pt-2 text-white space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.24em] text-neutral-400">Novo cadastro</p>
          <h1 className="text-2xl font-bold tracking-tight">Wizard de Cadastro de Franquia</h1>
        </div>
        <Button variant="secondary" size="sm" onClick={() => navigate("/franquias")}>Cancelar</Button>
      </div>

      <div className="mt-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-neutral-400">Etapa {activeStep + 1} de {STEPS.length}</p>
            <h2 className="text-xl font-semibold text-white">{STEPS[activeStep]}</h2>
          </div>
          <p className="text-sm text-neutral-400">Use o botão Avançar para continuar ou salvar rascunho a qualquer momento.</p>
        </div>
        <Progress value={progress} className="h-3 rounded-full" />
      </div>

      {draftFound && (
        <div className="mt-4 rounded-xl border border-yellow-600/30 bg-yellow-600/10 p-4 text-sm text-yellow-100">
          Cadastro incompleto encontrado em rascunho. <button className="font-semibold text-white hover:underline" onClick={restoreDraft}>Recuperar rascunho</button> ou <button className="font-semibold text-white hover:underline" onClick={clearDraft}>limpar rascunho</button>.
        </div>
      )}

      <form className="mt-8 space-y-8" onSubmit={handleSubmit}>
        {activeStep === 0 && (
          <div className="grid gap-4 sm:grid-cols-3">
            <Select value={form.unitType} onValueChange={(value) => handleChange("unitType", value as FormState["unitType"])}>
              <SelectTrigger>
                <SelectValue placeholder="Tipo de Unidade" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Franquia">Franquia</SelectItem>
                <SelectItem value="Unidade Própria">Unidade Própria</SelectItem>
                <SelectItem value="White Label">White Label</SelectItem>
              </SelectContent>
            </Select>
            <div className="sm:col-span-2 rounded-2xl border border-neutral-800 bg-neutral-950 p-4">
              <p className="text-sm text-neutral-400">Escolha entre franquia, unidade própria ou White Label. Esse tipo determina o modelo de onboarding, permissões e identidade da operação.</p>
            </div>
          </div>
        )}

        {activeStep === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Razão Social" value={form.razaoSocial} onChange={(event) => handleChange("razaoSocial", event.target.value)} required />
            <Input label="Nome Fantasia" value={form.nomeFantasia} onChange={(event) => handleChange("nomeFantasia", event.target.value)} required />
            <Input label="CNPJ" value={form.cnpj} onChange={(event) => handleCNPJ(event.target.value)} placeholder="00.000.000/0000-00" required />
            <Input label="Inscrição Estadual" value={form.inscricaoEstadual} onChange={(event) => handleChange("inscricaoEstadual", event.target.value)} />
            <Input label="Inscrição Municipal" value={form.inscricaoMunicipal} onChange={(event) => handleChange("inscricaoMunicipal", event.target.value)} />
          </div>
        )}

        {activeStep === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Nome Completo" value={form.responsavelNome} onChange={(event) => handleChange("responsavelNome", event.target.value)} required />
            <Input label="CPF" value={form.responsavelCPF} onChange={(event) => handleCPF(event.target.value)} placeholder="000.000.000-00" required />
            <Input label="RG" value={form.responsavelRG} onChange={(event) => handleChange("responsavelRG", event.target.value)} required />
            <Input label="E-mail" type="email" value={form.responsavelEmail} onChange={(event) => handleChange("responsavelEmail", event.target.value)} required />
            <Input label="Telefone" value={form.responsavelTelefone} onChange={(event) => handleTelefone("responsavelTelefone", event.target.value)} placeholder="(17) 98806-3384" required />
          </div>
        )}

        {activeStep === 3 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Input label="CEP" value={form.cep} onChange={(event) => void handleCEP(event.target.value)} placeholder="00000-000" error={cepError} required />
              {cepLoading && <p className="mt-1.5 text-xs text-blue-400">Buscando endereço...</p>}
            </div>
            <Input label="Rua" value={form.rua} onChange={(event) => handleChange("rua", event.target.value)} required />
            <Input label="Número" value={form.numero} onChange={(event) => handleChange("numero", event.target.value)} required />
            <Input label="Complemento" value={form.complemento} onChange={(event) => handleChange("complemento", event.target.value)} />
            <Input label="Bairro" value={form.bairro} onChange={(event) => handleChange("bairro", event.target.value)} required />
            <Input label="Cidade" value={form.cidade} onChange={(event) => handleChange("cidade", event.target.value)} required />
            <Select value={form.estado} onValueChange={(value) => handleChange("estado", value as string)}>
              <SelectTrigger>
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                {estados.map((uf) => (
                  <SelectItem key={uf} value={uf}>{uf}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {activeStep === 4 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Valor de Setup" type="number" value={form.valorSetup} onChange={(event) => handleChange("valorSetup", event.target.value)} required />
            <Input label="Valor da Mensalidade" type="number" value={form.valorMensalidade} onChange={(event) => handleChange("valorMensalidade", event.target.value)} required />
            <Input label="Percentual de Royalties" type="number" value={form.percentualRoyalties} onChange={(event) => handleChange("percentualRoyalties", event.target.value)} required />
            <Input label="Prazo Contratual" value={form.prazoContratual} onChange={(event) => handleChange("prazoContratual", event.target.value)} required />
            <Input label="Data de Início" type="date" value={form.dataInicio} onChange={(event) => handleChange("dataInicio", event.target.value)} required />
            <Input label="Data de Renovação" type="date" value={form.dataRenovacao} onChange={(event) => handleChange("dataRenovacao", event.target.value)} required />
            <div className="sm:col-span-2 flex items-center gap-3 rounded-2xl border border-neutral-800 bg-neutral-950 p-4">
              <input
                id="autoRenew"
                type="checkbox"
                checked={form.renovacaoAutomatica}
                onChange={(event) => handleChange("renovacaoAutomatica", event.target.checked)}
                className="h-4 w-4 rounded border-neutral-700 bg-neutral-800 text-blue-500"
              />
              <label htmlFor="autoRenew" className="text-sm text-neutral-300">Renovação automática</label>
            </div>
          </div>
        )}

        {activeStep === 5 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Select value={form.modeloOperacao} onValueChange={(value) => handleChange("modeloOperacao", value as FormState["modeloOperacao"])}>
              <SelectTrigger>
                <SelectValue placeholder="Modelo de Operação" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Assinatura">Assinatura</SelectItem>
                <SelectItem value="Diária">Diária</SelectItem>
                <SelectItem value="Percentual">Percentual</SelectItem>
                <SelectItem value="Híbrido">Híbrido</SelectItem>
              </SelectContent>
            </Select>
            {form.modeloOperacao === "Assinatura" && (
              <>
                <Input label="Valor mensal" type="number" value={form.valorMensal} onChange={(event) => handleChange("valorMensal", event.target.value)} required />
                <Input label="Dia de vencimento" type="number" min="1" max="31" value={form.diaVencimento} onChange={(event) => handleChange("diaVencimento", event.target.value)} required />
              </>
            )}
            {form.modeloOperacao === "Diária" && (
              <Input label="Valor diário" type="number" value={form.valorDiaria} onChange={(event) => handleChange("valorDiaria", event.target.value)} required />
            )}
            {form.modeloOperacao === "Percentual" && (
              <Input label="Percentual por corrida" type="number" value={form.percentualCorrida} onChange={(event) => handleChange("percentualCorrida", event.target.value)} required />
            )}
            {form.modeloOperacao === "Híbrido" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm">
                  <input type="checkbox" checked={form.assinaturaPercentual} onChange={(event) => handleChange("assinaturaPercentual", event.target.checked)} className="h-4 w-4 rounded border-neutral-700 bg-neutral-800" />
                  Assinatura + Percentual
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm">
                  <input type="checkbox" checked={form.diariaPercentual} onChange={(event) => handleChange("diariaPercentual", event.target.checked)} className="h-4 w-4 rounded border-neutral-700 bg-neutral-800" />
                  Diária + Percentual
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm">
                  <input type="checkbox" checked={form.assinaturaDiaria} onChange={(event) => handleChange("assinaturaDiaria", event.target.checked)} className="h-4 w-4 rounded border-neutral-700 bg-neutral-800" />
                  Assinatura + Diária
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm">
                  <input type="checkbox" checked={form.assinaturaPercentual && form.diariaPercentual} readOnly className="h-4 w-4 rounded border-neutral-700 bg-neutral-800" />
                  Assinatura + Diária + Percentual
                </label>
              </div>
            )}
          </div>
        )}

        {activeStep === 6 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-neutral-400">Mapas</label>
            <div className="grid gap-3">
              {[
                { label: "Google Maps API", field: "integracaoGoogleMaps" },
                { label: "Google Places API", field: "integracaoGooglePlaces" },
                { label: "Google Routes API", field: "integracaoGoogleRoutes" },
              ].map((item) => (
                <label key={item.field} className="flex items-center gap-3 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form[item.field as keyof typeof form] as boolean}
                    onChange={(event) => handleChange(item.field as keyof FormState, event.target.checked)}
                    className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
                  />
                  {item.label}
                </label>
              ))}
            </div>
            <div className="grid gap-3">
              <Input label="Gateway escolhido" value={form.gateway} onChange={(event) => handleChange("gateway", event.target.value)} required />
              <Input label="Chave API" value={form.gatewayKey} onChange={(event) => handleChange("gatewayKey", event.target.value)} required />
            </div>
            <div className="grid gap-3 sm:col-span-2">
              <label className="block text-sm text-neutral-400">Comunicação</label>
              {[
                { label: "WhatsApp", field: "integracaoWhatsApp" },
                { label: "SMS", field: "integracaoSMS" },
                { label: "E-mail", field: "integracaoEmail" },
              ].map((item) => (
                <label key={item.field} className="flex items-center gap-3 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form[item.field as keyof typeof form] as boolean}
                    onChange={(event) => handleChange(item.field as keyof FormState, event.target.checked)}
                    className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
                  />
                  {item.label}
                </label>
              ))}
            </div>
          </div>
        )}

        {activeStep === 7 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { label: "Corridas", field: "corridas" },
              { label: "Motoristas", field: "motoristas" },
              { label: "Passageiros", field: "passageiros" },
              { label: "Veículos", field: "veiculos" },
              { label: "Financeiro", field: "financeiro" },
              { label: "Pagamentos", field: "pagamentos" },
              { label: "Carteira Digital", field: "carteiraDigital" },
              { label: "Analytics", field: "analytics" },
              { label: "Relatórios", field: "relatorios" },
              { label: "Auditoria", field: "auditoria" },
              { label: "Comunicação", field: "comunicacao" },
              { label: "Marketing", field: "marketing" },
              { label: "Fidelização", field: "fidelizacao" },
            ].map((item) => (
              <label key={item.field} className="flex items-center gap-3 rounded-xl border border-neutral-700 bg-neutral-950 px-4 py-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.modulos[item.field]}
                  onChange={(event) => updateModule(item.field as keyof FormState["modulos"], event.target.checked)}
                  className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
                />
                {item.label}
              </label>
            ))}
          </div>
        )}

        {activeStep === 8 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Nome do Aplicativo" value={form.whiteLabelAppName} onChange={(event) => handleChange("whiteLabelAppName", event.target.value)} />
            <Input label="Logo (URL)" value={form.whiteLabelLogo} onChange={(event) => handleChange("whiteLabelLogo", event.target.value)} />
            <Input label="Ícone (URL)" value={form.whiteLabelIcon} onChange={(event) => handleChange("whiteLabelIcon", event.target.value)} />
            <Input label="Splash Screen (URL)" value={form.whiteLabelSplash} onChange={(event) => handleChange("whiteLabelSplash", event.target.value)} />
            <Input label="Cor Primária" type="color" value={form.whiteLabelPrimaryColor} onChange={(event) => handleChange("whiteLabelPrimaryColor", event.target.value)} />
            <Input label="Cor Secundária" type="color" value={form.whiteLabelSecondaryColor} onChange={(event) => handleChange("whiteLabelSecondaryColor", event.target.value)} />
          </div>
        )}

        {activeStep === 9 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Nome" value={form.adminNome} onChange={(event) => handleChange("adminNome", event.target.value)} required />
            <Input label="E-mail" type="email" value={form.adminEmail} onChange={(event) => handleChange("adminEmail", event.target.value)} required />
            <Input label="Telefone" value={form.adminTelefone} onChange={(event) => handleTelefone("adminTelefone", event.target.value)} placeholder="(17) 98806-3384" required />
            <Input label="Login" value={form.adminLogin} onChange={(event) => handleChange("adminLogin", event.target.value)} required />
          </div>
        )}

        {activeStep === 10 && (
          <div className="grid gap-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="border-neutral-800 bg-neutral-950">
                <CardHeader>
                  <CardTitle>Dados Empresariais</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-neutral-400">{form.razaoSocial} · {form.nomeFantasia}</p>
                  <p className="mt-2 text-sm text-neutral-400">CNPJ: {form.cnpj}</p>
                </CardContent>
              </Card>
              <Card className="border-neutral-800 bg-neutral-950">
                <CardHeader>
                  <CardTitle>Contrato Comercial</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-neutral-400">Setup: R$ {form.valorSetup}</p>
                  <p className="text-sm text-neutral-400">Mensalidade: R$ {form.valorMensalidade}</p>
                  <p className="text-sm text-neutral-400">Royalties: {form.percentualRoyalties}%</p>
                </CardContent>
              </Card>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="border-neutral-800 bg-neutral-950">
                <CardHeader>
                  <CardTitle>Modelo Operacional</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-neutral-400">{form.modeloOperacao}</p>
                </CardContent>
              </Card>
              <Card className="border-neutral-800 bg-neutral-950">
                <CardHeader>
                  <CardTitle>Administrador</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-neutral-400">{form.adminNome}</p>
                  <p className="text-sm text-neutral-400">{form.adminEmail}</p>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="secondary" size="sm" onClick={saveDraft}>Salvar rascunho</Button>
            <Button type="button" variant="ghost" size="sm" onClick={restoreDraft} disabled={!draftFound}>Recuperar rascunho</Button>
            {saved && <span className="text-sm text-emerald-400 flex items-center gap-2"><CheckCircle size={16} /> Rascunho salvo</span>}
          </div>
          <div className="flex gap-3">
            {activeStep > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setActiveStep((step) => step - 1)}>Voltar</Button>
            )}
            <Button type="submit" size="sm" disabled={!canAdvance}>
              {activeStep === STEPS.length - 1 ? "Ativar Franquia" : "Avançar"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default CadastroFranquia;
