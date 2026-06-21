import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Modal, Animated,
  SafeAreaView, Platform, Alert,
} from 'react-native';
import { COLORS } from '../../../core/theme/colors';
import { useAuth } from '../../../core/auth/AuthContext';
import { api } from '../../../core/api/axios';
import { socketService, RideSolicitadaPayload } from '../../../core/socket/socketService';

interface GanhosHoje {
  total: number;
  corridas: number;
  avaliacao: number | null;
}

export function MotoristaHomeScreen() {
  const { usuario } = useAuth();
  const [online, setOnline] = useState(false);
  const [pedido, setPedido] = useState<RideSolicitadaPayload | null>(null);
  const [ganhos, setGanhos] = useState<GanhosHoje>({ total: 0, corridas: 0, avaliacao: null });
  const [alterandoStatus, setAlterandoStatus] = useState(false);
  const pulsoAnim = useRef(new Animated.Value(1)).current;
  const motoristaId = usuario?.id;

  const primeiroNome = usuario?.nome.split(' ')[0] ?? 'Motorista';

  useEffect(() => {
    if (!online) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulsoAnim, { toValue: 1.15, duration: 800, useNativeDriver: true }),
        Animated.timing(pulsoAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [online, pulsoAnim]);

  const carregarGanhos = useCallback(async () => {
    try {
      const { data } = await api.get('/motoristas/stats');
      const stats = data?.data ?? data;
      setGanhos({
        total: stats?.ganhosHoje ?? 0,
        corridas: stats?.corridasHoje ?? 0,
        avaliacao: stats?.avaliacaoMedia ?? null,
      });
    } catch { /* mantém zeros */ }
  }, []);

  useEffect(() => {
    carregarGanhos();
  }, [carregarGanhos]);

  useEffect(() => {
    if (!online || !motoristaId) return;

    socketService.on<RideSolicitadaPayload>('ride.requested', (payload) => {
      setPedido(payload);
    });

    return () => {
      socketService.off('ride.requested');
    };
  }, [online, motoristaId]);

  const toggleOnline = async () => {
    if (!motoristaId) return;
    setAlterandoStatus(true);
    const novoStatus = !online;
    try {
      await api.post(`/motoristas/${motoristaId}/status`, {
        status: novoStatus ? 'ONLINE' : 'OFFLINE',
      });
      setOnline(novoStatus);

      if (novoStatus) {
        await socketService.connect();
        socketService.driverOnline(motoristaId);
      } else {
        socketService.driverOffline(motoristaId);
        setPedido(null);
      }
    } catch (e: any) {
      Alert.alert('Erro', e?.response?.data?.message ?? 'Não foi possível alterar o status.');
    } finally {
      setAlterandoStatus(false);
    }
  };

  const aceitarCorrida = async () => {
    if (!pedido) return;
    try {
      await api.patch(`/corridas/${pedido.id}/aceitar`);
      setPedido(null);
      carregarGanhos();
    } catch (e: any) {
      Alert.alert('Erro', e?.response?.data?.message ?? 'Não foi possível aceitar a corrida.');
      setPedido(null);
    }
  };

  const recusarCorrida = () => {
    setPedido(null);
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.ola}>Olá, {primeiroNome} 🚗</Text>
          <Text style={[styles.status, online ? styles.statusOn : styles.statusOff]}>
            {online ? '● Online — recebendo corridas' : '● Offline'}
          </Text>
        </View>
        <View style={[styles.avatarCircle, online && { backgroundColor: COLORS.DRIVER_ONLINE }]}>
          <Text style={styles.avatarLetra}>{primeiroNome[0]?.toUpperCase()}</Text>
        </View>
      </View>

      {/* Mapa placeholder */}
      <View style={styles.mapa}>
        <Text style={styles.mapaEmoji}>🗺️</Text>
        <Text style={styles.mapaTxt}>Mapa disponível no dispositivo</Text>
        {online && <Text style={styles.mapaSubtxt}>Aguardando corridas em {usuario?.cidadeNome}...</Text>}
      </View>

      {/* Painel inferior */}
      <View style={styles.painel}>
        {/* Stats do dia */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statVal}>R$ {ganhos.total.toFixed(2)}</Text>
            <Text style={styles.statLabel}>Hoje</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statVal}>{ganhos.corridas}</Text>
            <Text style={styles.statLabel}>Corridas</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statVal}>{ganhos.avaliacao != null ? ganhos.avaliacao.toFixed(1) : '—'}</Text>
            <Text style={styles.statLabel}>Avaliação</Text>
          </View>
        </View>

        {/* Botão ON/OFF */}
        <View style={styles.toggleArea}>
          {online && (
            <Animated.View style={[styles.pulsoRing, { transform: [{ scale: pulsoAnim }] }]} />
          )}
          <TouchableOpacity
            style={[styles.toggleBtn, online ? styles.toggleBtnOn : styles.toggleBtnOff]}
            onPress={toggleOnline}
            activeOpacity={0.85}
            disabled={alterandoStatus}
          >
            <Text style={styles.toggleBtnTxt}>
              {alterandoStatus ? 'Aguarde...' : online ? 'Ficar Offline' : 'Ficar Online'}
            </Text>
            <Text style={styles.toggleBtnSub}>
              {online ? 'Parar de receber corridas' : 'Começar a receber corridas'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Modal de pedido de corrida */}
      <Modal visible={!!pedido} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitulo}>Nova corrida!</Text>
            <Text style={styles.modalPassageiro}>👤 {pedido?.passageiroNome}</Text>

            <View style={styles.rota}>
              <View style={styles.rotaItem}>
                <Text style={styles.rotaDot}>🟢</Text>
                <View>
                  <Text style={styles.rotaLabel}>Origem</Text>
                  <Text style={styles.rotaEndereco}>{pedido?.origem}</Text>
                </View>
              </View>
              <View style={styles.rotaItem}>
                <Text style={styles.rotaDot}>🔴</Text>
                <View>
                  <Text style={styles.rotaLabel}>Destino</Text>
                  <Text style={styles.rotaEndereco}>{pedido?.destino}</Text>
                </View>
              </View>
            </View>

            <View style={styles.infoRow}>
              <View style={styles.infoItem}>
                <Text style={styles.infoVal}>{pedido?.distanciaKm} km</Text>
                <Text style={styles.infoLabel}>Distância</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoVal}>{pedido?.tempoMin} min</Text>
                <Text style={styles.infoLabel}>Tempo est.</Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={[styles.infoVal, { color: COLORS.SUCCESS }]}>
                  R$ {pedido?.valor.toFixed(2)}
                </Text>
                <Text style={styles.infoLabel}>Valor</Text>
              </View>
            </View>

            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.btnRecusar} onPress={recusarCorrida} activeOpacity={0.8}>
                <Text style={styles.btnRecusarTxt}>Recusar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnAceitar} onPress={aceitarCorrida} activeOpacity={0.8}>
                <Text style={styles.btnAceitarTxt}>Aceitar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.BACKGROUND },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: Platform.OS === 'android' ? 20 : 12, paddingBottom: 12,
  },
  ola: { fontSize: 20, fontWeight: '800', color: COLORS.DARK },
  status: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  statusOn: { color: COLORS.DRIVER_ONLINE },
  statusOff: { color: COLORS.TEXT_SECONDARY },
  avatarCircle: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.PRIMARY,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarLetra: { fontSize: 18, fontWeight: '800', color: COLORS.WHITE },

  mapa: {
    flex: 1, margin: 20, backgroundColor: '#EDE9FF', borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  mapaEmoji: { fontSize: 48 },
  mapaTxt: { fontSize: 14, color: COLORS.TEXT_SECONDARY },
  mapaSubtxt: { fontSize: 13, color: COLORS.PRIMARY, fontWeight: '600' },

  painel: {
    backgroundColor: COLORS.WHITE, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: Platform.OS === 'ios' ? 8 : 16,
    shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: -4 }, elevation: 8,
  },

  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  statCard: {
    flex: 1, backgroundColor: COLORS.BACKGROUND, borderRadius: 12, padding: 12, alignItems: 'center',
    borderWidth: 1, borderColor: COLORS.BORDER,
  },
  statVal: { fontSize: 16, fontWeight: '800', color: COLORS.DARK },
  statLabel: { fontSize: 11, color: COLORS.TEXT_SECONDARY, marginTop: 2 },

  toggleArea: { alignItems: 'center', position: 'relative' },
  pulsoRing: {
    position: 'absolute', top: 0, left: '50%', marginLeft: -80,
    width: 160, height: 56, borderRadius: 16, backgroundColor: COLORS.PRIMARY + '30',
  },
  toggleBtn: {
    width: '100%', borderRadius: 16, paddingVertical: 16, alignItems: 'center',
    shadowColor: COLORS.PRIMARY, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4,
  },
  toggleBtnOn: { backgroundColor: COLORS.DRIVER_ONLINE },
  toggleBtnOff: { backgroundColor: COLORS.PRIMARY },
  toggleBtnTxt: { color: COLORS.WHITE, fontSize: 17, fontWeight: '800' },
  toggleBtnSub: { color: COLORS.WHITE + 'CC', fontSize: 12, marginTop: 2 },

  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalCard: {
    backgroundColor: COLORS.WHITE, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 36,
  },
  modalHandle: { width: 40, height: 4, backgroundColor: COLORS.BORDER, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  modalTitulo: { fontSize: 20, fontWeight: '800', color: COLORS.DARK, textAlign: 'center', marginBottom: 4 },
  modalPassageiro: { fontSize: 15, color: COLORS.TEXT_SECONDARY, textAlign: 'center', marginBottom: 16 },

  rota: { backgroundColor: COLORS.BACKGROUND, borderRadius: 14, padding: 16, marginBottom: 16, gap: 12 },
  rotaItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rotaDot: { fontSize: 16, marginTop: 2 },
  rotaLabel: { fontSize: 11, color: COLORS.TEXT_SECONDARY, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  rotaEndereco: { fontSize: 14, color: COLORS.TEXT, fontWeight: '600', marginTop: 2 },

  infoRow: { flexDirection: 'row', marginBottom: 20, gap: 12 },
  infoItem: {
    flex: 1, backgroundColor: COLORS.BACKGROUND, borderRadius: 12, padding: 12, alignItems: 'center',
  },
  infoVal: { fontSize: 15, fontWeight: '800', color: COLORS.DARK },
  infoLabel: { fontSize: 11, color: COLORS.TEXT_SECONDARY, marginTop: 2 },

  modalBtns: { flexDirection: 'row', gap: 12 },
  btnRecusar: {
    flex: 1, borderWidth: 1.5, borderColor: COLORS.BORDER, borderRadius: 14,
    paddingVertical: 14, alignItems: 'center',
  },
  btnRecusarTxt: { fontSize: 15, fontWeight: '700', color: COLORS.TEXT_SECONDARY },
  btnAceitar: {
    flex: 2, backgroundColor: COLORS.PRIMARY, borderRadius: 14, paddingVertical: 14, alignItems: 'center',
  },
  btnAceitarTxt: { fontSize: 15, fontWeight: '700', color: COLORS.WHITE },
});
