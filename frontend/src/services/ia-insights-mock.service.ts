// Módulo IA & Insights: configuração do motor de análise. As credenciais reais
// do provedor de IA são geridas em Franquias → Cadastro → Integrações (etapa
// "Integrações" do wizard, `modules/franquias/pages/Cadastro.tsx`) — aqui só
// refletimos o estado (somente leitura) e guardamos quais módulos entram na
// geração de insights, mesmo padrão local/localStorage dos demais módulos
// (Controladoria, Jurídico, Contabilidade, Recursos Humanos).

function delay() {
  return new Promise((resolve) => setTimeout(resolve, 100));
}

export type StatusIntegracaoIa = "CONECTADA" | "NAO_TESTADA" | "ERRO";

export interface ModulosMonitorados {
  corridas: boolean;
  motoristas: boolean;
  passageiros: boolean;
  veiculos: boolean;
  financeiro: boolean;
  pagamentos: boolean;
  controladoria: boolean;
  juridico: boolean;
  categorias: boolean;
  tarifasDinamicas: boolean;
}

export interface ConfiguracoesIa {
  provedor: string;
  modelo: string;
  status: StatusIntegracaoIa;
  ultimaSincronizacao: string | null;
  ultimaAnalise: string | null;
  modulosMonitorados: ModulosMonitorados;
}

const KEY_CONFIG_IA = "techdriver-ia-insights-configuracoes";

const DEFAULT_CONFIG_IA: ConfiguracoesIa = {
  provedor: "Anthropic",
  modelo: "claude-sonnet-5",
  status: "CONECTADA",
  ultimaSincronizacao: new Date().toISOString(),
  ultimaAnalise: new Date().toISOString(),
  modulosMonitorados: {
    corridas: true,
    motoristas: true,
    passageiros: true,
    veiculos: true,
    financeiro: true,
    pagamentos: true,
    controladoria: true,
    juridico: true,
    categorias: true,
    tarifasDinamicas: true,
  },
};

export const configuracoesIaService = {
  async get(): Promise<ConfiguracoesIa> {
    await delay();
    const raw = localStorage.getItem(KEY_CONFIG_IA);
    if (!raw) {
      localStorage.setItem(KEY_CONFIG_IA, JSON.stringify(DEFAULT_CONFIG_IA));
      return DEFAULT_CONFIG_IA;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<ConfiguracoesIa>;
      return { ...DEFAULT_CONFIG_IA, ...parsed, modulosMonitorados: { ...DEFAULT_CONFIG_IA.modulosMonitorados, ...parsed.modulosMonitorados } };
    } catch {
      return DEFAULT_CONFIG_IA;
    }
  },
  async update(payload: Partial<ConfiguracoesIa>): Promise<ConfiguracoesIa> {
    await delay();
    const atual = await configuracoesIaService.get();
    const novo: ConfiguracoesIa = { ...atual, ...payload, modulosMonitorados: { ...atual.modulosMonitorados, ...payload.modulosMonitorados } };
    localStorage.setItem(KEY_CONFIG_IA, JSON.stringify(novo));
    return novo;
  },
};
