import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS } from '../../../core/theme/colors';
import { MainStackParamList } from '../../../core/navigation/MainNavigator';
import { api } from '../../../core/api/axios';
import { socketService, RideStatusPayload } from '../../../core/socket/socketService';
import { useAuth } from '../../../core/auth/AuthContext';

type Nav = NativeStackNavigationProp<MainStackParamList>;

type Etapa = 'destino' | 'categoria' | 'confirmar' | 'aguardando';

interface Categoria {
  id: string;
  nome: string;
  descricao: string;
  precoBase: number;
  emoji: string;
}

const CATEGORIAS_FALLBACK: Categoria[] = [
  { id: 'ECONOMICO', emoji: '🚗', nome: 'Econômico', descricao: 'Viagem acessível', precoBase: 12.50 },
  { id: 'CONFORT', emoji: '🚙', nome: 'Confort', descricao: 'Mais espaço e conforto', precoBase: 18.00 },
  { id: 'MOTOTAXI', emoji: '🏍️', nome: 'Mototáxi', descricao: 'Mais rápido no trânsito', precoBase: 9.00 },
];

export function RideFlowScreen() {
  const navigation = useNavigation<Nav>();
  const { usuario } = useAuth();
  const [etapa, setEtapa] = useState<Etapa>('destino');
  const [destino, setDestino] = useState('');
  const [catSel, setCatSel] = useState('');
  const [categorias, setCategorias] = useState<Categoria[]>(CATEGORIAS_FALLBACK);
  const [corridaId, setCorridaId] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const corridaIdRef = useRef<string | null>(null);

  useEffect(() => {
    api.get('/service-categories').then(({ data }) => {
      const lista: Categoria[] = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
      if (lista.length > 0) {
        setCategorias(lista);
        setCatSel(lista[0].id);
      } else {
        setCatSel(CATEGORIAS_FALLBACK[0].id);
      }
    }).catch(() => {
      setCatSel(CATEGORIAS_FALLBACK[0].id);
    });
  }, []);

  useEffect(() => {
    const handleAceito = (payload: RideStatusPayload) => {
      if (corridaIdRef.current && payload.corridaId === corridaIdRef.current) {
        navigation.navigate('Avaliacao', {
          corridaId: payload.corridaId,
          motoristaNome: payload.motoristaNome,
        });
      }
    };

    socketService.on<RideStatusPayload>('ride.accepted', handleAceito);
    return () => socketService.off('ride.accepted');
  }, [navigation]);

  const cat = categorias.find(c => c.id === catSel) ?? categorias[0];

  const handleSolicitarCorrida = async () => {
    if (!usuario?.cidadeId) {
      Alert.alert('Erro', 'Cidade não identificada. Faça login novamente.');
      return;
    }
    setCarregando(true);
    setEtapa('aguardando');
    try {
      const { data } = await api.post('/corridas', {
        destino,
        categoriaId: catSel,
        metodoPagamento: 'PIX',
      });

      const id: string = data?.data?.id ?? data?.id;
      setCorridaId(id);
      corridaIdRef.current = id;

      await socketService.connect();
    } catch (e: any) {
      Alert.alert('Erro', e?.response?.data?.message ?? 'Não foi possível solicitar a corrida.');
      setEtapa('confirmar');
    } finally {
      setCarregando(false);
    }
  };

  const handleCancelar = async () => {
    if (corridaId) {
      try { await api.patch(`/corridas/${corridaId}/cancelar`); } catch { /* ignora */ }
    }
    navigation.goBack();
  };

  const voltarEtapa = () => {
    if (etapa === 'categoria') setEtapa('destino');
    else if (etapa === 'confirmar') setEtapa('categoria');
    else if (etapa === 'destino') navigation.goBack();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.BACKGROUND }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.btnVoltar} onPress={voltarEtapa} disabled={etapa === 'aguardando'}>
          <Text style={styles.btnVoltarTxt}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitulo}>
          {{ destino: 'Para onde?', categoria: 'Escolha o serviço', confirmar: 'Confirmar corrida', aguardando: 'Buscando motorista...' }[etapa]}
        </Text>
      </View>

      {/* Mapa placeholder */}
      <View style={styles.mapa}>
        <Text style={styles.mapaEmoji}>🗺️</Text>
        {destino ? (
          <Text style={styles.mapaDest}>→ {destino}</Text>
        ) : (
          <Text style={styles.mapaTxt}>Selecione o destino</Text>
        )}
      </View>

      {/* Painel inferior */}
      <View style={styles.painel}>
        {etapa === 'destino' && (
          <>
            <Text style={styles.painelTitulo}>Digite o destino</Text>
            <TextInput
              style={styles.input}
              placeholder="Rua, avenida, bairro..."
              placeholderTextColor={COLORS.TEXT_PLACEHOLDER}
              value={destino}
              onChangeText={setDestino}
              autoFocus
              returnKeyType="done"
            />
            <TouchableOpacity
              style={[styles.btnProximo, !destino && styles.btnDesabilitado]}
              onPress={() => destino && setEtapa('categoria')}
              disabled={!destino}
              activeOpacity={0.85}
            >
              <Text style={styles.btnProximoTxt}>Confirmar destino</Text>
            </TouchableOpacity>
          </>
        )}

        {etapa === 'categoria' && (
          <>
            <Text style={styles.painelTitulo}>Tipo de corrida</Text>
            <ScrollView style={{ maxHeight: 240 }} showsVerticalScrollIndicator={false}>
              <View style={styles.categorias}>
                {categorias.map(c => (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.catCard, catSel === c.id && styles.catCardAtivo]}
                    onPress={() => setCatSel(c.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.catEmoji}>{c.emoji}</Text>
                    <View style={styles.catInfo}>
                      <Text style={[styles.catNome, catSel === c.id && styles.catNomeAtivo]}>{c.nome}</Text>
                      <Text style={styles.catDesc}>{c.descricao}</Text>
                    </View>
                    <Text style={[styles.catPreco, catSel === c.id && { color: COLORS.PRIMARY }]}>
                      R$ {c.precoBase.toFixed(2)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            <TouchableOpacity style={[styles.btnProximo, { marginTop: 12 }]} onPress={() => setEtapa('confirmar')} activeOpacity={0.85}>
              <Text style={styles.btnProximoTxt}>Próximo</Text>
            </TouchableOpacity>
          </>
        )}

        {etapa === 'confirmar' && cat && (
          <>
            <Text style={styles.painelTitulo}>Resumo da corrida</Text>
            <View style={styles.resumoCard}>
              <View style={styles.resumoLinha}>
                <Text style={styles.resumoLabel}>Serviço</Text>
                <Text style={styles.resumoVal}>{cat.emoji} {cat.nome}</Text>
              </View>
              <View style={[styles.resumoLinha, { borderTopWidth: 1, borderTopColor: COLORS.BORDER }]}>
                <Text style={styles.resumoLabel}>Destino</Text>
                <Text style={styles.resumoVal} numberOfLines={1}>{destino}</Text>
              </View>
              <View style={[styles.resumoLinha, { borderTopWidth: 1, borderTopColor: COLORS.BORDER }]}>
                <Text style={styles.resumoLabel}>Estimativa</Text>
                <Text style={[styles.resumoVal, { color: COLORS.PRIMARY, fontWeight: '800' }]}>
                  R$ {cat.precoBase.toFixed(2)}
                </Text>
              </View>
              <View style={[styles.resumoLinha, { borderTopWidth: 1, borderTopColor: COLORS.BORDER }]}>
                <Text style={styles.resumoLabel}>Pagamento</Text>
                <Text style={styles.resumoVal}>PIX</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.btnProximo} onPress={handleSolicitarCorrida} activeOpacity={0.85}>
              {carregando ? <ActivityIndicator color={COLORS.WHITE} /> : <Text style={styles.btnProximoTxt}>Chamar motorista</Text>}
            </TouchableOpacity>
          </>
        )}

        {etapa === 'aguardando' && (
          <View style={styles.aguardandoBox}>
            <ActivityIndicator size="large" color={COLORS.PRIMARY} />
            <Text style={styles.aguardandoTxt}>Buscando motoristas próximos...</Text>
            <Text style={styles.aguardandoSub}>{destino}</Text>
            <TouchableOpacity style={styles.btnCancelar} onPress={handleCancelar} activeOpacity={0.8}>
              <Text style={styles.btnCancelarTxt}>Cancelar corrida</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 56 : 32, paddingBottom: 12, backgroundColor: COLORS.WHITE,
    borderBottomWidth: 1, borderBottomColor: COLORS.BORDER,
  },
  btnVoltar: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  btnVoltarTxt: { fontSize: 24, color: COLORS.TEXT },
  headerTitulo: { flex: 1, fontSize: 17, fontWeight: '700', color: COLORS.DARK, textAlign: 'center', marginRight: 40 },

  mapa: {
    flex: 1, backgroundColor: '#EDE9FF', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  mapaEmoji: { fontSize: 48 },
  mapaTxt: { fontSize: 14, color: COLORS.TEXT_SECONDARY },
  mapaDest: { fontSize: 14, color: COLORS.PRIMARY, fontWeight: '700' },

  painel: {
    backgroundColor: COLORS.WHITE, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: -4 }, elevation: 8,
    maxHeight: '55%',
  },
  painelTitulo: { fontSize: 18, fontWeight: '800', color: COLORS.DARK, marginBottom: 16 },

  input: {
    backgroundColor: COLORS.BACKGROUND, borderRadius: 12, borderWidth: 1, borderColor: COLORS.BORDER,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.TEXT, marginBottom: 16,
  },

  categorias: { gap: 10 },
  catCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: COLORS.BACKGROUND,
    borderRadius: 14, padding: 14, borderWidth: 2, borderColor: COLORS.BORDER,
  },
  catCardAtivo: { borderColor: COLORS.PRIMARY, backgroundColor: COLORS.PRIMARY_LIGHT },
  catEmoji: { fontSize: 28 },
  catInfo: { flex: 1 },
  catNome: { fontSize: 15, fontWeight: '700', color: COLORS.TEXT },
  catNomeAtivo: { color: COLORS.PRIMARY },
  catDesc: { fontSize: 12, color: COLORS.TEXT_SECONDARY, marginTop: 2 },
  catPreco: { fontSize: 15, fontWeight: '700', color: COLORS.TEXT },

  resumoCard: {
    backgroundColor: COLORS.BACKGROUND, borderRadius: 14, overflow: 'hidden',
    borderWidth: 1, borderColor: COLORS.BORDER, marginBottom: 16,
  },
  resumoLinha: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  resumoLabel: { fontSize: 13, color: COLORS.TEXT_SECONDARY },
  resumoVal: { fontSize: 14, fontWeight: '600', color: COLORS.TEXT, maxWidth: '60%', textAlign: 'right' },

  aguardandoBox: { alignItems: 'center', gap: 12, paddingVertical: 20 },
  aguardandoTxt: { fontSize: 16, fontWeight: '700', color: COLORS.DARK },
  aguardandoSub: { fontSize: 13, color: COLORS.TEXT_SECONDARY },
  btnCancelar: {
    marginTop: 8, borderWidth: 1.5, borderColor: COLORS.ERROR, borderRadius: 14,
    paddingVertical: 12, paddingHorizontal: 32,
  },
  btnCancelarTxt: { fontSize: 14, fontWeight: '700', color: COLORS.ERROR },

  btnProximo: {
    backgroundColor: COLORS.PRIMARY, borderRadius: 14, paddingVertical: 15, alignItems: 'center',
  },
  btnProximoTxt: { color: COLORS.WHITE, fontSize: 16, fontWeight: '700' },
  btnDesabilitado: { opacity: 0.4 },
});
