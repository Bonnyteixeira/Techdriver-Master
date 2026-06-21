import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  TextInput,
  Platform,
  SafeAreaView,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../../core/navigation/AuthNavigator';
import { COLORS } from '../../../core/theme/colors';
import { api } from '../../../core/api/axios';

type Props = NativeStackScreenProps<AuthStackParamList, 'RegionSelector'>;

interface Estado { id: string; nome: string; sigla: string; }
interface Cidade { id: string; nome: string; estadoId: string; }

const ESTADOS_FALLBACK: Estado[] = [
  { id: 'AC', nome: 'Acre', sigla: 'AC' }, { id: 'AL', nome: 'Alagoas', sigla: 'AL' },
  { id: 'AM', nome: 'Amazonas', sigla: 'AM' }, { id: 'AP', nome: 'Amapá', sigla: 'AP' },
  { id: 'BA', nome: 'Bahia', sigla: 'BA' }, { id: 'CE', nome: 'Ceará', sigla: 'CE' },
  { id: 'DF', nome: 'Distrito Federal', sigla: 'DF' }, { id: 'ES', nome: 'Espírito Santo', sigla: 'ES' },
  { id: 'GO', nome: 'Goiás', sigla: 'GO' }, { id: 'MA', nome: 'Maranhão', sigla: 'MA' },
  { id: 'MG', nome: 'Minas Gerais', sigla: 'MG' }, { id: 'MS', nome: 'Mato Grosso do Sul', sigla: 'MS' },
  { id: 'MT', nome: 'Mato Grosso', sigla: 'MT' }, { id: 'PA', nome: 'Pará', sigla: 'PA' },
  { id: 'PB', nome: 'Paraíba', sigla: 'PB' }, { id: 'PE', nome: 'Pernambuco', sigla: 'PE' },
  { id: 'PI', nome: 'Piauí', sigla: 'PI' }, { id: 'PR', nome: 'Paraná', sigla: 'PR' },
  { id: 'RJ', nome: 'Rio de Janeiro', sigla: 'RJ' }, { id: 'RN', nome: 'Rio Grande do Norte', sigla: 'RN' },
  { id: 'RO', nome: 'Rondônia', sigla: 'RO' }, { id: 'RR', nome: 'Roraima', sigla: 'RR' },
  { id: 'RS', nome: 'Rio Grande do Sul', sigla: 'RS' }, { id: 'SC', nome: 'Santa Catarina', sigla: 'SC' },
  { id: 'SE', nome: 'Sergipe', sigla: 'SE' }, { id: 'SP', nome: 'São Paulo', sigla: 'SP' },
  { id: 'TO', nome: 'Tocantins', sigla: 'TO' },
];

export function RegionSelectorScreen({ navigation }: Props) {
  const [etapa, setEtapa] = useState<'estado' | 'cidade'>('estado');
  const [estados] = useState<Estado[]>(ESTADOS_FALLBACK);
  const [cidades, setCidades] = useState<Cidade[]>([]);
  const [estadoSel, setEstadoSel] = useState<Estado | null>(null);
  const [busca, setBusca] = useState('');
  const [carregando, setCarregando] = useState(false);

  const buscarCidades = async (estado: Estado) => {
    setEstadoSel(estado);
    setBusca('');
    setCarregando(true);
    setEtapa('cidade');
    try {
      const { data } = await api.get(`/cities?estado=${estado.sigla}`);
      setCidades(Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : []);
    } catch {
      // fallback vazio — usuário vai ver mensagem
      setCidades([]);
    } finally {
      setCarregando(false);
    }
  };

  const selecionarCidade = (cidade: Cidade) => {
    navigation.navigate('Login', {
      cidadeId: cidade.id,
      cidadeNome: cidade.nome,
      estadoNome: estadoSel?.nome ?? '',
    });
  };

  const listEstados = estados.filter(e =>
    e.nome.toLowerCase().includes(busca.toLowerCase()) ||
    e.sigla.toLowerCase().includes(busca.toLowerCase()),
  );

  const listCidades = cidades.filter(c =>
    c.nome.toLowerCase().includes(busca.toLowerCase()),
  );

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        {etapa === 'cidade' && (
          <TouchableOpacity style={styles.btnVoltar} onPress={() => { setEtapa('estado'); setBusca(''); }}>
            <Text style={styles.btnVoltarTxt}>← Voltar</Text>
          </TouchableOpacity>
        )}
        <View style={styles.logoArea}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoEmoji}>📍</Text>
          </View>
          <Text style={styles.logoTitulo}>TechDriver</Text>
          <Text style={styles.logoSub}>
            {etapa === 'estado' ? 'Selecione seu estado' : `Selecione sua cidade — ${estadoSel?.nome}`}
          </Text>
        </View>
      </View>

      {/* Busca */}
      <View style={styles.buscaContainer}>
        <TextInput
          style={styles.buscaInput}
          placeholder={etapa === 'estado' ? 'Buscar estado...' : 'Buscar cidade...'}
          placeholderTextColor={COLORS.TEXT_PLACEHOLDER}
          value={busca}
          onChangeText={setBusca}
          autoCorrect={false}
        />
      </View>

      {/* Lista */}
      {carregando ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={COLORS.PRIMARY} />
      ) : etapa === 'estado' ? (
        <FlatList
          data={listEstados}
          keyExtractor={e => e.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.item} onPress={() => buscarCidades(item)} activeOpacity={0.7}>
              <View style={styles.siglaBox}>
                <Text style={styles.sigla}>{item.sigla}</Text>
              </View>
              <Text style={styles.itemTxt}>{item.nome}</Text>
              <Text style={styles.chevron}>›</Text>
            </TouchableOpacity>
          )}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          contentContainerStyle={styles.lista}
          keyboardShouldPersistTaps="handled"
        />
      ) : (
        <FlatList
          data={listCidades}
          keyExtractor={c => c.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.item} onPress={() => selecionarCidade(item)} activeOpacity={0.7}>
              <Text style={styles.itemTxt}>{item.nome}</Text>
              <Text style={styles.chevron}>›</Text>
            </TouchableOpacity>
          )}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          contentContainerStyle={styles.lista}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.vazio}>Nenhuma cidade encontrada para este estado.</Text>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.BACKGROUND },
  header: { paddingTop: Platform.OS === 'android' ? 16 : 0, paddingHorizontal: 20 },
  btnVoltar: { paddingVertical: 8 },
  btnVoltarTxt: { color: COLORS.PRIMARY, fontSize: 15, fontWeight: '600' },
  logoArea: { alignItems: 'center', paddingVertical: 24 },
  logoCircle: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: COLORS.PRIMARY, justifyContent: 'center', alignItems: 'center', marginBottom: 12,
  },
  logoEmoji: { fontSize: 36 },
  logoTitulo: { fontSize: 22, fontWeight: '800', color: COLORS.DARK },
  logoSub: { fontSize: 14, color: COLORS.TEXT_SECONDARY, marginTop: 4, textAlign: 'center' },

  buscaContainer: { paddingHorizontal: 20, marginBottom: 8 },
  buscaInput: {
    backgroundColor: COLORS.WHITE, borderRadius: 12, borderWidth: 1, borderColor: COLORS.BORDER,
    paddingHorizontal: 16, paddingVertical: 12, fontSize: 15, color: COLORS.TEXT,
  },

  lista: { paddingHorizontal: 20 },
  item: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.WHITE,
    paddingHorizontal: 16, paddingVertical: 14, borderRadius: 12,
  },
  siglaBox: {
    width: 40, height: 40, borderRadius: 8, backgroundColor: COLORS.PRIMARY_LIGHT,
    alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  sigla: { fontSize: 13, fontWeight: '700', color: COLORS.PRIMARY },
  itemTxt: { flex: 1, fontSize: 15, color: COLORS.TEXT, fontWeight: '500' },
  chevron: { fontSize: 20, color: COLORS.TEXT_LIGHT },
  sep: { height: 8 },
  vazio: { textAlign: 'center', color: COLORS.TEXT_SECONDARY, marginTop: 40, fontSize: 15 },
});
