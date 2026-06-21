import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList,
  Alert, SafeAreaView, Platform, ActivityIndicator, RefreshControl,
} from 'react-native';
import { COLORS } from '../../../core/theme/colors';
import { api } from '../../../core/api/axios';
import { useAuth } from '../../../core/auth/AuthContext';

interface Transacao {
  id: string;
  tipo: 'CREDITO' | 'DEBITO';
  descricao: string;
  valor: number;
  criadoEm: string;
}

interface ResumoMensal {
  entradas: number;
  saidas: number;
}

export function WalletScreen() {
  const { usuario } = useAuth();
  const [saldo, setSaldo] = useState(0);
  const [transacoes, setTransacoes] = useState<Transacao[]>([]);
  const [resumo, setResumo] = useState<ResumoMensal>({ entradas: 0, saidas: 0 });
  const [carregando, setCarregando] = useState(true);
  const [recarregando, setRecarregando] = useState(false);

  const carregarDados = useCallback(async () => {
    try {
      const [saldoRes, transacoesRes] = await Promise.all([
        api.get('/wallets/balance'),
        api.get('/wallets/transactions'),
      ]);

      const saldoData = saldoRes.data?.data ?? saldoRes.data;
      setSaldo(saldoData?.saldo ?? saldoData?.balance ?? 0);

      const lista: Transacao[] = Array.isArray(transacoesRes.data?.data)
        ? transacoesRes.data.data
        : Array.isArray(transacoesRes.data) ? transacoesRes.data : [];
      setTransacoes(lista);

      const entradas = lista.filter(t => t.tipo === 'CREDITO').reduce((a, t) => a + t.valor, 0);
      const saidas = lista.filter(t => t.tipo === 'DEBITO').reduce((a, t) => a + Math.abs(t.valor), 0);
      setResumo({ entradas, saidas });
    } catch {
      /* mantém estado anterior */
    } finally {
      setCarregando(false);
      setRecarregando(false);
    }
  }, []);

  useEffect(() => { carregarDados(); }, [carregarDados]);

  const handleSaque = () => {
    Alert.alert(
      'Solicitar saque',
      'Confirma o saque do saldo disponível via PIX?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar',
          onPress: async () => {
            try {
              await api.post('/wallets/withdraw', { valor: saldo });
              Alert.alert('Saque solicitado!', 'Seu saque será processado em até 1 dia útil.');
              carregarDados();
            } catch (e: any) {
              Alert.alert('Erro', e?.response?.data?.message ?? 'Não foi possível realizar o saque.');
            }
          },
        },
      ],
    );
  };

  const formatarData = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('pt-BR');
    } catch {
      return iso;
    }
  };

  if (carregando) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.BACKGROUND }}>
        <ActivityIndicator size="large" color={COLORS.PRIMARY} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Card saldo */}
      <View style={styles.saldoCard}>
        <Text style={styles.saldoLabel}>Saldo disponível</Text>
        <Text style={styles.saldoValor}>R$ {saldo.toFixed(2)}</Text>
        <Text style={styles.saldoSub}>Atualizado agora</Text>

        <View style={styles.botoesCard}>
          <TouchableOpacity style={styles.btnSacar} onPress={handleSaque} activeOpacity={0.85} disabled={saldo <= 0}>
            <Text style={styles.btnSacarTxt}>Sacar</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Resumo mensal */}
      <View style={styles.resumoRow}>
        <View style={styles.resumoCard}>
          <Text style={styles.resumoVal}>R$ {resumo.entradas.toFixed(2)}</Text>
          <Text style={styles.resumoLabel}>Entradas</Text>
        </View>
        <View style={styles.resumoCard}>
          <Text style={[styles.resumoVal, { color: COLORS.ERROR }]}>R$ {resumo.saidas.toFixed(2)}</Text>
          <Text style={styles.resumoLabel}>Saídas</Text>
        </View>
      </View>

      {/* Extrato */}
      <Text style={styles.extratoTitulo}>Extrato</Text>
      <FlatList
        data={transacoes}
        keyExtractor={t => t.id}
        refreshControl={
          <RefreshControl refreshing={recarregando} onRefresh={() => { setRecarregando(true); carregarDados(); }} colors={[COLORS.PRIMARY]} />
        }
        renderItem={({ item }) => (
          <View style={styles.transacaoCard}>
            <View style={[styles.transacaoIcone, { backgroundColor: item.tipo === 'CREDITO' ? COLORS.SUCCESS + '15' : COLORS.ERROR + '15' }]}>
              <Text style={[styles.transacaoSeta, { color: item.tipo === 'CREDITO' ? COLORS.SUCCESS : COLORS.ERROR }]}>
                {item.tipo === 'CREDITO' ? '↑' : '↓'}
              </Text>
            </View>
            <View style={styles.transacaoInfo}>
              <Text style={styles.transacaoDesc}>{item.descricao}</Text>
              <Text style={styles.transacaoData}>{formatarData(item.criadoEm)}</Text>
            </View>
            <Text style={[styles.transacaoValor, { color: item.tipo === 'CREDITO' ? COLORS.SUCCESS : COLORS.ERROR }]}>
              {item.tipo === 'CREDITO' ? '+' : '-'}R$ {Math.abs(item.valor).toFixed(2)}
            </Text>
          </View>
        )}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        contentContainerStyle={styles.extrato}
        ListEmptyComponent={<Text style={styles.vazio}>Nenhuma transação encontrada.</Text>}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.BACKGROUND },

  saldoCard: {
    backgroundColor: COLORS.DARK, margin: 20, borderRadius: 20, padding: 24,
    shadowColor: COLORS.DARK, shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
  saldoLabel: { fontSize: 13, color: '#9DB4C9', fontWeight: '500' },
  saldoValor: { fontSize: 36, fontWeight: '800', color: COLORS.WHITE, marginTop: 4 },
  saldoSub: { fontSize: 12, color: '#7A95AA', marginTop: 4, marginBottom: 20 },
  botoesCard: { flexDirection: 'row', gap: 12 },
  btnSacar: { flex: 1, backgroundColor: COLORS.PRIMARY, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  btnSacarTxt: { color: COLORS.WHITE, fontWeight: '700', fontSize: 14 },

  resumoRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, marginBottom: 20 },
  resumoCard: {
    flex: 1, backgroundColor: COLORS.WHITE, borderRadius: 14, padding: 14,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1,
  },
  resumoVal: { fontSize: 16, fontWeight: '800', color: COLORS.SUCCESS },
  resumoLabel: { fontSize: 12, color: COLORS.TEXT_SECONDARY, marginTop: 4 },

  extratoTitulo: { fontSize: 16, fontWeight: '700', color: COLORS.DARK, paddingHorizontal: 20, marginBottom: 12 },
  extrato: { paddingHorizontal: 20, paddingBottom: 32 },

  transacaoCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: COLORS.WHITE, borderRadius: 12, padding: 14,
  },
  transacaoIcone: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  transacaoSeta: { fontSize: 18, fontWeight: '800' },
  transacaoInfo: { flex: 1 },
  transacaoDesc: { fontSize: 14, fontWeight: '600', color: COLORS.TEXT },
  transacaoData: { fontSize: 12, color: COLORS.TEXT_SECONDARY, marginTop: 2 },
  transacaoValor: { fontSize: 15, fontWeight: '800' },

  vazio: { textAlign: 'center', color: COLORS.TEXT_SECONDARY, marginTop: 40 },
});
