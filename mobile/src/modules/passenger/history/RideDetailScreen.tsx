import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Image, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  Star, RotateCcw, Heart, FileDown, MessageSquareWarning, Hash, CreditCard, Tag, CalendarClock, Gauge, Clock,
} from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, ServiceIcon } from '@shared/components';
import { Routes } from '@navigation/routes';
import { historyService } from './history.service';
import RouteMiniMap from './RouteMiniMap';
import { rideRequestService, RidePassengerViewDto } from '../services/ride-request.service';
import { ratingsService } from '../services/ratings.service';
import { RideRequestPrefillParams } from '../rides/RideRequestScreen';

const STATUS_LABEL: Record<string, string> = {
  SOLICITADA: 'Solicitada', AGUARDANDO_PAGAMENTO: 'Aguardando pagamento', BUSCANDO_MOTORISTA: 'Buscando motorista', MOTORISTA_ACEITO: 'Motorista a caminho',
  MOTORISTA_A_CAMINHO: 'Motorista a caminho', MOTORISTA_CHEGOU: 'Motorista chegou', EM_ANDAMENTO: 'Em andamento',
  FINALIZADA: 'Concluída', CANCELADA: 'Cancelada',
};
const PAGAMENTO_LABEL: Record<string, string> = {
  PIX: 'Pix', CARTAO_CREDITO: 'Cartão de crédito', CARTAO_DEBITO: 'Cartão de débito',
  CARTEIRA_DIGITAL: 'Carteira digital', DINHEIRO: 'Dinheiro',
};

const fmtMoeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDataCompleta = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—');
const fmtHora = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—');

export default function RideDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const rideId: string = route.params?.id;
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;

  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [corrida, setCorrida] = useState<any | null>(null);
  const [motoristaInfo, setMotoristaInfo] = useState<RidePassengerViewDto | null>(null);
  const [jaAvaliei, setJaAvaliei] = useState(true);

  const [avaliando, setAvaliando] = useState(false);
  const [nota, setNota] = useState(5);
  const [comentario, setComentario] = useState('');
  const [enviandoAvaliacao, setEnviandoAvaliacao] = useState(false);

  const [salvandoTrajeto, setSalvandoTrajeto] = useState(false);
  const [trajetoSalvo, setTrajetoSalvo] = useState(false);
  const [gerandoComprovante, setGerandoComprovante] = useState(false);

  const load = useCallback(async () => {
    try {
      const detalhe = await historyService.getDetalhe(rideId);
      setCorrida(detalhe);

      const tasks: Promise<any>[] = [];
      if (detalhe.motoristaId) {
        tasks.push(rideRequestService.getMotoristaDaCorrida(rideId).then(setMotoristaInfo).catch(() => setMotoristaInfo(null)));
      } else {
        setMotoristaInfo(null);
      }
      if (detalhe.status === 'FINALIZADA' && detalhe.motoristaId) {
        tasks.push(ratingsService.jaAvaliei(rideId).then(setJaAvaliei).catch(() => setJaAvaliei(true)));
      } else {
        setJaAvaliei(true);
      }
      await Promise.all(tasks);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [rideId]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const handleEnviarAvaliacao = async () => {
    setEnviandoAvaliacao(true);
    try {
      await ratingsService.avaliarMotorista(rideId, nota, comentario.trim() || undefined);
      setJaAvaliei(true);
      setAvaliando(false);
    } catch (err: any) {
      Alert.alert('Avaliação', err?.response?.data?.message ?? 'Não foi possível registrar sua avaliação agora.');
    } finally {
      setEnviandoAvaliacao(false);
    }
  };

  const handleReportarProblema = () => {
    if (!corrida) return;
    navigation.navigate(Routes.PASSENGER_COMPLAINTS, {
      // A reclamação agora liga de verdade à corrida (relacionadoTipo=CORRIDA
      // no backend) em vez de só citar no texto — ver Etapa 2 (Corrida
      // Relacionada) da tela.
      prefillCorridaId: rideId,
      prefillDescricao: `Referente à corrida de ${fmtDataCompleta(corrida.createdAt)} (${corrida.origemEndereco} → ${corrida.destinoEndereco}): `,
    });
  };

  const handleSolicitarNovamente = () => {
    if (!corrida) return;
    const prefill: RideRequestPrefillParams = {
      prefillOrigin: corrida.origemLat != null ? { address: corrida.origemEndereco, lat: Number(corrida.origemLat), lng: Number(corrida.origemLng) } : undefined,
      prefillDestination: corrida.destinoLat != null ? { address: corrida.destinoEndereco, lat: Number(corrida.destinoLat), lng: Number(corrida.destinoLng) } : undefined,
      prefillStops: (corrida.paradas ?? []).filter((p: any) => p.lat != null && p.lng != null).map((p: any) => ({ address: p.endereco, lat: p.lat, lng: p.lng })),
      prefillCategoriaId: corrida.categoriaId ?? undefined,
    };
    if (!prefill.prefillDestination) {
      Alert.alert('Solicitar novamente', 'Esta corrida não tem coordenadas de destino salvas para repetir automaticamente.');
      return;
    }
    navigation.navigate(Routes.PASSENGER_RIDE_REQUEST, prefill);
  };

  const handleSalvarTrajeto = async () => {
    if (!corrida || corrida.destinoLat == null) return;
    setSalvandoTrajeto(true);
    try {
      await rideRequestService.saveFavoritePlace({
        tipo: 'OUTRO',
        label: corrida.destinoEndereco.split(',')[0].slice(0, 40),
        address: corrida.destinoEndereco,
        lat: Number(corrida.destinoLat),
        lng: Number(corrida.destinoLng),
      });
      setTrajetoSalvo(true);
    } catch (err: any) {
      Alert.alert('Salvar trajeto', err?.response?.data?.message ?? 'Não foi possível salvar esse trajeto agora.');
    } finally {
      setSalvandoTrajeto(false);
    }
  };

  const handleBaixarComprovante = async () => {
    if (!corrida) return;
    setGerandoComprovante(true);
    try {
      const html = buildReceiptHtml(corrida, motoristaInfo, rideId);
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Comprovante da corrida' });
      }
    } catch {
      Alert.alert('Comprovante', 'Não foi possível gerar o comprovante agora.');
    } finally {
      setGerandoComprovante(false);
    }
  };

  if (loading) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  if (failed || !corrida) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <ScreenHeader title="Detalhes da Corrida" onBack={() => navigation.goBack()} />
          <View style={s.centerBox}>
            <Text style={s.stateTitle}>Não foi possível carregar essa corrida</Text>
            <TouchableOpacity style={s.retryBtn} onPress={() => { setLoading(true); load().finally(() => setLoading(false)); }} activeOpacity={0.85}>
              <Text style={s.retryBtnText}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  const cancelada = corrida.status === 'CANCELADA';
  const finalizada = corrida.status === 'FINALIZADA';
  const statusColor = cancelada ? colors.error : finalizada ? colors.success : colors.turquoise;
  const dataReferencia = corrida.finalizadoAt ?? corrida.canceladoAt ?? corrida.createdAt;
  const categoriaNome = motoristaInfo?.categoria?.name ?? 'Não especificada';
  const servicos = motoristaInfo?.servicos ?? [];

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader title="Detalhes da Corrida" subtitle={`#${rideId.slice(0, 8).toUpperCase()}`} onBack={() => navigation.goBack()} />

          <View style={s.statusRow}>
            <View style={[s.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[s.statusText, { color: statusColor }]}>{STATUS_LABEL[corrida.status] ?? corrida.status}</Text>
          </View>

          {/* Rota */}
          <View style={s.card}>
            <View style={s.routeRow}>
              <View style={s.dotBlue} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={s.routeLabel}>Origem</Text>
                <Text style={s.routeValue}>{corrida.origemEndereco}</Text>
              </View>
            </View>
            {(corrida.paradas ?? []).map((p: any, i: number) => (
              <React.Fragment key={i}>
                <View style={s.routeConnector} />
                <View style={s.routeRow}>
                  <View style={s.dotStop} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={s.routeLabel}>Parada {i + 1}</Text>
                    <Text style={s.routeValue}>{p.endereco}</Text>
                  </View>
                </View>
              </React.Fragment>
            ))}
            <View style={s.routeConnector} />
            <View style={s.routeRow}>
              <View style={s.dotTurq} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={s.routeLabel}>Destino</Text>
                <Text style={s.routeValue}>{corrida.destinoEndereco}</Text>
              </View>
            </View>

            <View style={{ marginTop: 14 }}>
              <RouteMiniMap
                origemLat={corrida.origemLat != null ? Number(corrida.origemLat) : null}
                origemLng={corrida.origemLng != null ? Number(corrida.origemLng) : null}
                destinoLat={corrida.destinoLat != null ? Number(corrida.destinoLat) : null}
                destinoLng={corrida.destinoLng != null ? Number(corrida.destinoLng) : null}
              />
            </View>
          </View>

          {/* Informações */}
          <View style={s.card}>
            <Text style={s.cardTitle}>Informações</Text>
            <View style={s.detailGrid}>
              <DetailItem icon={CalendarClock} label="Data" value={fmtDataCompleta(dataReferencia)} colors={colors} textColor={textColor} />
              <DetailItem icon={Clock} label="Hora" value={fmtHora(dataReferencia)} colors={colors} textColor={textColor} />
              <DetailItem icon={Gauge} label="Distância" value={corrida.distanciaKm != null ? `${Number(corrida.distanciaKm).toFixed(1)} km` : '—'} colors={colors} textColor={textColor} />
              <DetailItem icon={Clock} label="Duração" value={corrida.duracaoMinutos != null ? `${corrida.duracaoMinutos} min` : '—'} colors={colors} textColor={textColor} />
              <DetailItem icon={Tag} label="Categoria" value={categoriaNome} colors={colors} textColor={textColor} />
              <DetailItem icon={CreditCard} label="Pagamento" value={corrida.pagamentoMetodo ? (PAGAMENTO_LABEL[corrida.pagamentoMetodo] ?? corrida.pagamentoMetodo) : '—'} colors={colors} textColor={textColor} />
              <DetailItem icon={Hash} label="Código" value={rideId.slice(0, 8).toUpperCase()} colors={colors} textColor={textColor} />
              {!!corrida.cupomCodigo && <DetailItem icon={Tag} label="Cupom" value={corrida.cupomCodigo} colors={colors} textColor={textColor} />}
            </View>

            {servicos.length > 0 && (
              <View style={s.serviceListWrap}>
                {servicos.map((svc: any) => (
                  <View key={svc.id} style={s.serviceListItem}>
                    <ServiceIcon name={svc.icone} size={14} color={colors.avatarPurple} />
                    <Text style={s.serviceListText}>{svc.nome}</Text>
                  </View>
                ))}
              </View>
            )}

            {cancelada && corrida.cancelamentoDescricao && (
              <Text style={s.cancelText}><Text style={s.cancelTextTitle}>Motivo do cancelamento: </Text>{corrida.cancelamentoDescricao}</Text>
            )}
          </View>

          {/* Financeiro */}
          {finalizada && (
            <View style={s.card}>
              <Text style={s.cardTitle}>Valor</Text>
              <View style={s.fareRow}>
                <Text style={s.fareLabel}>Total pago</Text>
                <Text style={s.fareValue}>{fmtMoeda(Number(corrida.valorTotal ?? 0))}</Text>
              </View>
            </View>
          )}

          {/* Motorista */}
          {motoristaInfo && (
            <View style={s.card}>
              <Text style={s.cardTitle}>Motorista</Text>
              <View style={s.driverRow}>
                {motoristaInfo.motorista.fotoUrl ? (
                  <Image source={{ uri: motoristaInfo.motorista.fotoUrl }} style={s.driverAvatarImg} />
                ) : (
                  <View style={s.driverAvatar}><Text style={s.driverAvatarText}>{motoristaInfo.motorista.name.charAt(0)}</Text></View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={s.driverName}>{motoristaInfo.motorista.name}</Text>
                  <View style={s.driverRatingRow}>
                    <Star size={11} color={colors.starGold} fill={colors.starGold} />
                    <Text style={s.driverRating}> {Number(motoristaInfo.motorista.rating).toFixed(1)}</Text>
                  </View>
                </View>
              </View>
              {motoristaInfo.veiculo && (
                <Text style={s.vehicleText}>
                  {motoristaInfo.veiculo.marca} {motoristaInfo.veiculo.modelo} · {motoristaInfo.veiculo.cor} · {motoristaInfo.veiculo.placa}
                </Text>
              )}
            </View>
          )}

          {/* Avaliar viagem */}
          {finalizada && motoristaInfo && !jaAvaliei && (
            <View style={s.card}>
              {!avaliando ? (
                <TouchableOpacity style={s.actionRow} onPress={() => setAvaliando(true)} activeOpacity={0.75}>
                  <Star size={18} color={colors.turquoise} />
                  <Text style={s.actionText}>Avaliar viagem</Text>
                </TouchableOpacity>
              ) : (
                <View>
                  <Text style={s.cardTitle}>Avaliar viagem</Text>
                  <View style={s.starsRow}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <TouchableOpacity key={n} onPress={() => setNota(n)} activeOpacity={0.7}>
                        <Star size={32} color={n <= nota ? colors.starGold : colors.authBorder} fill={n <= nota ? colors.starGold : 'transparent'} />
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    style={s.commentInput}
                    placeholder="Comentário (opcional)"
                    placeholderTextColor={colors.authPlaceholder}
                    value={comentario}
                    onChangeText={setComentario}
                    multiline
                  />
                  <TouchableOpacity
                    style={[s.primaryBtn, enviandoAvaliacao && s.btnDisabled]}
                    onPress={handleEnviarAvaliacao}
                    disabled={enviandoAvaliacao}
                    activeOpacity={0.85}
                  >
                    {enviandoAvaliacao ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Enviar avaliação</Text>}
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {/* Ações */}
          <View style={s.actionsGrid}>
            <TouchableOpacity style={s.actionCard} onPress={handleSolicitarNovamente} activeOpacity={0.8}>
              <RotateCcw size={18} color={colors.turquoise} />
              <Text style={s.actionCardText}>Solicitar novamente</Text>
            </TouchableOpacity>

            <TouchableOpacity style={s.actionCard} onPress={handleSalvarTrajeto} disabled={salvandoTrajeto || trajetoSalvo} activeOpacity={0.8}>
              {salvandoTrajeto ? <ActivityIndicator size="small" color={colors.turquoise} /> : <Heart size={18} color={trajetoSalvo ? colors.success : colors.turquoise} fill={trajetoSalvo ? colors.success : 'transparent'} />}
              <Text style={s.actionCardText}>{trajetoSalvo ? 'Trajeto salvo' : 'Salvar trajeto'}</Text>
            </TouchableOpacity>

            {finalizada && (
              <TouchableOpacity style={s.actionCard} onPress={handleBaixarComprovante} disabled={gerandoComprovante} activeOpacity={0.8}>
                {gerandoComprovante ? <ActivityIndicator size="small" color={colors.turquoise} /> : <FileDown size={18} color={colors.turquoise} />}
                <Text style={s.actionCardText}>Baixar comprovante</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={s.actionCard} onPress={handleReportarProblema} activeOpacity={0.8}>
              <MessageSquareWarning size={18} color={colors.error} />
              <Text style={[s.actionCardText, { color: colors.error }]}>Reportar problema</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function DetailItem({ icon: Icon, label, value, colors, textColor }: { icon: any; label: string; value: string; colors: ThemeColors; textColor?: string }) {
  return (
    <View style={{ width: '50%', flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
      <Icon size={13} color={colors.authTextSecondary} style={{ marginRight: 7 }} />
      <Text style={{ fontSize: 12, color: colors.authTextSecondary }}>{label}: </Text>
      <Text style={{ fontSize: 12, fontWeight: '600', color: textColor ?? colors.text, flex: 1 }} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function buildReceiptHtml(corrida: any, motoristaInfo: RidePassengerViewDto | null, rideId: string): string {
  const dataReferencia = corrida.finalizadoAt ?? corrida.createdAt;
  return `
    <html>
      <head><meta charset="utf-8" /></head>
      <body style="font-family: -apple-system, Helvetica, Arial, sans-serif; padding: 32px; color: #1a1a1a;">
        <h1 style="font-size: 20px; margin-bottom: 4px;">Comprovante de Corrida — TechDriver</h1>
        <p style="color: #666; font-size: 12px; margin-top: 0;">Código: #${rideId.slice(0, 8).toUpperCase()} · ${fmtDataCompleta(dataReferencia)} às ${fmtHora(dataReferencia)}</p>
        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;" />
        <p><strong>Origem:</strong> ${corrida.origemEndereco}</p>
        <p><strong>Destino:</strong> ${corrida.destinoEndereco}</p>
        <p><strong>Distância:</strong> ${corrida.distanciaKm != null ? `${Number(corrida.distanciaKm).toFixed(1)} km` : '—'} &nbsp; <strong>Duração:</strong> ${corrida.duracaoMinutos != null ? `${corrida.duracaoMinutos} min` : '—'}</p>
        ${motoristaInfo ? `<p><strong>Motorista:</strong> ${motoristaInfo.motorista.name} ${motoristaInfo.veiculo ? `— ${motoristaInfo.veiculo.marca} ${motoristaInfo.veiculo.modelo} (${motoristaInfo.veiculo.placa})` : ''}</p>` : ''}
        <p><strong>Forma de pagamento:</strong> ${corrida.pagamentoMetodo ? (PAGAMENTO_LABEL[corrida.pagamentoMetodo] ?? corrida.pagamentoMetodo) : '—'}</p>
        ${corrida.cupomCodigo ? `<p><strong>Cupom utilizado:</strong> ${corrida.cupomCodigo}</p>` : ''}
        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;" />
        <h2 style="font-size: 24px; margin: 0;">${fmtMoeda(Number(corrida.valorTotal ?? 0))}</h2>
        <p style="color: #999; font-size: 11px; margin-top: 24px;">Documento gerado pelo aplicativo TechDriver — não é nota fiscal.</p>
      </body>
    </html>
  `;
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 16, textAlign: 'center' },
    retryBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 11 },
    retryBtnText: { fontSize: 13, fontWeight: '700', color: c.black },

    statusRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
    statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
    statusText: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },

    card: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 16,
    },
    cardTitle: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 14 },

    routeRow: { flexDirection: 'row', alignItems: 'flex-start' },
    routeConnector: { width: 1.5, height: 14, backgroundColor: c.authBorder, marginLeft: 4.75, marginVertical: 3 },
    dotBlue: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.pinOrigin, flexShrink: 0, marginTop: 3 },
    dotStop: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.authTextSecondary, flexShrink: 0, marginTop: 3 },
    dotTurq: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.turquoise, flexShrink: 0, marginTop: 3 },
    routeLabel: { fontSize: 10, color: c.authPlaceholder, marginBottom: 2 },
    routeValue: { fontSize: 13, fontWeight: '600', color: textColor },

    detailGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
    serviceListWrap: { gap: 8, marginTop: 4, borderTopWidth: 1, borderTopColor: c.authBorder, paddingTop: 12 },
    serviceListItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    serviceListText: { fontSize: 12.5, color: textColor },

    cancelText: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18, marginTop: 10 },
    cancelTextTitle: { fontWeight: '700', color: c.error },

    fareRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    fareLabel: { fontSize: 14, color: c.authTextSecondary },
    fareValue: { fontSize: 24, fontWeight: '800', color: accentText },

    driverRow: { flexDirection: 'row', alignItems: 'center' },
    driverAvatar: {
      width: 48, height: 48, borderRadius: 24, backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center', marginRight: 12, flexShrink: 0,
    },
    driverAvatarImg: { width: 48, height: 48, borderRadius: 24, marginRight: 12, flexShrink: 0, backgroundColor: c.authBg },
    driverAvatarText: { fontSize: 19, fontWeight: '700', color: c.black },
    driverName: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 4 },
    driverRatingRow: { flexDirection: 'row', alignItems: 'center' },
    driverRating: { fontSize: 12, color: c.authTextSecondary },
    vehicleText: { fontSize: 12.5, color: c.authTextSecondary, marginTop: 12 },

    actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    actionText: { fontSize: 14, fontWeight: '700', color: accentText },

    starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 14 },
    commentInput: {
      backgroundColor: c.authBg, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      padding: 12, color: textColor, fontSize: 13, minHeight: 64, textAlignVertical: 'top', marginBottom: 14,
    },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
    btnDisabled: { opacity: 0.6 },
    primaryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },

    actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
    actionCard: {
      width: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: c.authSurface + 'CC', borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 14, paddingHorizontal: 14,
    },
    actionCardText: { fontSize: 12.5, fontWeight: '700', color: textColor, flexShrink: 1 },
  });
}
