import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Share, Linking, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Siren, Phone, MessageCircle, MapPin, FileWarning, Clock, Users, ShieldCheck } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import ScreenModal from '@shared/components/Modal/Modal';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';
import { Routes } from '@navigation/routes';
import { driverLocationService } from '@modules/driver/services/driverLocation.service';
import { useAuth } from '@core/auth/AuthContext';
import {
  createSosService, PanicEvent, SosConfig, EmergencyContact, SecurityTip,
} from './sos.service';

type LatLng = { latitude: number; longitude: number };

// PanicEvent.lat/lng vêm do backend como STRING (coluna `decimal` do Postgres
// sem transformer numérico — ver security-panic-event.entity.ts). Passar
// `{ latitude: "-23.5" }` direto pro <MapView>/<Marker> do react-native-maps
// fazia o lado nativo montar um LatLngBounds com NaN e derrubar o app inteiro
// ("southern latitude exceeds northern latitude (NaN > NaN)") — era isto que
// impedia a tela SOS de abrir quando havia um acionamento ativo. Só devolve
// um par quando os dois lados são números finitos de verdade.
function toLatLng(lat: unknown, lng: unknown): LatLng | null {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

export default function SOSScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { user } = useAuth();
  const isDriver = user?.role === 'driver';
  const sosService = useMemo(() => createSosService(isDriver ? 'motoristas' : 'passengers'), [isDriver]);
  const contactsRoute = isDriver ? Routes.DRIVER_SOS_CONTACTS : Routes.PASSENGER_SOS_CONTACTS;
  const reportRoute = isDriver ? Routes.DRIVER_SOS_REPORT : Routes.PASSENGER_SOS_REPORT;
  const historyRoute = isDriver ? Routes.DRIVER_SOS_HISTORY : Routes.PASSENGER_SOS_HISTORY;

  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [ativo, setAtivo] = useState<PanicEvent | null>(null);
  const [config, setConfig] = useState<SosConfig | null>(null);
  const [contatos, setContatos] = useState<EmergencyContact[]>([]);
  const [dicas, setDicas] = useState<SecurityTip[]>([]);
  const [posicaoAtiva, setPosicaoAtiva] = useState<LatLng | null>(null);

  const [confirmVisible, setConfirmVisible] = useState(false);
  const [acionando, setAcionando] = useState(false);

  const watchSub = useRef<{ remove: () => void } | null>(null);

  // config() é o único dado essencial pra tela abrir (telefone/whatsapp da
  // Central); os outros três são complementares. Um erro em qualquer um não
  // pode deixar a tela presa no spinner nem estourar um erro não tratado —
  // antes, sem try/catch, uma falha de rede aqui virava unhandled rejection.
  const load = useCallback(async () => {
    try {
      const [a, cfg, c, d] = await Promise.all([
        sosService.active(), sosService.config(), sosService.listContacts(), sosService.securityTips(),
      ]);
      setAtivo(a);
      setConfig(cfg);
      setContatos(c);
      setDicas(d);
      const pos = a ? toLatLng(a.lat, a.lng) : null;
      if (pos) setPosicaoAtiva(pos);
      setErro(null);
    } catch {
      setErro('Não foi possível carregar a Central SOS agora. Verifique sua conexão e tente novamente.');
    }
  }, [sosService]);

  // Um único ponto de carga, rodando a cada foco (volta de "Gerenciar
  // contatos", "Registrar ocorrência" etc. reflete na hora). O callback do
  // useFocusEffect devolve uma função de limpeza — nunca a Promise de load().
  useFocusEffect(
    useCallback(() => {
      let ativa = true;
      load().finally(() => { if (ativa) setLoading(false); });
      return () => { ativa = false; };
    }, [load]),
  );

  // BR-SOS-012: localização contínua enquanto o SOS estiver ativo.
  useEffect(() => {
    if (!ativo || ativo.status === 'ENCERRADO') {
      watchSub.current?.remove();
      watchSub.current = null;
      return undefined;
    }
    let cancelled = false;
    (async () => {
      const granted = await driverLocationService.requestPermission();
      if (!granted || cancelled) return;
      watchSub.current = await driverLocationService.watchPosition((coords) => {
        const pos = toLatLng(coords.latitude, coords.longitude);
        if (pos) {
          setPosicaoAtiva(pos);
          sosService.updateLocation(ativo.id, pos.latitude, pos.longitude).catch(() => {});
        }
      });
    })();
    return () => { cancelled = true; watchSub.current?.remove(); watchSub.current = null; };
  }, [ativo?.id, ativo?.status]);

  const acionarSOS = async () => {
    setConfirmVisible(false);
    setAcionando(true);
    try {
      const granted = await driverLocationService.requestPermission();
      if (!granted) {
        Alert.alert('Localização necessária', 'Ative a permissão de localização para acionar o SOS — a Central precisa saber onde você está.');
        return;
      }
      const coords = await driverLocationService.getCurrentPositionSafe();
      if (!coords) {
        Alert.alert('Não foi possível obter sua localização', 'Verifique se o GPS está ativado e tente novamente.');
        return;
      }
      const evento = await sosService.trigger(coords.latitude, coords.longitude);
      setAtivo(evento);
      const pos = toLatLng(coords.latitude, coords.longitude);
      if (pos) setPosicaoAtiva(pos);

      // Aciona o contato de emergência principal via WhatsApp (deep link real —
      // abre o WhatsApp com a mensagem pronta; quem acionou confirma o envio,
      // já que não existe integração de disparo automático de WhatsApp/SMS
      // configurada nesta instalação). Achado real: o texto estava fixo em
      // "pelo motorista" mesmo quando quem aciona é o passageiro — agora usa
      // o papel e o nome reais de quem está logado (mesma variável `isDriver`
      // já usada pro resto da tela).
      const principal = contatos[0];
      if (principal) {
        const papel = isDriver ? 'motorista' : 'passageiro';
        const texto = encodeURIComponent(
          `Emergência acionada pelo ${papel} ${user?.name ?? ''} da TechDriver.\nLocalização atual: https://maps.google.com/?q=${coords.latitude},${coords.longitude}`,
        );
        const numero = principal.telefone.replace(/\D/g, '');
        Linking.openURL(`whatsapp://send?phone=55${numero}&text=${texto}`).catch(() => {});
      }
    } catch (err: any) {
      Alert.alert('Não foi possível acionar o SOS', err?.response?.data?.message ?? 'Tente novamente ou ligue direto para a Central.');
    } finally {
      setAcionando(false);
    }
  };

  const compartilharLocalizacao = async () => {
    const coords = await driverLocationService.getCurrentPositionSafe();
    if (!coords) {
      Alert.alert('Não foi possível obter sua localização', 'Verifique se o GPS está ativado.');
      return;
    }
    await Share.share({
      message: `Minha localização atual: https://maps.google.com/?q=${coords.latitude},${coords.longitude}`,
      title: 'Minha localização — TechDriver',
    });
  };

  const ligarCentral = () => config?.telefoneCentral && Linking.openURL(`tel:${config.telefoneCentral.replace(/\D/g, '')}`);
  const whatsappCentral = () => config?.whatsappCentral && Linking.openURL(`whatsapp://send?phone=${config.whatsappCentral.replace(/\D/g, '')}`);

  if (loading) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  // Só bloqueia a tela inteira quando NADA essencial carregou; com dados
  // parciais a tela abre normalmente (SOS não pode depender de rede pra
  // aparecer).
  if (erro && !config && !ativo) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
            <ScreenHeader title="Central SOS" subtitle="Estamos prontos para ajudar você em situações de emergência." onBack={() => navigation.goBack()} />
            <View style={s.card}>
              <Siren size={18} color={colors.error} />
              <Text style={s.cardEmptyText}>{erro}</Text>
            </View>
            <TouchableOpacity
              style={s.secondaryBtn}
              onPress={() => { setLoading(true); load().finally(() => setLoading(false)); }}
              activeOpacity={0.85}
            >
              <Text style={s.secondaryBtnText}>Tentar novamente</Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  const sosAtivo = !!ativo && ativo.status !== 'ENCERRADO';

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader title="Central SOS" subtitle="Estamos prontos para ajudar você em situações de emergência." onBack={() => navigation.goBack()} />

          {sosAtivo && ativo ? (
            <View style={s.activeCard}>
              <View style={s.activeHeader}>
                <View style={s.activePulse}><Siren size={20} color={colors.error} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.activeTitle}>{ativo.status === 'RECONHECIDO' ? 'Central respondendo' : 'SOS acionado'}</Text>
                  <Text style={s.activeSubtitle}>{ativo.status === 'RECONHECIDO' ? 'Um operador já foi designado pro seu chamado.' : 'Sua emergência foi enviada — aguarde contato.'}</Text>
                </View>
              </View>
              {posicaoAtiva && (
                <View style={s.mapWrap}>
                  <MapView
                    provider={PROVIDER_GOOGLE}
                    style={{ flex: 1 }}
                    customMapStyle={DARK_MAP_STYLE}
                    region={{ ...posicaoAtiva, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
                    scrollEnabled={false}
                    zoomEnabled={false}
                    pointerEvents="none"
                  >
                    <Marker coordinate={posicaoAtiva} anchor={{ x: 0.5, y: 0.5 }}>
                      <View style={s.mapPin} />
                    </Marker>
                  </MapView>
                </View>
              )}
            </View>
          ) : (
            <TouchableOpacity style={s.sosBtn} onPress={() => setConfirmVisible(true)} activeOpacity={0.88} disabled={acionando}>
              {acionando ? <ActivityIndicator color={colors.white} /> : (
                <>
                  <View style={s.sosIconWrap}><Siren size={19} color={colors.error} /></View>
                  <Text style={s.sosBtnText}>Acionar SOS</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          <TouchableOpacity style={s.secondaryBtn} onPress={compartilharLocalizacao} activeOpacity={0.85}>
            <MapPin size={18} color={colors.turquoise} />
            <Text style={s.secondaryBtnText}>Compartilhar Minha Localização</Text>
          </TouchableOpacity>

          {(config?.telefoneCentral || config?.whatsappCentral) && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>Falar com a Central</Text>
              <View style={s.contactRow}>
                {config.telefoneCentral && (
                  <TouchableOpacity style={s.contactBtn} onPress={ligarCentral} activeOpacity={0.85}>
                    <Phone size={18} color={colors.turquoise} />
                    <Text style={s.contactBtnText}>Ligar</Text>
                  </TouchableOpacity>
                )}
                {config.whatsappCentral && (
                  <TouchableOpacity style={s.contactBtn} onPress={whatsappCentral} activeOpacity={0.85}>
                    <MessageCircle size={18} color={colors.turquoise} />
                    <Text style={s.contactBtnText}>WhatsApp</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          <View style={s.section}>
            <View style={s.sectionHeaderRow}>
              <Text style={s.sectionTitle}>Contatos de Emergência</Text>
              <TouchableOpacity onPress={() => navigation.navigate(contactsRoute)}>
                <Text style={s.linkText}>Gerenciar</Text>
              </TouchableOpacity>
            </View>
            {contatos.length === 0 ? (
              <TouchableOpacity style={s.card} onPress={() => navigation.navigate(contactsRoute)} activeOpacity={0.85}>
                <Users size={18} color={colors.authTextSecondary} />
                <Text style={s.cardEmptyText}>Nenhum contato cadastrado — toque para adicionar</Text>
              </TouchableOpacity>
            ) : (
              contatos.slice(0, 3).map((c) => (
                <View key={c.id} style={s.card}>
                  <Users size={16} color={colors.turquoise} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.cardTitle}>{c.nome}</Text>
                    <Text style={s.cardSubtitle}>{c.parentesco} · {c.telefone}</Text>
                  </View>
                </View>
              ))
            )}
          </View>

          <TouchableOpacity style={s.reportBtn} onPress={() => navigation.navigate(reportRoute)} activeOpacity={0.85}>
            <FileWarning size={18} color={colors.text} />
            <Text style={s.reportBtnText}>Registrar Ocorrência</Text>
          </TouchableOpacity>

          <View style={s.section}>
            <View style={s.sectionHeaderRow}>
              <Text style={s.sectionTitle}>Histórico SOS</Text>
              <TouchableOpacity onPress={() => navigation.navigate(historyRoute)}>
                <Text style={s.linkText}>Ver tudo</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={s.card} onPress={() => navigation.navigate(historyRoute)} activeOpacity={0.85}>
              <Clock size={16} color={colors.authTextSecondary} />
              <Text style={s.cardEmptyText}>Ver acionamentos e ocorrências anteriores</Text>
            </TouchableOpacity>
          </View>

          {dicas.length > 0 && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>Central de Segurança</Text>
              {dicas.map((d) => (
                <View key={d.id} style={s.card}>
                  <ShieldCheck size={16} color={colors.success} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.cardTitle}>{d.titulo}</Text>
                    <Text style={s.cardSubtitle} numberOfLines={2}>{d.conteudo}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          <View style={{ height: 24 }} />
        </ScrollView>

        <ScreenModal
          visible={confirmVisible}
          title="Acionar SOS"
          message="Deseja realmente acionar o protocolo de emergência? Sua localização será enviada imediatamente para a Central Operacional."
          onClose={() => setConfirmVisible(false)}
          onConfirm={acionarSOS}
          confirmLabel="Acionar SOS"
          cancelLabel="Cancelar"
        />
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },
    centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },

    sosBtn: {
      flexDirection: 'row', alignSelf: 'center', backgroundColor: c.authSurface + 'E6', borderRadius: 999,
      paddingVertical: 15, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', gap: 10,
      borderWidth: 1, borderColor: c.error + '66',
      shadowColor: c.authText, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 2,
    },
    sosIconWrap: {
      width: 32, height: 32, borderRadius: 999, backgroundColor: c.error + '18',
      alignItems: 'center', justifyContent: 'center',
    },
    sosBtnText: { fontSize: 15, fontWeight: '700', color: c.error },

    activeCard: {
      backgroundColor: c.authSurface + 'E6', borderWidth: 1, borderColor: c.error + '55',
      borderRadius: 20, padding: 16, gap: 14,
    },
    activeHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    activePulse: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.error + '22', alignItems: 'center', justifyContent: 'center' },
    activeTitle: { fontSize: 15, fontWeight: '800', color: textColor },
    activeSubtitle: { fontSize: 12, color: c.authTextSecondary, marginTop: 2 },
    mapWrap: { height: 160, borderRadius: 14, overflow: 'hidden' },
    mapPin: { width: 16, height: 16, borderRadius: 8, backgroundColor: c.error, borderWidth: 3, borderColor: '#fff' },

    secondaryBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      borderWidth: 1, borderColor: c.authBorder, backgroundColor: c.authSurface + 'CC',
      borderRadius: 14, paddingVertical: 14, marginTop: 14,
    },
    secondaryBtnText: { fontSize: 14, fontWeight: '700', color: accentText },

    section: { marginTop: 24 },
    sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10,
    },
    linkText: { fontSize: 12, fontWeight: '700', color: accentText },

    contactRow: { flexDirection: 'row', gap: 10 },
    contactBtn: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, paddingVertical: 14,
    },
    contactBtnText: { fontSize: 13, fontWeight: '700', color: textColor },

    card: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, padding: 14, marginBottom: 8,
    },
    cardTitle: { fontSize: 13, fontWeight: '700', color: textColor },
    cardSubtitle: { fontSize: 11, color: c.authTextSecondary, marginTop: 2 },
    cardEmptyText: { fontSize: 13, color: c.authTextSecondary, flex: 1 },

    reportBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, paddingVertical: 14, marginTop: 24,
    },
    reportBtnText: { fontSize: 14, fontWeight: '700', color: textColor },
  });
}
