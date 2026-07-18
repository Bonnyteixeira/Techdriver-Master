export type TenantType = "Franquia" | "Unidade Própria" | "White Label";
export type OperationModelType = "Assinatura" | "Diária" | "Percentual" | "Híbrido";
export type FranquiaStatus = "Ativa" | "Pendente" | "Suspensa" | "Bloqueada";

export interface Franquia {
  id: string;
  tenantId: string;
  logo: string;
  nome: string;
  tipo: TenantType;
  cidade: string;
  estado: string;
  modeloOperacao: OperationModelType;
  status: FranquiaStatus;
  cadastro: string;
  ativacao: string;
  receita: number;
  royalties: number;
  contrato: {
    setup: number;
    mensalidade: number;
    royaltiesPercentual: number;
    prazoContratual: string;
    inicio: string;
    renovacao: string;
    renovacaoAutomatica: boolean;
  };
  responsavel: {
    nome: string;
    cpf: string;
    rg: string;
    email: string;
    telefone: string;
  };
  endereco: {
    cep: string;
    rua: string;
    numero: string;
    complemento: string;
    bairro: string;
    cidade: string;
    estado: string;
  };
  integracoes: {
    googleMaps: boolean;
    googlePlaces: boolean;
    googleRoutes: boolean;
    gateway: string;
    gatewayKey: string;
    whatsapp: boolean;
    sms: boolean;
    email: boolean;
  };
  modulos: {
    corridas: boolean;
    motoristas: boolean;
    passageiros: boolean;
    veiculos: boolean;
    financeiro: boolean;
    pagamentos: boolean;
    carteiraDigital: boolean;
    analytics: boolean;
    relatorios: boolean;
    auditoria: boolean;
    comunicacao: boolean;
    marketing: boolean;
    fidelizacao: boolean;
  };
  whiteLabel: {
    appName: string;
    logoUrl: string;
    iconUrl: string;
    splashUrl: string;
    primaryColor: string;
    secondaryColor: string;
  };
  administrador: {
    nome: string;
    email: string;
    telefone: string;
    login: string;
  };
}

export const franquias: Franquia[] = [
  {
    id: "frq-001",
    tenantId: "tnr-001",
    logo: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=80&q=80",
    nome: "TechDriver Paulista",
    tipo: "Franquia",
    cidade: "São Paulo",
    estado: "SP",
    modeloOperacao: "Híbrido",
    status: "Ativa",
    cadastro: "2026-01-14",
    ativacao: "2026-02-01",
    receita: 192500.75,
    royalties: 25600.42,
    contrato: {
      setup: 15000,
      mensalidade: 8900,
      royaltiesPercentual: 12,
      prazoContratual: "24 meses",
      inicio: "01/02/2026",
      renovacao: "01/02/2028",
      renovacaoAutomatica: true,
    },
    responsavel: {
      nome: "Mariana Silva",
      cpf: "123.456.789-00",
      rg: "12.345.678-9",
      email: "mariana.silva@paulista.techdriver.com",
      telefone: "+55 11 9 8765-4321",
    },
    endereco: {
      cep: "01310-000",
      rua: "Av. Paulista",
      numero: "2300",
      complemento: "Sala 401",
      bairro: "Bela Vista",
      cidade: "São Paulo",
      estado: "SP",
    },
    integracoes: {
      googleMaps: true,
      googlePlaces: true,
      googleRoutes: true,
      gateway: "Stripe",
      gatewayKey: "sk_test_********",
      whatsapp: true,
      sms: true,
      email: true,
    },
    modulos: {
      corridas: true,
      motoristas: true,
      passageiros: true,
      veiculos: true,
      financeiro: true,
      pagamentos: true,
      carteiraDigital: true,
      analytics: true,
      relatorios: true,
      auditoria: true,
      comunicacao: true,
      marketing: true,
      fidelizacao: true,
    },
    whiteLabel: {
      appName: "Driver Paulista",
      logoUrl: "https://images.unsplash.com/photo-1515378791036-0648a3ef77b2?auto=format&fit=crop&w=120&q=80",
      iconUrl: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=120&q=80",
      splashUrl: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=320&q=80",
      primaryColor: "#0055FF",
      secondaryColor: "#F0B429",
    },
    administrador: {
      nome: "Mariana Silva",
      email: "mariana.silva@paulista.techdriver.com",
      telefone: "+55 11 9 8765-4321",
      login: "mariana.pa",
    },
  },
  {
    id: "frq-002",
    tenantId: "tnr-002",
    logo: "https://images.unsplash.com/photo-1502945015378-3d2aab45e8c7?auto=format&fit=crop&w=80&q=80",
    nome: "TechDriver Manaus",
    tipo: "Franquia",
    cidade: "Manaus",
    estado: "AM",
    modeloOperacao: "Assinatura",
    status: "Pendente",
    cadastro: "2026-03-10",
    ativacao: "—",
    receita: 0,
    royalties: 0,
    contrato: {
      setup: 12000,
      mensalidade: 7500,
      royaltiesPercentual: 10,
      prazoContratual: "12 meses",
      inicio: "10/03/2026",
      renovacao: "10/03/2027",
      renovacaoAutomatica: false,
    },
    responsavel: {
      nome: "Carlos Andrade",
      cpf: "987.654.321-00",
      rg: "98.765.432-1",
      email: "carlos.andrade@manaus.techdriver.com",
      telefone: "+55 92 9 1234-5678",
    },
    endereco: {
      cep: "69010-000",
      rua: "Av. Eduardo Ribeiro",
      numero: "1300",
      complemento: "Conjunto 22",
      bairro: "Centro",
      cidade: "Manaus",
      estado: "AM",
    },
    integracoes: {
      googleMaps: true,
      googlePlaces: false,
      googleRoutes: false,
      gateway: "Pagar.me",
      gatewayKey: "live_********",
      whatsapp: true,
      sms: false,
      email: true,
    },
    modulos: {
      corridas: true,
      motoristas: true,
      passageiros: true,
      veiculos: true,
      financeiro: true,
      pagamentos: true,
      carteiraDigital: false,
      analytics: true,
      relatorios: true,
      auditoria: false,
      comunicacao: true,
      marketing: false,
      fidelizacao: false,
    },
    whiteLabel: {
      appName: "Driver Amazonas",
      logoUrl: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=120&q=80",
      iconUrl: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=120&q=80",
      splashUrl: "https://images.unsplash.com/photo-1474176857217-2d3d81e44e04?auto=format&fit=crop&w=320&q=80",
      primaryColor: "#1F7A8C",
      secondaryColor: "#F28D35",
    },
    administrador: {
      nome: "Carlos Andrade",
      email: "carlos.andrade@manaus.techdriver.com",
      telefone: "+55 92 9 1234-5678",
      login: "carlos.am",
    },
  },
  {
    id: "frq-003",
    tenantId: "tnr-003",
    logo: "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=80&q=80",
    nome: "TechDriver Vitória",
    tipo: "Unidade Própria",
    cidade: "Vitória",
    estado: "ES",
    modeloOperacao: "Diária",
    status: "Suspensa",
    cadastro: "2025-11-22",
    ativacao: "2025-12-05",
    receita: 87500.3,
    royalties: 0,
    contrato: {
      setup: 0,
      mensalidade: 0,
      royaltiesPercentual: 0,
      prazoContratual: "N/A",
      inicio: "05/12/2025",
      renovacao: "05/12/2026",
      renovacaoAutomatica: false,
    },
    responsavel: {
      nome: "Ana Beatriz",
      cpf: "321.654.987-00",
      rg: "32.165.498-7",
      email: "ana.beatriz@vitoria.techdriver.com",
      telefone: "+55 27 9 8765-4321",
    },
    endereco: {
      cep: "29010-000",
      rua: "Av. Nossa Senhora da Penha",
      numero: "450",
      complemento: "6º andar",
      bairro: "Praia do Canto",
      cidade: "Vitória",
      estado: "ES",
    },
    integracoes: {
      googleMaps: true,
      googlePlaces: true,
      googleRoutes: true,
      gateway: "PagSeguro",
      gatewayKey: "sandbox_********",
      whatsapp: false,
      sms: true,
      email: true,
    },
    modulos: {
      corridas: true,
      motoristas: true,
      passageiros: true,
      veiculos: true,
      financeiro: true,
      pagamentos: false,
      carteiraDigital: false,
      analytics: true,
      relatorios: true,
      auditoria: true,
      comunicacao: false,
      marketing: false,
      fidelizacao: false,
    },
    whiteLabel: {
      appName: "Driver Espírito Santo",
      logoUrl: "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=120&q=80",
      iconUrl: "https://images.unsplash.com/photo-1518806118471-f28b20a1d79d?auto=format&fit=crop&w=120&q=80",
      splashUrl: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=320&q=80",
      primaryColor: "#7C3AED",
      secondaryColor: "#F97316",
    },
    administrador: {
      nome: "Ana Beatriz",
      email: "ana.beatriz@vitoria.techdriver.com",
      telefone: "+55 27 9 8765-4321",
      login: "ana.vt",
    },
  },
];

export const getFranquiaById = (id: string) => franquias.find((item) => item.id === id);
