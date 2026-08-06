import { RideOfferDto } from '../types/rideOffer.types';

// Dados de simulação — só pra testar o RideOfferScreen fim a fim sem depender
// do backend rodando uma corrida real. Usado exclusivamente atrás de
// `__DEV__` (ver RidesScreen) — nunca chega a um build de produção.
// Remover este arquivo e o botão "Simular nova solicitação" quando o app não
// precisar mais de dado simulado pra testar o card (ver [[feedback_foco_producao]]).
// 180s (3 min) só na simulação — dá tempo de revisar cada seção do card com
// calma. O padrão real do backend (tempoPadraoAceiteSeg, ver DispatchService)
// continua 15s por tenant; não é alterado por isso.
function buildOffer(overrides: Partial<RideOfferDto> & { corridaId: string }): RideOfferDto {
  const tempoAceiteSeg = 180;
  return {
    tenantId: 'mock-tenant',
    motoristaId: 'mock-motorista',
    veiculoId: null,
    expiresAt: new Date(Date.now() + tempoAceiteSeg * 1000).toISOString(),
    tempoAceiteSeg,
    ...overrides,
  } as RideOfferDto;
}

// Carrossel de categorias reproduzido nos 4 cenários — mesmas 4 categorias
// do tenant fictício, com a "solicitada" (offer.categoria) sempre entre elas.
const MOCK_CATEGORIAS_DISPONIVEIS = [
  { id: 'cat-go', name: 'GO', iconUrl: null },
  { id: 'cat-plus', name: 'PLUS', iconUrl: null },
  { id: 'cat-suv', name: 'SUV', iconUrl: null },
  { id: 'cat-black', name: 'BLACK', iconUrl: null },
];

export const MOCK_RIDE_OFFERS: RideOfferDto[] = [
  buildOffer({
    corridaId: 'mock-1',
    passageiro: { id: 'p1', name: 'Ana Souza', fotoUrl: null, rating: 4.9, totalRides: 87, badges: ['CLIENTE_FREQUENTE'] },
    categoria: { id: 'cat-go', name: 'GO', iconUrl: null },
    categoriasDisponiveis: MOCK_CATEGORIAS_DISPONIVEIS,
    servicos: [{ id: 'svc-pet', nome: 'Pet Friendly', icone: 'PawPrint', valorAdicional: 5 }],
    origemEndereco: 'Univap – Av. Shishima Hifumi, 2911 - Urbanova, São José dos Campos/SP',
    origemLat: -23.1962, origemLng: -45.8935,
    destinoEndereco: 'Shopping Vale Sul – Av. Andrômeda, 227 - Jardim Satélite, São José dos Campos/SP',
    destinoLat: -23.2237, destinoLng: -45.8923,
    motoristaLat: -23.1980, motoristaLng: -45.8960,
    // Cenário com paradas + observação preenchidas, pra exercitar as duas
    // seções condicionais no botão "Simular nova solicitação (dev)".
    paradas: [{ endereco: 'Padaria Pão Dourado, Av. Andrômeda, 450 - Jardim Satélite, São José dos Campos/SP' }],
    observacao: 'Favor tocar a campainha, o portão emperra.',
    formaPagamento: 'PIX',
    tipoCorrida: 'URBANA',
    metricas: { distanciaEmbarqueKm: 1.8, tempoEmbarqueMin: 4, distanciaCorridaKm: 4.2, tempoCorridaMin: 12, distanciaTotalKm: 6, tempoTotalMin: 16 },
    financeiro: { tarifaBase: 17.5, servicosPersonalizados: 5, taxasAdicionais: 0, total: 22.5 },
    ganhoMotorista: { valorMotorista: 18, comissaoPlataforma: 4.5 },
  }),
  buildOffer({
    corridaId: 'mock-2',
    passageiro: { id: 'p2', name: 'Marcos Lima', fotoUrl: null, rating: 4.6, totalRides: 3, badges: [] },
    categoria: { id: 'cat-plus', name: 'PLUS', iconUrl: null },
    categoriasDisponiveis: MOCK_CATEGORIAS_DISPONIVEIS,
    servicos: [],
    origemEndereco: 'Aeroporto de São José dos Campos - Av. Brigadeiro Faria Lima, s/n - Jardim Aeroporto, São José dos Campos/SP',
    origemLat: -23.2237, origemLng: -45.8618,
    destinoEndereco: 'Rua das Palmeiras, 220 - Vila Ema, São José dos Campos/SP',
    destinoLat: -23.1896, destinoLng: -45.8841,
    motoristaLat: -23.2210, motoristaLng: -45.8640,
    paradas: [],
    observacao: null,
    formaPagamento: 'CARTAO_CREDITO',
    tipoCorrida: 'INTERMUNICIPAL',
    metricas: { distanciaEmbarqueKm: 3.4, tempoEmbarqueMin: 7, distanciaCorridaKm: 9.1, tempoCorridaMin: 21, distanciaTotalKm: 12.5, tempoTotalMin: 28 },
    financeiro: { tarifaBase: 28, servicosPersonalizados: 0, taxasAdicionais: 4.2, total: 32.2 },
    ganhoMotorista: { valorMotorista: 25.76, comissaoPlataforma: 6.44 },
  }),
  buildOffer({
    corridaId: 'mock-3',
    passageiro: { id: 'p3', name: 'Beatriz Nogueira', fotoUrl: null, rating: 5, totalRides: 0, badges: ['PRIMEIRA_CORRIDA'] },
    categoria: { id: 'cat-suv', name: 'SUV', iconUrl: null },
    categoriasDisponiveis: MOCK_CATEGORIAS_DISPONIVEIS,
    servicos: [
      { id: 'svc-cadeirinha', nome: 'Cadeirinha Infantil', icone: 'Baby', valorAdicional: 8 },
      { id: 'svc-bagagem', nome: 'Bagagem Extra', icone: 'Luggage', valorAdicional: 6 },
    ],
    origemEndereco: 'Terminal Rodoviário de Catanduva - Av. Ipiranga, 1234 - Vila Municipal, Catanduva/SP',
    origemLat: -21.1376, origemLng: -48.9764,
    destinoEndereco: 'Hospital Emílio Carlos - Rua Belo Horizonte, 505 - Centro, Catanduva/SP',
    destinoLat: -21.14, destinoLng: -48.98,
    motoristaLat: -21.1390, motoristaLng: -48.9780,
    paradas: [],
    observacao: null,
    formaPagamento: 'DINHEIRO',
    tipoCorrida: 'URBANA',
    metricas: { distanciaEmbarqueKm: 0.9, tempoEmbarqueMin: 2, distanciaCorridaKm: 5.3, tempoCorridaMin: 14, distanciaTotalKm: 6.2, tempoTotalMin: 16 },
    financeiro: { tarifaBase: 19, servicosPersonalizados: 14, taxasAdicionais: 0, total: 33 },
    ganhoMotorista: { valorMotorista: 26.4, comissaoPlataforma: 6.6 },
  }),
  buildOffer({
    corridaId: 'mock-4',
    passageiro: { id: 'p4', name: 'Carlos Eduardo', fotoUrl: null, rating: 4.8, totalRides: 42, badges: ['CLIENTE_FREQUENTE'] },
    categoria: { id: 'cat-black', name: 'BLACK', iconUrl: null },
    categoriasDisponiveis: MOCK_CATEGORIAS_DISPONIVEIS,
    servicos: [{ id: 'svc-executivo', nome: 'Veículo Executivo', icone: 'Crown', valorAdicional: 15 }],
    origemEndereco: 'Centro Empresarial Catanduva - Av. Brasil, 1100 - Centro, Catanduva/SP',
    origemLat: -21.1350, origemLng: -48.9750,
    destinoEndereco: 'Aeroporto Estadual de Catanduva - Rod. Vicinal Zoraida Molina Peres, Catanduva/SP',
    destinoLat: -21.1250, destinoLng: -48.9600,
    motoristaLat: -21.1370, motoristaLng: -48.9770,
    paradas: [
      { endereco: 'Hotel Nacional Inn, Av. Brasil, 980 - Centro, Catanduva/SP' },
      { endereco: 'Farmácia São João, Rua 7 de Setembro, 320 - Centro, Catanduva/SP' },
    ],
    observacao: null,
    formaPagamento: 'CARTEIRA_DIGITAL',
    tipoCorrida: 'INTERESTADUAL',
    metricas: { distanciaEmbarqueKm: 2.1, tempoEmbarqueMin: 5, distanciaCorridaKm: 11.4, tempoCorridaMin: 19, distanciaTotalKm: 13.5, tempoTotalMin: 24 },
    financeiro: { tarifaBase: 41, servicosPersonalizados: 15, taxasAdicionais: 8.2, total: 64.2 },
    ganhoMotorista: { valorMotorista: 51.36, comissaoPlataforma: 12.84 },
  }),
];
