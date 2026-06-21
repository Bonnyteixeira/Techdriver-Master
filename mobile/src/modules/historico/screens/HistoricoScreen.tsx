import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, ActivityIndicator,
  SafeAreaView, Platform, RefreshControl,
} from 'react-native';
import { COLORS } from '../../../core/theme/colors';
import { api } from '../../../core/api/axios';

interface Corrida {
  id: string;
  criadoEm: string;
  origem: string;
  destino: string;
  valorFinal: number;
  status: 'FINALIZADA' | 'CANCELADA' | string;
  avaliacao?: number;
}

function CorridaCard({ item }: { item: Corrida }) {
  const finalizada = item.status === 'FINALIZADA';
  const data = (() => {
    try { return new Date(item.criadoEm).toLocaleDateString('pt-BR'); } catch { return item.criadoEm; }
  })();

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.data}>{data}</Text>
        <View style={[styles.statusChip, finalizada ? styles.statusOk : styles.statusErr]}>
          <Text style={[styles.statusTxt, finalizada ? { color: COLORS.SUCCESS } : { color: COLORS.ERROR }]}>
            {finalizada ? 'Concluída' : 'Cancelada'}
          </Text>
        </View>
      </View>

      <View style={styles.rota}>
        <View style={styles.rotaItem}>
          <Text style={styles.rotaDot}>🟢</Text>
          <Text style={styles.rotaEndereco} numberOfLines={1}>{item.origem}</Text>
        </View>
        <View style={[styles.rotaItem, { marginTop: 6 }]}>
          <Text style={styles.rotaDot}>🔴</Text>
          <Text style={styles.rotaEndereco} numberOfLines={1}>{item.destino}</Text>
        </View>
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.valor}>R$ {(item.valorFinal ?? 0).toFixed(2)}</Text>
        {item.avaliacao != null && (
          <View style={styles.avRow}>
            {[1, 2, 3, 4, 5].map(i => (
              <Text key={i} style={[styles.estrela, i <= item.avaliacao! && { color: COLORS.WARNING }]}>★</Text>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

export function HistoricoScreen() {
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [recarregando, setRecarregando] = useState(false);

  const carregarCorridas = useCallback(async () => {
    try {
      const { data } = await api.get('/corridas?status=FINALIZADA,CANCELADA&limit=50');
      const lista: Corrida[] = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
      setCorridas(lista);
    } catch {
      /* mantém lista anterior */
    } finally {
      setCarregando(false);
      setRecarregando(false);
    }
  }, []);

  useEffect(() => { carregarCorridas(); }, [carregarCorridas]);

  if (carregando) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.BACKGROUND }}>
        <ActivityIndicator size="large" color={COLORS.PRIMARY} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.titulo}>Histórico</Text>
        <Text style={styles.sub}>{corridas.length} corrida{corridas.length !== 1 ? 's' : ''}</Text>
      </View>

      <FlatList
        data={corridas}
        keyExtractor={c => c.id}
        renderItem={({ item }) => <CorridaCard item={item} />}
        contentContainerStyle={styles.lista}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        refreshControl={
          <RefreshControl
            refreshing={recarregando}
            onRefresh={() => { setRecarregando(true); carregarCorridas(); }}
            colors={[COLORS.PRIMARY]}
          />
        }
        ListEmptyComponent={
          <View style={styles.vazio}>
            <Text style={styles.vazioEmoji}>🚗</Text>
            <Text style={styles.vazioTxt}>Nenhuma corrida ainda</Text>
            <Text style={styles.vazioSub}>Suas corridas aparecerão aqui</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.BACKGROUND },
  header: {
    paddingHorizontal: 20, paddingTop: Platform.OS === 'android' ? 20 : 12, paddingBottom: 16,
  },
  titulo: { fontSize: 24, fontWeight: '800', color: COLORS.DARK },
  sub: { fontSize: 13, color: COLORS.TEXT_SECONDARY, marginTop: 2 },

  lista: { paddingHorizontal: 20, paddingBottom: 32 },

  card: {
    backgroundColor: COLORS.WHITE, borderRadius: 16, padding: 16,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  data: { fontSize: 13, color: COLORS.TEXT_SECONDARY, fontWeight: '500' },
  statusChip: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 20 },
  statusOk: { backgroundColor: COLORS.SUCCESS + '15' },
  statusErr: { backgroundColor: COLORS.ERROR + '15' },
  statusTxt: { fontSize: 12, fontWeight: '700' },

  rota: { backgroundColor: COLORS.BACKGROUND, borderRadius: 10, padding: 12, marginBottom: 12 },
  rotaItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rotaDot: { fontSize: 12 },
  rotaEndereco: { flex: 1, fontSize: 13, color: COLORS.TEXT, fontWeight: '500' },

  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  valor: { fontSize: 16, fontWeight: '800', color: COLORS.DARK },
  avRow: { flexDirection: 'row', gap: 2 },
  estrela: { fontSize: 14, color: COLORS.BORDER },

  vazio: { alignItems: 'center', paddingTop: 80, gap: 8 },
  vazioEmoji: { fontSize: 48 },
  vazioTxt: { fontSize: 16, fontWeight: '700', color: COLORS.TEXT },
  vazioSub: { fontSize: 13, color: COLORS.TEXT_SECONDARY },
});
