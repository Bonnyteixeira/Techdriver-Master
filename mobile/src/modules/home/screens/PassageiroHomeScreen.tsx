import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  SafeAreaView, ScrollView, Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS } from '../../../core/theme/colors';
import { useAuth } from '../../../core/auth/AuthContext';
import { MainStackParamList } from '../../../core/navigation/MainNavigator';

type Nav = NativeStackNavigationProp<MainStackParamList>;

const ATALHOS = [
  { emoji: '🏠', titulo: 'Casa', sub: 'Endereço não definido' },
  { emoji: '💼', titulo: 'Trabalho', sub: 'Endereço não definido' },
  { emoji: '⭐', titulo: 'Favoritos', sub: 'Ver todos' },
];

export function PassageiroHomeScreen() {
  const navigation = useNavigation<Nav>();
  const { usuario } = useAuth();
  const [busca, setBusca] = useState('');

  const primeiroNome = usuario?.nome.split(' ')[0] ?? 'Passageiro';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.ola}>Olá, {primeiroNome} 👋</Text>
            <Text style={styles.sub}>Para onde você quer ir?</Text>
          </View>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarLetra}>{primeiroNome[0]?.toUpperCase()}</Text>
          </View>
        </View>

        {/* Busca destino */}
        <TouchableOpacity style={styles.buscaBtn} onPress={() => navigation.navigate('RideFlow')} activeOpacity={0.8}>
          <Text style={styles.buscaEmoji}>🔍</Text>
          <Text style={styles.buscaTxt}>Para onde?</Text>
        </TouchableOpacity>

        {/* Mapa placeholder */}
        <View style={styles.mapaPlaceholder}>
          <Text style={styles.mapaEmoji}>🗺️</Text>
          <Text style={styles.mapaTxt}>Mapa disponível no dispositivo</Text>
          <Text style={styles.mapaSubtxt}>{usuario?.cidadeNome}</Text>
        </View>

        {/* Atalhos */}
        <Text style={styles.secaoTitulo}>Destinos rápidos</Text>
        <View style={styles.atalhos}>
          {ATALHOS.map((a) => (
            <TouchableOpacity key={a.titulo} style={styles.atalhoCard} onPress={() => navigation.navigate('RideFlow')} activeOpacity={0.8}>
              <Text style={styles.atalhoEmoji}>{a.emoji}</Text>
              <View>
                <Text style={styles.atalhoTitulo}>{a.titulo}</Text>
                <Text style={styles.atalhoSub}>{a.sub}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Banner categorias */}
        <Text style={styles.secaoTitulo}>Escolha o serviço</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoriasScroll}>
          {[
            { emoji: '🚗', nome: 'Econômico', desc: 'Mais barato' },
            { emoji: '🚙', nome: 'Confort', desc: 'Mais espaço' },
            { emoji: '🏍️', nome: 'Mototáxi', desc: 'Mais rápido' },
          ].map(cat => (
            <TouchableOpacity key={cat.nome} style={styles.catCard} onPress={() => navigation.navigate('RideFlow')} activeOpacity={0.8}>
              <Text style={styles.catEmoji}>{cat.emoji}</Text>
              <Text style={styles.catNome}>{cat.nome}</Text>
              <Text style={styles.catDesc}>{cat.desc}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.BACKGROUND },
  scroll: { paddingBottom: 32 },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: Platform.OS === 'android' ? 20 : 12, paddingBottom: 16,
  },
  ola: { fontSize: 20, fontWeight: '800', color: COLORS.DARK },
  sub: { fontSize: 13, color: COLORS.TEXT_SECONDARY, marginTop: 2 },
  avatarCircle: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.PRIMARY,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarLetra: { fontSize: 18, fontWeight: '800', color: COLORS.WHITE },

  buscaBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: COLORS.WHITE, marginHorizontal: 20, borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 14,
    shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 },
    elevation: 3, marginBottom: 16,
  },
  buscaEmoji: { fontSize: 18 },
  buscaTxt: { fontSize: 15, color: COLORS.TEXT_SECONDARY, fontWeight: '500' },

  mapaPlaceholder: {
    marginHorizontal: 20, height: 180, backgroundColor: '#E8F5F4', borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', marginBottom: 20, gap: 8,
  },
  mapaEmoji: { fontSize: 40 },
  mapaTxt: { fontSize: 14, color: COLORS.TEXT_SECONDARY, fontWeight: '500' },
  mapaSubtxt: { fontSize: 13, color: COLORS.PRIMARY, fontWeight: '600' },

  secaoTitulo: { fontSize: 16, fontWeight: '700', color: COLORS.DARK, paddingHorizontal: 20, marginBottom: 12 },

  atalhos: { paddingHorizontal: 20, gap: 10, marginBottom: 20 },
  atalhoCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: COLORS.WHITE, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: COLORS.BORDER,
  },
  atalhoEmoji: { fontSize: 24 },
  atalhoTitulo: { fontSize: 14, fontWeight: '700', color: COLORS.TEXT },
  atalhoSub: { fontSize: 12, color: COLORS.TEXT_SECONDARY, marginTop: 2 },

  categoriasScroll: { paddingLeft: 20, marginBottom: 16 },
  catCard: {
    width: 110, backgroundColor: COLORS.WHITE, borderRadius: 14, padding: 16,
    marginRight: 12, alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: COLORS.BORDER,
  },
  catEmoji: { fontSize: 28, marginBottom: 4 },
  catNome: { fontSize: 13, fontWeight: '700', color: COLORS.TEXT },
  catDesc: { fontSize: 11, color: COLORS.TEXT_SECONDARY },
});
