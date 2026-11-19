import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, ActivityIndicator, Modal, Alert, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { ChevronDown, Camera, Image as ImageIcon, X } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { ScreenBackground, LOGO_SAFE_TOP } from '@shared/components';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';
import { Routes } from '@navigation/routes';
import { useAppStore } from '@store/app.store';
import { usePassengerStore } from '../store/passenger.store';
import { passengerService } from '../services/passenger.service';
import { rideRequestService } from '../services/ride-request.service';
import { resolveDefaultPaymentMethod } from '../services/defaultPaymentMethod';
import { favoritesService } from '../favorites/favorites.service';
import { pontoSeguro } from './pontoSeguro';
import {
  RideServiceCategoryDto, CustomServiceOptionDto, PlaceSuggestionDto,
  FavoritePlaceDto, RecentDestinationDto, RideEstimateDto, RidePaymentMethod, CouponValidationDto, RideDriverEtaDto,
} from '../types/rideRequest.types';
import { MAX_PARADAS, pontosDaPolyline, rotaDaEstimativa } from './rideRoute';
import { ErroEstimativa, classificarErroEstimativa, bloqueiaSolicitacao } from './estimateError';
import { resumoAtributos } from './categoryAttributes';
import { estimativasPorCategoria, indisponiveisPorCategoria, etaPorCategoria, rotuloEta, MENSAGEM_FALHA_CATEGORIAS } from './categoryEstimates';

// Defaults sensíveis — ainda não configuráveis via Painel Master (auditoria
// confirmou que nenhum dos dois existe hoje em nenhuma tabela/regra).
// Prontos pra virar campo de configuração depois, sem precisar redesenhar a tela.
// O teto de paradas (MAX_PARADAS, rideRoute.ts) é validado no backend (P0-14).
const NOTES_MAX_LENGTH = 200;
const ESTIMATE_DEBOUNCE_MS = 450;
const AUTOCOMPLETE_DEBOUNCE_MS = 350;

type LocalPoint = { address: string; lat: number; lng: number };
type EditingField = 'origin' | 'destination' | 'new-stop' | number;

function genSessionToken(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Mesmo padrão de complaints/lost-found (ComplaintDetailScreen.tsx,
// LostFoundScreen.tsx) — foto vira data: URL, o backend valida conteúdo real
// (magic-bytes + ClamAV) e resolve pra URL definitiva (ver
// CorridasService.create, achado M).
async function toDataUri(uri: string): Promise<string> {
  const base64 = await new File(uri).base64();
  return `data:image/jpeg;base64,${base64}`;
}

// Acima de 60min mostra no formato H:MM (ex.: 90 → "1:30 min"), igual
// duração de app de mapa — abaixo disso continua só "X min".
const fmtDuration = (min: number) => {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}:${String(m).padStart(2, '0')} min`;
};

// ─── Icon helpers ─────────────────────────────────────────────────────────────
function BackIcon() {
  const { colors } = useTheme();
  return <Text style={{ fontSize: 26, color: colors.text, lineHeight: 28 }}>{'‹'}</Text>;
}
function PlusIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 16, height: 16, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: 14, height: 2, backgroundColor: color, borderRadius: 1 }} />
      <View style={{ position: 'absolute', width: 2, height: 14, backgroundColor: color, borderRadius: 1 }} />
    </View>
  );
}
function TrashIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 14, height: 14, alignItems: 'center' }}>
      <View style={{ width: 10, height: 2, backgroundColor: color, borderRadius: 1, marginBottom: 1 }} />
      <View style={{ width: 12, height: 11, borderRadius: 2, borderWidth: 1.4, borderColor: color }} />
    </View>
  );
}
function DotIcon({ color }: { color: string }) {
  return <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color, flexShrink: 0 }} />;
}

// ─── Screen ──────────────────────────────────────────────────────────────────
// "Solicitar novamente" (Histórico do Passageiro → Detalhes da Corrida)
// preenche estes params pra pular a busca e ir direto pra confirmação —
// mesmos pontos, mesma categoria, sem reaproveitar nada da tela de origem.
export interface RideRequestPrefillParams {
  prefillOrigin?: { address: string; lat: number; lng: number };
  prefillDestination?: { address: string; lat: number; lng: number };
  prefillStops?: { address: string; lat: number; lng: number }[];
  prefillCategoriaId?: string;
}

export default function RideRequestScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const prefill: RideRequestPrefillParams = route.params ?? {};
  const isPrefill = !!prefill.prefillDestination;
  const { colors, theme } = useTheme();
  const s = createStyles(colors);
  const tenantId = useAppStore((st) => st.tenantId);
  const { setDestination, setSelectedCategory, setSelectedPaymentMethod } = usePassengerStore();

  const [phase, setPhase] = useState<'search' | 'confirm'>(isPrefill ? 'confirm' : 'search');
  const [editingField, setEditingField] = useState<EditingField>('destination');

  const [origin, setOrigin] = useState<LocalPoint | null>(prefill.prefillOrigin ?? null);
  const [originLoading, setOriginLoading] = useState(!isPrefill);
  const [destination, setDestinationLocal] = useState<LocalPoint | null>(prefill.prefillDestination ?? null);
  const [stops, setStops] = useState<LocalPoint[]>(prefill.prefillStops ?? []);

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestionDto[]>([]);
  const [searching, setSearching] = useState(false);
  const [buscaIndisponivel, setBuscaIndisponivel] = useState(false);
  const sessionTokenRef = useRef(genSessionToken());

  const [recent, setRecent] = useState<RecentDestinationDto[]>([]);
  const [favorites, setFavorites] = useState<FavoritePlaceDto[]>([]);

  const [categories, setCategories] = useState<RideServiceCategoryDto[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(prefill.prefillCategoriaId ?? null);
  const [services, setServices] = useState<CustomServiceOptionDto[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);

  const [estimate, setEstimate] = useState<RideEstimateDto | null>(null);
  const [categoryEstimates, setCategoryEstimates] = useState<Record<string, RideEstimateDto>>({});
  // F2-08 — motivo de cada categoria indisponível no trajeto + falha ao carregar a lista.
  const [categoryUnavailable, setCategoryUnavailable] = useState<Record<string, string>>({});
  // F2-07 — chegada do motorista mais próximo por categoria (lote).
  const [categoryEtas, setCategoryEtas] = useState<Record<string, RideDriverEtaDto | null>>({});
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [categoriesReload, setCategoriesReload] = useState(0);
  const [estimating, setEstimating] = useState(false);
  // P0-13 / F2-08 — falha da estimativa visível (fora da área, cerca, rede).
  const [estimateError, setEstimateError] = useState<ErroEstimativa | null>(null);

  const [paymentMethods, setPaymentMethods] = useState<{
    aceitaDinheiro: boolean; metodoPagamentoPadrao: RidePaymentMethod | null;
    cards: { id: string; brand: string | null; last4: string | null; isPrincipal: boolean }[];
  } | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<RidePaymentMethod | null>(null);
  const [paymentPickerOpen, setPaymentPickerOpen] = useState(false);

  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  const [couponCode, setCouponCode] = useState('');
  const [couponResult, setCouponResult] = useState<CouponValidationDto | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);

  const [notes, setNotes] = useState('');
  // Missão Enterprise Gold Final (achado M) — solicitarUpload real (antes:
  // toggle sem nenhum efeito no app, corrida ficava impossível de solicitar
  // quando o serviço exigia anexo — ver custom-service-operational-rules.ts).
  const [anexos, setAnexos] = useState<string[]>([]);
  const [anexando, setAnexando] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // ── Origem: GPS real + endereço reverso (nunca um texto genérico) ──
  // "Solicitar novamente" já vem com origem/destino preenchidos (mesmos da
  // corrida anterior, ver RideRequestPrefillParams) — pula o GPS pra não
  // sobrescrever o que o passageiro pediu pra repetir.
  useEffect(() => {
    if (isPrefill) return;
    let cancelled = false;
    (async () => {
      try {
        const current = await Location.getForegroundPermissionsAsync();
        let granted = current.status === Location.PermissionStatus.GRANTED;
        if (!granted) {
          const requested = await Location.requestForegroundPermissionsAsync();
          granted = requested.status === Location.PermissionStatus.GRANTED;
        }
        if (!granted) return;
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelled) return;
        const rev = await rideRequestService.reverseGeocode(pos.coords.latitude, pos.coords.longitude).catch(() => null);
        if (cancelled) return;
        setOrigin({ address: rev?.formattedAddress ?? 'Localização atual', lat: pos.coords.latitude, lng: pos.coords.longitude });
      } catch {
        // Sem permissão/GPS — passageiro ainda pode digitar a origem manualmente.
      } finally {
        if (!cancelled) setOriginLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // COMP-F1-02 — atalho Casa/Trabalho da Home: destino já escolhido, origem
  // pelo GPS (diferente do "Solicitar novamente", que repete a origem).
  const atalhoDestino: LocalPoint | undefined = route.params?.atalhoDestino;
  useEffect(() => {
    if (!atalhoDestino) return;
    setDestinationLocal(atalhoDestino);
    setPhase('confirm');
  }, [atalhoDestino]);

  // TELA-12 — ponto de embarque ajustado no mapa (PickupAdjustScreen devolve
  // por params). Trocar a origem dispara a recotação normal da tela.
  const pickupAjustado: LocalPoint | undefined = route.params?.pickupAjustado;
  useEffect(() => {
    if (!pickupAjustado) return;
    setOrigin(pickupAjustado);
    setOriginLoading(false);
  }, [pickupAjustado]);
  // TELA-15 — "Escolher" no detalhe da categoria devolve o id por params.
  const categoriaEscolhida: string | undefined = route.params?.categoriaEscolhida;
  useEffect(() => {
    if (categoriaEscolhida) setSelectedCategoryId(categoriaEscolhida);
  }, [categoriaEscolhida]);
  const abrirDetalheCategoria = (cat: RideServiceCategoryDto, total: number | null) => {
    navigation.navigate(Routes.PASSENGER_CATEGORY_DETAIL, {
      categoria: cat, total, ...(cat.id in categoryEtas ? { eta: categoryEtas[cat.id] } : {}),
    });
  };

  const ajustarEmbarque = () => {
    if (origin) navigation.navigate(Routes.PASSENGER_PICKUP_ADJUST, { ponto: origin });
  };

  // ── Destinos recentes + favoritos (BR-RIDE — vêm do backend, nunca só local) ──
  useEffect(() => {
    rideRequestService.getRecentDestinations().then(setRecent).catch(() => {});
    rideRequestService.getFavoritePlaces().then(setFavorites).catch(() => {});
  }, []);

  // ── Categorias (dinâmicas, Painel Master — BR-RIDE-021) ──
  useEffect(() => {
    if (!tenantId) return;
    // F2-08 — falha ao carregar não pode virar "Nenhuma categoria disponível".
    setCategoriesError(null);
    rideRequestService.getServiceCategories(tenantId, { soCorrida: true })
      .then((cats) => { setCategories(cats); if (cats.length && !selectedCategoryId) setSelectedCategoryId(cats[0].id); })
      .catch(() => setCategoriesError(MENSAGEM_FALHA_CATEGORIAS));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, categoriesReload]);

  // ── Serviços Adicionais — refeito a cada troca de categoria (BR-RIDE-022):
  // um serviço pode ser restrito a uma categoria específica (Executivo, por
  // ex.), então a lista de "Personalizar sua viagem" muda junto com a
  // categoria escolhida. Serviços já marcados que deixaram de ser
  // compatíveis somem da seleção também, pra nunca mostrar um preço que o
  // backend recusaria cobrar (mesma validação de incompatibilidade do
  // servidor em calcularTarifaPorDistancia).
  //
  // Também recarrega sempre que a tela ganha foco: um serviço criado/ativado
  // no painel (módulo Serviços Personalizados) aparece no app sem precisar
  // reiniciar — basta voltar para esta tela.
  const carregarServicos = useCallback(() => {
    if (!tenantId || !selectedCategoryId) return;
    rideRequestService.getAvailableServices(tenantId, selectedCategoryId)
      .then((svcs) => {
        setServices(svcs);
        const validIds = new Set(svcs.map((s) => s.id));
        setSelectedServiceIds((prev) => prev.filter((id) => validIds.has(id)));
      })
      .catch(() => {});
  }, [tenantId, selectedCategoryId]);
  useFocusEffect(carregarServicos);

  // ── Formas de pagamento + Carteira — pré-seleciona pela MESMA regra da
  // Tela Forma de Pagamento (resolveDefaultPaymentMethod, ver
  // services/defaultPaymentMethod.ts — única fonte da prioridade
  // Carteira automática > Método Padrão explícito > heurístico antigo).
  // Busca as duas coisas juntas (Promise.all) pra resolver uma vez só, nunca
  // duas chamadas independentes competindo pra decidir o selectedPayment.
  // Se a chamada falhar (rede instável, endpoint indisponível), o botão
  // "Solicitar Corrida" não pode ficar desabilitado pra sempre sem explicar
  // por quê — cai pra Dinheiro (sempre uma opção válida) em vez de deixar
  // selectedPayment nulo silenciosamente.
  useEffect(() => {
    Promise.all([rideRequestService.getPaymentMethods(), rideRequestService.getWallet()])
      .then(([pm, w]) => {
        setPaymentMethods(pm);
        setWalletBalance(Number(w.wallet.balance));
        const resolved = resolveDefaultPaymentMethod({
          metodoPagamentoPadrao: pm.metodoPagamentoPadrao,
          cards: pm.cards,
          aceitaDinheiro: pm.aceitaDinheiro,
          usarCarteiraAutomaticamente: w.usarCarteiraAutomaticamente,
          walletBalance: Number(w.wallet.balance),
        });
        setSelectedPayment(resolved.metodo);
      })
      .catch(() => setSelectedPayment('DINHEIRO'));
  }, []);

  // ── Autocomplete (Places API New) — debounced enquanto digita ──
  useEffect(() => {
    if (phase !== 'search' || !query.trim()) { setSuggestions([]); setSearching(false); setBuscaIndisponivel(false); return; }
    setSearching(true);
    const id = setTimeout(() => {
      rideRequestService.placesAutocomplete(query, sessionTokenRef.current, origin?.lat, origin?.lng)
        .then((r) => { setSuggestions(r); setBuscaIndisponivel(false); })
        // Falha (sem chave do Google, Google fora, rede) NÃO é "nenhum
        // resultado" — antes o passageiro achava que o endereço não existia.
        .catch(() => { setSuggestions([]); setBuscaIndisponivel(true); })
        .finally(() => setSearching(false));
    }, AUTOCOMPLETE_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [query, phase, origin?.lat, origin?.lng]);

  // ── Estimativa real (BR-RIDE-024 — recalcula a cada mudança) ──
  useEffect(() => {
    if (phase !== 'confirm' || !origin || !destination || !tenantId) return;
    setEstimating(true);
    const id = setTimeout(() => {
      rideRequestService.estimateRide({
        tenantId,
        origemLat: origin.lat, origemLng: origin.lng,
        destinoLat: destination.lat, destinoLng: destination.lng,
        paradas: stops.map((p) => ({ lat: p.lat, lng: p.lng })),
        categoriaId: selectedCategoryId ?? undefined,
        serviceOptionIds: selectedServiceIds,
      })
        .then((est) => { setEstimate(est); setEstimateError(null); })
        .catch((err) => { setEstimate(null); setEstimateError(classificarErroEstimativa(err)); })
        .finally(() => setEstimating(false));
    }, ESTIMATE_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [phase, origin, destination, stops, selectedCategoryId, selectedServiceIds, tenantId]);

  // ── Re-checa a Carteira automática contra o valor REAL da corrida assim
  // que a estimativa chega — a pré-seleção inicial (efeito acima) só sabia
  // se o saldo era > 0, sem saber quanto a corrida ia custar ainda. Sem
  // isso, o passageiro podia ver "Carteira" pré-selecionada e descobrir só
  // na confirmação que o saldo não cobre o valor.
  useEffect(() => {
    if (!estimate || !paymentMethods || walletBalance == null) return;
    if (selectedPayment !== 'CARTEIRA_DIGITAL') return;
    if (walletBalance >= estimate.total) return;
    const fallback = resolveDefaultPaymentMethod({
      metodoPagamentoPadrao: paymentMethods.metodoPagamentoPadrao,
      cards: paymentMethods.cards,
      aceitaDinheiro: paymentMethods.aceitaDinheiro,
      usarCarteiraAutomaticamente: false,
      walletBalance,
    });
    setSelectedPayment(fallback.metodo);
  }, [estimate, walletBalance, paymentMethods, selectedPayment]);

  // ── Preço-base por categoria (pra comparação na lista de categorias) —
  // cada categoria tem sua própria tarifa configurada no Painel Master
  // (base/km/minuto), então o valor muda de categoria pra categoria; aqui
  // estimamos TODAS de uma vez (sem serviços adicionais, que são
  // específicos da categoria já selecionada) pra o passageiro comparar
  // antes de escolher. A categoria selecionada continua usando `estimate`
  // acima (que já inclui os adicionais marcados) — isto aqui é só a base
  // das demais. P2-08: uma chamada só (POST /corridas/estimar/lote) em vez de
  // um /estimar por categoria (que estourava o limite de 60/min).
  useEffect(() => {
    if (phase !== 'confirm' || !origin || !destination || !tenantId || categories.length === 0) return;
    const id = setTimeout(() => {
      rideRequestService.estimateRideBatch({
        tenantId,
        origemLat: origin.lat, origemLng: origin.lng,
        destinoLat: destination.lat, destinoLng: destination.lng,
        paradas: stops.map((p) => ({ lat: p.lat, lng: p.lng })),
        categoriaIds: categories.map((c) => c.id),
      })
        .then((itens) => { setCategoryEstimates(estimativasPorCategoria(itens)); setCategoryUnavailable(indisponiveisPorCategoria(itens)); setCategoryEtas(etaPorCategoria(itens)); })
        // Falha do lote inteiro (fora da área, rede): o motivo já aparece no
        // aviso da estimativa principal logo acima — aqui só limpa os preços.
        .catch(() => { setCategoryEstimates({}); setCategoryUnavailable({}); setCategoryEtas({}); });
    }, ESTIMATE_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [phase, origin, destination, stops, tenantId, categories]);

  const applyPoint = useCallback((bruto: LocalPoint) => {
    // Coordenada da API pode chegar como texto (decimal do pg): normaliza
    // aqui — NaN no mapa nativo derruba o app (crash real ao escolher favorito).
    const seguro = pontoSeguro(bruto);
    if (!seguro) {
      Alert.alert('Endereço indisponível', 'Não conseguimos localizar este endereço no mapa. Escolha outro ou busque de novo.');
      return;
    }
    const p: LocalPoint = { ...bruto, ...seguro };
    setEditingField((field) => {
      if (field === 'origin') setOrigin(p);
      else if (field === 'destination') setDestinationLocal(p);
      else if (field === 'new-stop') setStops((prev) => [...prev, p]);
      else setStops((prev) => prev.map((st, i) => (i === field ? p : st)));
      return field;
    });
    setQuery('');
    setSuggestions([]);
    setPhase('confirm');
  }, []);

  const handlePickSuggestion = async (sug: PlaceSuggestionDto) => {
    const details = await rideRequestService.placeDetails(sug.placeId, sessionTokenRef.current).catch(() => null);
    if (!details) return;
    applyPoint({ address: details.formattedAddress, lat: details.lat, lng: details.lng });
    sessionTokenRef.current = genSessionToken();
  };

  const openSearch = (field: EditingField) => {
    setEditingField(field);
    setQuery('');
    setSuggestions([]);
    setPhase('search');
  };

  const handleBackFromSearch = () => {
    if (destination) setPhase('confirm');
    else navigation.goBack();
  };

  const removeStop = (index: number) => setStops((prev) => prev.filter((_, i) => i !== index));

  const toggleService = (id: string) => {
    setSelectedServiceIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Missão Enterprise Gold Final (achado M) — `config.regras` já vinha do
  // backend (getAvailableServices devolve a entidade completa), só não era
  // lido aqui. Deriva se ALGUM serviço selecionado exige observação/upload —
  // mesma regra usada por CorridasService.create pra rejeitar com 400.
  const selectedServices = services.filter((svc) => selectedServiceIds.includes(svc.id));
  const requiresObservacao = selectedServices.some((svc) => svc.config?.regras?.solicitarObservacao);
  const requiresUpload = selectedServices.some((svc) => svc.config?.regras?.solicitarUpload);

  const anexarFoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== 'granted') return Alert.alert('Permissão necessária', 'Autorize a câmera para anexar uma foto.');
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    setAnexando(true);
    try {
      const uri = await toDataUri(result.assets[0].uri);
      setAnexos((prev) => [...prev, uri]);
    } finally {
      setAnexando(false);
    }
  };

  const anexarDaGaleria = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') return Alert.alert('Permissão necessária', 'Autorize o acesso às fotos para anexar uma imagem.');
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    setAnexando(true);
    try {
      const uri = await toDataUri(result.assets[0].uri);
      setAnexos((prev) => [...prev, uri]);
    } finally {
      setAnexando(false);
    }
  };

  const removerAnexo = (index: number) => setAnexos((prev) => prev.filter((_, i) => i !== index));

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponLoading(true);
    try {
      const passenger = await passengerService.getMe();
      // F3-15 — a categoria escolhida vai junto: cupom de outra categoria é
      // recusado já na prévia (o servidor também confere o limite por usuário).
      const result = await rideRequestService.validateCoupon(couponCode.trim().toUpperCase(), passenger.id, estimate?.total, selectedCategoryId ?? undefined);
      setCouponResult(result);
    } catch {
      setCouponResult({ valido: false, desconto: 0, mensagem: 'Não foi possível validar o cupom agora.' });
    } finally {
      setCouponLoading(false);
    }
  };

  // Fluxo Confirmação e Pagamento: "Solicitar Corrida" aqui não cria a
  // corrida — só reúne tudo que já foi escolhido e leva pra tela dedicada de
  // revisão + pagamento (a corrida só é criada de fato lá, depois do
  // pagamento resolvido).
  const handleSubmit = async () => {
    if (!origin || !destination || !selectedCategoryId || !selectedPayment || !tenantId) {
      setSubmitError('Selecione destino, categoria e forma de pagamento antes de continuar.');
      return;
    }
    // Missão Enterprise Gold Final (achado M) — mesma exigência que
    // CorridasService.create() valida no servidor (400 caso contrário);
    // checar aqui evita a viagem inteira até a tela de pagamento só pra
    // voltar com um erro que já dava pra saber agora.
    if (requiresObservacao && !notes.trim()) {
      setSubmitError('Um dos serviços selecionados exige uma observação antes de solicitar a corrida.');
      return;
    }
    if (requiresUpload && anexos.length === 0) {
      setSubmitError('Um dos serviços selecionados exige o envio de uma foto/comprovante antes de solicitar a corrida.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const passenger = await passengerService.getMe();
      const cat = categories.find((c) => c.id === selectedCategoryId) ?? null;
      navigation.navigate(Routes.PASSENGER_RIDE_CONFIRM_PAYMENT, {
        tenantId, passageiroId: passenger.id,
        origin, destination, stops,
        categoriaId: selectedCategoryId, category: cat,
        serviceOptionIds: selectedServiceIds, services: selectedServices,
        estimate,
        notes: notes.trim() || undefined,
        anexos: anexos.length > 0 ? anexos : undefined,
        // F3-01 — só o código; o desconto e o total vêm da cotação do servidor
        // (a ConfirmPaymentScreen recota com o cupom ao abrir).
        cupomCodigo: couponResult?.valido ? couponCode.trim().toUpperCase() : undefined,
        selectedPayment, paymentMethods, walletBalance,
      });
    } catch (err: any) {
      setSubmitError(err?.response?.data?.message ?? 'Não foi possível continuar. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const isDarkStyle = theme === 'dark' || theme === 'gold';

  // 5 opções sempre visíveis pro passageiro escolher — configurar chave Pix,
  // recarregar carteira ou cadastrar cartão é função de outro módulo, não
  // desta tela. Só Dinheiro respeita a config real da franquia
  // (Tenant.enabledPaymentMethods → paymentMethods.aceitaDinheiro); as
  // demais ficam sempre selecionáveis, com o saldo da Carteira exibido só
  // como informação.
  const paymentOptions: { value: RidePaymentMethod; label: string; disabled: boolean }[] = [
    { value: 'DINHEIRO', label: 'Dinheiro', disabled: paymentMethods ? !paymentMethods.aceitaDinheiro : false },
    { value: 'PIX', label: 'Pix', disabled: false },
    { value: 'CARTAO_CREDITO', label: 'Cartão de Crédito', disabled: false },
    { value: 'CARTAO_DEBITO', label: 'Cartão de Débito', disabled: false },
    { value: 'CARTEIRA_DIGITAL', label: `Carteira${walletBalance != null ? ` · ${fmtBRL(walletBalance)}` : ''}`, disabled: false },
  ];

  // ══════════════════════════════════════════════════════════════════════
  // FASE DE BUSCA — tela dedicada (não card/modal), igual Uber/99/InDrive.
  // ══════════════════════════════════════════════════════════════════════
  if (phase === 'search') {
    const showingResults = query.trim().length > 0;
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={s.searchHeader}>
            <TouchableOpacity style={s.backBtn} onPress={handleBackFromSearch} activeOpacity={0.8}>
              <BackIcon />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>Solicitar Corrida</Text>
              <Text style={s.subtitle}>{editingField === 'origin' ? 'De onde você vai sair?' : 'Escolha seu destino'}</Text>
            </View>
          </View>

          <View style={s.searchInputWrap}>
            <DotIcon color={editingField === 'origin' ? colors.pinOrigin : colors.turquoise} />
            <TextInput
              style={s.searchInput}
              placeholder={editingField === 'origin' ? 'Buscar endereço de origem...' : 'Para onde vamos?'}
              placeholderTextColor={colors.authPlaceholder}
              value={query}
              onChangeText={setQuery}
              autoFocus
            />
            {searching && <ActivityIndicator size="small" color={colors.turquoise} />}
          </View>

          <ScrollView style={s.searchList} keyboardShouldPersistTaps="handled">
            {showingResults ? (
              suggestions.length === 0 && !searching ? (
                <Text style={s.emptyHint}>
                  {buscaIndisponivel
                    ? 'Busca de endereços indisponível no momento. Tente de novo em instantes.'
                    : `Nenhum resultado para "${query}"`}
                </Text>
              ) : (
                suggestions.map((sug) => (
                  <TouchableOpacity key={sug.placeId} style={s.resultRow} onPress={() => handlePickSuggestion(sug)} activeOpacity={0.7}>
                    <View style={s.resultIcon}><DotIcon color={colors.turquoise} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.resultTitle} numberOfLines={1}>{sug.mainText}</Text>
                      {!!sug.secondaryText && <Text style={s.resultSub} numberOfLines={1}>{sug.secondaryText}</Text>}
                    </View>
                  </TouchableOpacity>
                ))
              )
            ) : (
              <>
                {favorites.length > 0 && (
                  <>
                    <Text style={s.sectionLabel}>Favoritos</Text>
                    {favorites.map((f) => (
                      <TouchableOpacity
                        key={f.id}
                        style={s.resultRow}
                        onPress={() => { favoritesService.registrarUso(f.id).catch(() => {}); applyPoint({ address: f.address, lat: f.lat, lng: f.lng }); }}
                        activeOpacity={0.7}
                      >
                        <View style={s.resultIcon}><DotIcon color={colors.turquoise} /></View>
                        <View style={{ flex: 1 }}>
                          <Text style={s.resultTitle} numberOfLines={1}>{f.label}</Text>
                          <Text style={s.resultSub} numberOfLines={1}>{f.address}</Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </>
                )}
                {recent.length > 0 && (
                  <>
                    <Text style={s.sectionLabel}>Destinos Recentes</Text>
                    {recent.map((r, i) => (
                      <TouchableOpacity
                        key={`${r.endereco}-${i}`}
                        style={s.resultRow}
                        activeOpacity={0.7}
                        disabled={r.lat == null || r.lng == null}
                        onPress={() => r.lat != null && r.lng != null && applyPoint({ address: r.endereco, lat: r.lat, lng: r.lng })}
                      >
                        <View style={s.resultIcon}><DotIcon color={colors.authTextSecondary} /></View>
                        <Text style={s.resultTitle} numberOfLines={1}>{r.endereco}</Text>
                      </TouchableOpacity>
                    ))}
                  </>
                )}
                {favorites.length === 0 && recent.length === 0 && (
                  <Text style={s.emptyHint}>Digite pra buscar um endereço.</Text>
                )}
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  // ══════════════════════════════════════════════════════════════════════
  // FASE DE CONFIRMAÇÃO — mapa embutido + tudo mais.
  // ══════════════════════════════════════════════════════════════════════
  const routeMarkers = [
    origin && { ...origin, kind: 'origin' as const },
    ...stops.map((st) => ({ ...st, kind: 'stop' as const })),
    destination && { ...destination, kind: 'dest' as const },
  ].filter(Boolean) as (LocalPoint & { kind: 'origin' | 'stop' | 'dest' })[];

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <View style={s.confirmHeader}>
          <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.8}>
            <BackIcon />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>Solicitar Corrida</Text>
            <Text style={s.subtitle}>Confira os detalhes da viagem</Text>
          </View>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {/* Origem / Paradas / Destino */}
          <View style={s.card}>
            <TouchableOpacity style={s.routeRow} onPress={() => openSearch('origin')} activeOpacity={0.7}>
              <DotIcon color={colors.pinOrigin} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={s.routeLabel}>Saindo de</Text>
                <Text style={s.routeAddr} numberOfLines={2}>
                  {originLoading ? 'Localizando...' : origin?.address ?? 'Toque para definir'}
                </Text>
              </View>
              {origin && !originLoading && (
                <TouchableOpacity onPress={ajustarEmbarque} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={s.adjustLink}>Ajustar no mapa</Text>
                </TouchableOpacity>
              )}
            </TouchableOpacity>

            {stops.map((stop, i) => (
              <View key={i} style={s.routeConnectorRow}>
                <View style={s.routeConnector} />
                <TouchableOpacity style={[s.routeRow, { flex: 1 }]} onPress={() => openSearch(i)} activeOpacity={0.7}>
                  <DotIcon color={colors.warning} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={s.routeLabel}>Parada {i + 1}</Text>
                    <Text style={s.routeAddr} numberOfLines={1}>{stop.address}</Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity style={s.stopRemoveBtn} onPress={() => removeStop(i)} activeOpacity={0.7}>
                  <TrashIcon color={colors.error} />
                </TouchableOpacity>
              </View>
            ))}

            <View style={s.routeConnectorRow}>
              <View style={s.routeConnector} />
              <TouchableOpacity style={[s.routeRow, { flex: 1 }]} onPress={() => openSearch('destination')} activeOpacity={0.7}>
                <DotIcon color={colors.turquoise} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={s.routeLabel}>Para onde vamos</Text>
                  <Text style={s.routeAddr} numberOfLines={2}>{destination?.address ?? 'Toque para definir'}</Text>
                </View>
              </TouchableOpacity>
            </View>

            {stops.length < MAX_PARADAS && (
              <TouchableOpacity style={s.addStopBtn} onPress={() => openSearch('new-stop')} activeOpacity={0.75}>
                <PlusIcon color={colors.turquoise} />
                <Text style={s.addStopText}>Adicionar parada</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Mapa embutido — não fullscreen */}
          {origin && destination && (
            <View style={s.mapWrap}>
              <MapView
                provider={PROVIDER_GOOGLE}
                style={{ flex: 1 }}
                customMapStyle={isDarkStyle ? DARK_MAP_STYLE : []}
                initialRegion={{
                  latitude: (origin.lat + destination.lat) / 2,
                  longitude: (origin.lng + destination.lng) / 2,
                  latitudeDelta: Math.max(Math.abs(origin.lat - destination.lat) * 1.8, 0.02),
                  longitudeDelta: Math.max(Math.abs(origin.lng - destination.lng) * 1.8, 0.02),
                }}
                scrollEnabled={false}
                zoomEnabled={false}
                pitchEnabled={false}
                rotateEnabled={false}
              >
                {routeMarkers.map((m, i) => (
                  <Marker
                    key={i}
                    coordinate={{ latitude: m.lat, longitude: m.lng }}
                    pinColor={m.kind === 'origin' ? colors.pinOrigin : m.kind === 'dest' ? colors.turquoise : colors.warning}
                  />
                ))}
                <Polyline
                  // COMP-F2-01 — a mesma rota da distância/preço exibidos.
                  coordinates={pontosDaPolyline(origin, stops, destination, rotaDaEstimativa(estimate))}
                  strokeColor={colors.turquoise}
                  strokeWidth={3}
                />
              </MapView>
            </View>
          )}

          {/* Distância / Tempo / Valor estimado */}
          <View style={s.estimateRow}>
            <View style={s.estimateItem}>
              <Text style={s.estimateLabel}>Distância</Text>
              <Text style={s.estimateValue}>{estimate ? `${estimate.distanciaKm.toFixed(1)} km` : '—'}</Text>
            </View>
            <View style={s.estimateDivider} />
            <View style={s.estimateItem}>
              <Text style={s.estimateLabel}>Tempo</Text>
              <Text style={s.estimateValue}>{estimate ? fmtDuration(estimate.tempoMin) : '—'}</Text>
            </View>
            <View style={s.estimateDivider} />
            <View style={s.estimateItem}>
              <Text style={s.estimateLabel}>Valor estimado</Text>
              {estimating ? <ActivityIndicator size="small" color={colors.turquoise} /> : (
                <Text style={[s.estimateValue, { color: colors.turquoiseText }]}>{estimate ? fmtBRL(estimate.total) : '—'}</Text>
              )}
            </View>
          </View>

          {/* P0-13 — fora da área / região bloqueada / falha: sempre visível */}
          {estimateError && !estimating && (
            <View style={[s.estimateErrorBox, bloqueiaSolicitacao(estimateError) && s.estimateErrorBoxBlock]}>
              <Text style={s.estimateErrorTitle}>
                {estimateError.tipo === 'FORA_DA_AREA' ? 'Fora da área de atendimento'
                  : estimateError.tipo === 'REGIAO_BLOQUEADA' ? 'Local não permitido' : 'Não foi possível calcular'}
              </Text>
              <Text style={s.estimateErrorText}>{estimateError.mensagem}</Text>
              {estimateError.tipo === 'FORA_DA_AREA' && (
                <TouchableOpacity onPress={() => openSearch('origin')} activeOpacity={0.8}>
                  <Text style={s.estimateErrorAction}>Alterar local de embarque</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Categoria */}
          <Text style={s.sectionTitle}>Categoria</Text>
          {categoriesError ? (
            <View style={[s.estimateErrorBox, s.estimateErrorBoxBlock]}>
              <Text style={s.estimateErrorText}>{categoriesError}</Text>
              <TouchableOpacity onPress={() => setCategoriesReload((n) => n + 1)} activeOpacity={0.8}>
                <Text style={s.estimateErrorAction}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : categories.length === 0 ? (
            <Text style={s.emptyHintInline}>Nenhuma categoria disponível nesta operação no momento.</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.categoryScroll}>
              {categories.map((cat) => {
                const sel = selectedCategoryId === cat.id;
                // Categoria selecionada mostra o `estimate` ao vivo (já com
                // os adicionais marcados); as demais mostram sua própria
                // tarifa-base (categoryEstimates), pra o passageiro comparar
                // valores reais entre categorias antes de escolher — nunca
                // um preço fixo/mockado, sempre vindo do Painel Master.
                const preview = sel && estimate ? estimate : categoryEstimates[cat.id];
                const indisponivel = !preview ? categoryUnavailable[cat.id] : undefined;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[s.categoryCard, sel && s.categoryCardSel, !!indisponivel && s.categoryCardOff]}
                    onPress={() => setSelectedCategoryId(cat.id)}
                    onLongPress={() => abrirDetalheCategoria(cat, preview?.total ?? null)}
                    activeOpacity={0.8}
                  >
                    <Text style={[s.categoryName, sel && s.categoryNameSel]} numberOfLines={1}>{cat.name}</Text>
                    {/* RN-077 — capacidade/pet informados pela franquia. */}
                    {!!resumoAtributos(cat) && <Text style={s.categoryAttr} numberOfLines={1}>{resumoAtributos(cat)}</Text>}
                    {preview ? (
                      <>
                        <Text style={s.categoryEta}>{rotuloEta(cat.id, categoryEtas) ?? `Viagem ${fmtDuration(preview.tempoMin)}`}</Text>
                        <Text style={[s.categoryPrice, sel && s.categoryPriceSel]}>{fmtBRL(preview.total)}</Text>
                      </>
                    ) : indisponivel ? (
                      <Text style={s.categoryOff} numberOfLines={3}>{indisponivel}</Text>
                    ) : (
                      <Text style={s.categoryDesc} numberOfLines={2}>{cat.description ?? ''}</Text>
                    )}
                    <TouchableOpacity onPress={() => abrirDetalheCategoria(cat, preview?.total ?? null)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }} activeOpacity={0.7}>
                      <Text style={s.categoryInfoLink}>Detalhes</Text>
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Serviços Adicionais — 100% dinâmico (BR-RIDE-021/022) */}
          {services.length > 0 && (
            <>
              <Text style={s.sectionTitle}>Personalizar sua viagem</Text>
              <View style={s.chipsWrap}>
                {services.map((svc) => {
                  const sel = selectedServiceIds.includes(svc.id);
                  const valor = Number(svc.config?.precificacao?.valor ?? 0);
                  return (
                    <TouchableOpacity
                      key={svc.id}
                      style={[s.chip, sel && s.chipSel]}
                      onPress={() => toggleService(svc.id)}
                      activeOpacity={0.8}
                    >
                      <Text style={[s.chipText, sel && s.chipTextSel]}>{svc.nome}{valor > 0 ? ` · +${fmtBRL(valor)}` : ''}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {/* Comprovante/foto — Missão Enterprise Gold Final (achado M):
              exibido só quando ALGUM serviço selecionado exige (solicitarUpload). */}
          {requiresUpload && (
            <>
              <Text style={s.sectionTitle}>Foto/comprovante (obrigatório)</Text>
              <View style={s.attachRow}>
                {anexos.map((uri, i) => (
                  <View key={i} style={s.attachThumbWrap}>
                    <Image source={{ uri }} style={s.attachThumb} />
                    <TouchableOpacity style={s.attachRemoveBtn} onPress={() => removerAnexo(i)} activeOpacity={0.8}>
                      <X size={12} color={colors.black} />
                    </TouchableOpacity>
                  </View>
                ))}
                <TouchableOpacity style={s.attachAddBtn} onPress={anexarFoto} disabled={anexando} activeOpacity={0.8}>
                  {anexando ? <ActivityIndicator size="small" color={colors.turquoise} /> : <Camera size={20} color={colors.turquoiseText} />}
                </TouchableOpacity>
                <TouchableOpacity style={s.attachAddBtn} onPress={anexarDaGaleria} disabled={anexando} activeOpacity={0.8}>
                  <ImageIcon size={20} color={colors.turquoiseText} />
                </TouchableOpacity>
              </View>
              {anexos.length === 0 && <Text style={s.attachHint}>Toque na câmera ou na galeria para anexar.</Text>}
            </>
          )}

          {/* Forma de pagamento — seletor único (estilo dropdown): as 5
              opções ficam sempre disponíveis pra escolha aqui; configurar
              chave Pix, recarregar carteira ou cadastrar cartão é função de
              outro módulo, não desta tela. */}
          <Text style={s.sectionTitle}>Forma de pagamento</Text>
          <TouchableOpacity
            style={s.paymentSelector}
            onPress={() => setPaymentPickerOpen(true)}
            activeOpacity={0.8}
            disabled={!paymentOptions.some((o) => !o.disabled)}
          >
            <Text style={s.paymentSelectorText}>
              {paymentOptions.find((o) => o.value === selectedPayment)?.label ?? 'Selecione'}
            </Text>
            <ChevronDown size={18} color={colors.authTextSecondary} />
          </TouchableOpacity>

          <Modal visible={paymentPickerOpen} animationType="fade" transparent onRequestClose={() => setPaymentPickerOpen(false)}>
            <TouchableOpacity style={s.pickerOverlay} activeOpacity={1} onPress={() => setPaymentPickerOpen(false)}>
              <View style={s.pickerCard}>
                {paymentOptions.map((opt) => (
                  <TouchableOpacity
                    key={opt.value}
                    style={[s.pickerRow, opt.disabled && s.pickerRowDisabled]}
                    disabled={opt.disabled}
                    onPress={() => { setSelectedPayment(opt.value); setPaymentPickerOpen(false); }}
                    activeOpacity={0.7}
                  >
                    <Text style={[s.pickerRowText, opt.value === selectedPayment && s.pickerRowTextSel]}>{opt.label}</Text>
                    {opt.value === selectedPayment && <Text style={s.pickerRowCheck}>✓</Text>}
                  </TouchableOpacity>
                ))}
              </View>
            </TouchableOpacity>
          </Modal>

          {/* Cupom */}
          <Text style={s.sectionTitle}>Cupom</Text>
          <View style={s.couponRow}>
            <TextInput
              style={s.couponInput}
              placeholder="Adicionar cupom"
              placeholderTextColor={colors.authPlaceholder}
              value={couponCode}
              onChangeText={(v) => { setCouponCode(v.toUpperCase()); setCouponResult(null); }}
              autoCapitalize="characters"
            />
            <TouchableOpacity style={s.couponBtn} onPress={handleApplyCoupon} disabled={couponLoading || !couponCode.trim()} activeOpacity={0.8}>
              {couponLoading ? <ActivityIndicator size="small" color={colors.black} /> : <Text style={s.couponBtnText}>Aplicar</Text>}
            </TouchableOpacity>
          </View>
          {couponResult && (
            <Text style={[s.couponMsg, { color: couponResult.valido ? colors.success : colors.error }]}>
              {couponResult.valido ? `Cupom válido — desconto de ${fmtBRL(couponResult.desconto)}` : couponResult.mensagem}
            </Text>
          )}

          {/* Observações — obrigatório quando algum serviço selecionado tem
              `solicitarObservacao` (achado M); o backend também valida isto. */}
          <Text style={s.sectionTitle}>Observações ao motorista {requiresObservacao ? '(obrigatório)' : '(opcional)'}</Text>
          <TextInput
            style={s.notesInput}
            placeholder="Ex.: Entrar pelo portão lateral, estou com cadeira de rodas..."
            placeholderTextColor={colors.authPlaceholder}
            value={notes}
            onChangeText={(v) => setNotes(v.slice(0, NOTES_MAX_LENGTH))}
            multiline
            maxLength={NOTES_MAX_LENGTH}
          />
          <Text style={s.notesCounter}>{notes.length}/{NOTES_MAX_LENGTH}</Text>

          {submitError && <Text style={s.submitError}>{submitError}</Text>}
        </ScrollView>

        {/* Botão fixo no rodapé */}
        <View style={s.footer}>
          <TouchableOpacity
            style={[s.submitBtn, (submitting || !destination || !selectedCategoryId || !selectedPayment || bloqueiaSolicitacao(estimateError)) && s.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={submitting || !destination || !selectedCategoryId || !selectedPayment || bloqueiaSolicitacao(estimateError)}
            activeOpacity={0.85}
          >
            {submitting ? <ActivityIndicator color={colors.black} /> : <Text style={s.submitBtnText}>Solicitar Corrida  →</Text>}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}

// ─── Styles factory ───────────────────────────────────────────────────────────
function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    searchHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 16, marginBottom: 16 },
    confirmHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 16, marginBottom: 16 },
    backBtn: {
      width: 40, height: 40, borderRadius: 20, marginRight: 12,
      backgroundColor: c.authSurface, borderWidth: 1, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
    },
    title: { fontSize: 20, fontWeight: '700', color: c.text },
    subtitle: { fontSize: 13, color: c.authTextSecondary, marginTop: 2 },

    searchInputWrap: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      marginHorizontal: 20, marginBottom: 12,
      backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 14, paddingVertical: 12,
    },
    searchInput: { flex: 1, fontSize: 15, color: c.text, paddingVertical: 0 },
    searchList: { flex: 1, paddingHorizontal: 20 },
    emptyHint: { color: c.authTextSecondary, fontSize: 13, textAlign: 'center', marginTop: 32 },
    emptyHintInline: { color: c.authTextSecondary, fontSize: 12, marginHorizontal: 20, marginBottom: 12 },
    sectionLabel: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 14, marginBottom: 6,
    },
    resultRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
    resultIcon: { width: 24, alignItems: 'center', marginRight: 10 },
    resultTitle: { fontSize: 14, color: c.text, fontWeight: '500' },
    resultSub: { fontSize: 12, color: c.authPlaceholder, marginTop: 1 },

    card: {
      marginHorizontal: 20, marginBottom: 26, padding: 14,
      backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
    },
    routeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
    adjustLink: { fontSize: 12, fontWeight: '700', color: c.turquoiseText, marginLeft: 8 },
    routeLabel: { fontSize: 11, color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.4 },
    routeAddr: { fontSize: 14, color: c.text, fontWeight: '500', marginTop: 2 },
    routeConnectorRow: { flexDirection: 'row', alignItems: 'center' },
    routeConnector: { width: 1.5, height: 20, backgroundColor: c.authBorder, marginLeft: 4.25, marginRight: 5.75 },
    stopRemoveBtn: { padding: 8 },
    addStopBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, paddingVertical: 6 },
    addStopText: { fontSize: 13, fontWeight: '600', color: c.turquoiseText },

    mapWrap: {
      marginHorizontal: 20, marginBottom: 26, height: 200,
      borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: c.authBorder,
    },

    estimateRow: {
      flexDirection: 'row', marginHorizontal: 20, marginBottom: 30,
      backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 14,
    },
    estimateItem: { flex: 1, alignItems: 'center' },
    estimateDivider: { width: 1, backgroundColor: c.authBorder },
    estimateLabel: { fontSize: 11, color: c.authTextSecondary, marginBottom: 4 },
    estimateValue: { fontSize: 15, fontWeight: '700', color: c.text },
    estimateErrorBox: {
      marginHorizontal: 20, marginTop: -16, marginBottom: 26, padding: 14,
      borderRadius: 14, borderWidth: 1, borderColor: c.warning, backgroundColor: c.warning + '14',
    },
    estimateErrorBoxBlock: { borderColor: c.error, backgroundColor: c.error + '14' },
    estimateErrorTitle: { fontSize: 13, fontWeight: '700', color: c.text, marginBottom: 4 },
    estimateErrorText: { fontSize: 12.5, color: c.authTextSecondary },
    estimateErrorAction: { fontSize: 13, fontWeight: '700', color: c.turquoiseText, marginTop: 8 },

    sectionTitle: {
      fontSize: 12, fontWeight: '700', color: c.turquoiseText, textTransform: 'uppercase',
      letterSpacing: 0.6, marginHorizontal: 20, marginTop: 4, marginBottom: 12,
    },
    categoryScroll: { paddingHorizontal: 20, gap: 10, paddingBottom: 28 },
    categoryCard: {
      width: 128, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: c.authBorder,
      backgroundColor: c.authSurface,
    },
    categoryCardSel: { borderColor: c.turquoise, backgroundColor: c.turquoise + '12' },
    categoryName: { fontSize: 13, fontWeight: '700', color: c.text },
    categoryNameSel: { color: c.turquoiseText },
    categoryAttr: { fontSize: 10.5, color: c.authTextSecondary, marginTop: 2 },
    categoryInfoLink: { fontSize: 11, fontWeight: '700', color: c.turquoiseText, marginTop: 6 },
    categoryDesc: { fontSize: 11, color: c.authTextSecondary, marginTop: 4 },
    categoryCardOff: { opacity: 0.6 },
    categoryOff: { fontSize: 11, color: c.error, marginTop: 4 },
    categoryEta: { fontSize: 11, color: c.authTextSecondary, marginTop: 4 },
    categoryPrice: { fontSize: 14, fontWeight: '700', color: c.text, marginTop: 4 },
    categoryPriceSel: { color: c.turquoiseText },

    attachRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginHorizontal: 20, marginBottom: 8 },
    attachThumbWrap: { width: 64, height: 64, borderRadius: 12, overflow: 'visible' },
    attachThumb: { width: 64, height: 64, borderRadius: 12, backgroundColor: c.authSurface },
    attachRemoveBtn: {
      position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10,
      backgroundColor: c.error, alignItems: 'center', justifyContent: 'center',
    },
    attachAddBtn: {
      width: 64, height: 64, borderRadius: 12, borderWidth: 1.5, borderColor: c.turquoise, borderStyle: 'dashed',
      alignItems: 'center', justifyContent: 'center', backgroundColor: c.authSurface,
    },
    attachHint: { fontSize: 11.5, color: c.authTextSecondary, marginHorizontal: 20, marginBottom: 20 },

    chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginHorizontal: 20, marginBottom: 28 },
    chip: {
      paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999,
      borderWidth: 1.5, borderColor: c.authBorder, backgroundColor: c.authSurface,
    },
    chipSel: { borderColor: c.turquoise, backgroundColor: c.turquoise + '18' },
    chipText: { fontSize: 12.5, color: c.authTextSecondary, fontWeight: '500' },
    chipTextSel: { color: c.turquoiseText, fontWeight: '700' },

    paymentSelector: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      marginHorizontal: 20, marginBottom: 28,
      backgroundColor: c.authSurface, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 14, paddingVertical: 14,
    },
    paymentSelectorText: { fontSize: 14, fontWeight: '600', color: c.text },
    pickerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', paddingHorizontal: 32 },
    pickerCard: {
      backgroundColor: c.authBg, borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 6, overflow: 'hidden',
    },
    pickerRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 18, paddingVertical: 15,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    pickerRowDisabled: { opacity: 0.4 },
    pickerRowText: { fontSize: 14.5, color: c.text, fontWeight: '500' },
    pickerRowTextSel: { color: c.turquoiseText, fontWeight: '700' },
    pickerRowCheck: { color: c.turquoiseText, fontWeight: '700', fontSize: 15 },

    couponRow: { flexDirection: 'row', gap: 10, marginHorizontal: 20, marginBottom: 28 },
    couponInput: {
      flex: 1, fontSize: 14, color: c.text, backgroundColor: c.authSurface,
      borderRadius: 12, borderWidth: 1, borderColor: c.authBorder, paddingHorizontal: 14, paddingVertical: 12,
    },
    couponBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
    couponBtnText: { fontSize: 13, fontWeight: '700', color: c.black },
    couponMsg: { fontSize: 12, marginHorizontal: 20, marginBottom: 24 },

    notesInput: {
      marginHorizontal: 20, minHeight: 70, fontSize: 14, color: c.text,
      backgroundColor: c.authSurface, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 14, paddingVertical: 12, textAlignVertical: 'top',
    },
    notesCounter: { fontSize: 11, color: c.authPlaceholder, textAlign: 'right', marginHorizontal: 20, marginTop: 4, marginBottom: 8 },
    submitError: { color: c.error, fontSize: 13, textAlign: 'center', marginHorizontal: 20, marginTop: 8 },

    footer: {
      paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20,
      borderTopWidth: 1, borderTopColor: c.authBorder, backgroundColor: c.authBg,
    },
    submitBtn: {
      backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 16, alignItems: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    submitBtnDisabled: { opacity: 0.4 },
    submitBtnText: { fontSize: 16, fontWeight: '700', color: c.black },
  });
}
