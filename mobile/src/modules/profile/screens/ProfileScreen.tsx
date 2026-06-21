import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, Switch, SafeAreaView, Platform,
} from 'react-native';
import { COLORS } from '../../../core/theme/colors';
import { useAuth, PerfilAtivo } from '../../../core/auth/AuthContext';

interface ItemMenuProps {
  emoji: string;
  titulo: string;
  sub?: string;
  onPress: () => void;
  perigo?: boolean;
  direita?: React.ReactNode;
}

function ItemMenu({ emoji, titulo, sub, onPress, perigo, direita }: ItemMenuProps) {
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress} activeOpacity={0.7}>
      <Text style={styles.menuEmoji}>{emoji}</Text>
      <View style={styles.menuTextos}>
        <Text style={[styles.menuTitulo, perigo && { color: COLORS.ERROR }]}>{titulo}</Text>
        {sub && <Text style={styles.menuSub}>{sub}</Text>}
      </View>
      {direita ?? <Text style={styles.chevron}>›</Text>}
    </TouchableOpacity>
  );
}

export function ProfileScreen() {
  const { usuario, logout, alternarModo } = useAuth();
  const ehMotorista = usuario?.perfilAtivo === 'motorista';

  const iniciais = usuario?.nome.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase() ?? '?';

  const handleAlternarModo = async () => {
    try {
      await alternarModo(ehMotorista ? 'passageiro' : 'motorista');
    } catch {
      Alert.alert('Erro', 'Não foi possível alternar o modo.');
    }
  };

  const handleLogout = () => {
    Alert.alert('Sair da conta', 'Tem certeza que deseja sair?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: logout },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>

        {/* Avatar */}
        <View style={styles.perfilArea}>
          <View style={styles.avatar}>
            <Text style={styles.avatarTxt}>{iniciais}</Text>
          </View>
          <Text style={styles.nome}>{usuario?.nome}</Text>
          <Text style={styles.email}>{usuario?.email}</Text>
          {usuario?.cidadeNome && (
            <View style={styles.cidadeChip}>
              <Text style={styles.cidadeChipTxt}>📌 {usuario.cidadeNome}</Text>
            </View>
          )}
          {usuario?.avaliacao !== undefined && (
            <View style={styles.avalRow}>
              <Text style={styles.avEstrela}>★</Text>
              <Text style={styles.avNota}>{usuario.avaliacao.toFixed(1)}</Text>
            </View>
          )}
        </View>

        {/* Modo */}
        {usuario?.possuiPerfilMotorista && (
          <View style={styles.secao}>
            <Text style={styles.secaoTitulo}>Modo atual</Text>
            <View style={styles.modoCard}>
              <View style={styles.modoInfo}>
                <Text style={styles.modoEmoji}>{ehMotorista ? '🚗' : '🧑'}</Text>
                <View>
                  <Text style={styles.modoTitulo}>{ehMotorista ? 'Modo Motorista' : 'Modo Passageiro'}</Text>
                  <Text style={styles.modoSub}>{ehMotorista ? 'Recebendo corridas' : 'Solicitando corridas'}</Text>
                </View>
              </View>
              <Switch
                value={ehMotorista}
                onValueChange={handleAlternarModo}
                trackColor={{ false: COLORS.BORDER, true: COLORS.PRIMARY + '80' }}
                thumbColor={ehMotorista ? COLORS.PRIMARY : COLORS.TEXT_LIGHT}
              />
            </View>
          </View>
        )}

        {/* Conta */}
        <View style={styles.secao}>
          <Text style={styles.secaoTitulo}>Conta</Text>
          <View style={styles.grupo}>
            <ItemMenu emoji="👤" titulo="Dados pessoais" sub="Nome, CPF, telefone" onPress={() => Alert.alert('Em breve', 'Edição de perfil em breve.')} />
            <View style={styles.sep} />
            <ItemMenu emoji="🔒" titulo="Alterar senha" onPress={() => Alert.alert('Em breve', 'Alteração de senha em breve.')} />
            <View style={styles.sep} />
            <ItemMenu emoji="🔔" titulo="Notificações" onPress={() => Alert.alert('Em breve', 'Configurações de notificação em breve.')} />
          </View>
        </View>

        {/* Motorista */}
        {usuario?.possuiPerfilMotorista && (
          <View style={styles.secao}>
            <Text style={styles.secaoTitulo}>Motorista</Text>
            <View style={styles.grupo}>
              <ItemMenu emoji="🚗" titulo="Meu veículo" sub="Dados do veículo cadastrado" onPress={() => Alert.alert('Em breve', 'Gestão de veículo em breve.')} />
              <View style={styles.sep} />
              <ItemMenu emoji="📄" titulo="Meus documentos" sub="CNH, CRLV e outros" onPress={() => Alert.alert('Em breve', 'Documentos em breve.')} />
              <View style={styles.sep} />
              <ItemMenu emoji="💳" titulo="Dados bancários / PIX" onPress={() => Alert.alert('Em breve', 'Dados bancários em breve.')} />
            </View>
          </View>
        )}

        {/* Suporte */}
        <View style={styles.secao}>
          <Text style={styles.secaoTitulo}>Suporte</Text>
          <View style={styles.grupo}>
            <ItemMenu emoji="❓" titulo="Central de ajuda" onPress={() => Alert.alert('Suporte', 'Entre em contato pelo nosso chat.')} />
            <View style={styles.sep} />
            <ItemMenu emoji="🛡️" titulo="Termos e privacidade" onPress={() => Alert.alert('Termos', 'Disponível no site.')} />
          </View>
        </View>

        {/* Sair */}
        <View style={styles.secao}>
          <View style={styles.grupo}>
            <ItemMenu emoji="🚪" titulo="Sair da conta" onPress={handleLogout} perigo />
          </View>
        </View>

        <Text style={styles.versao}>TechDriver v1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.BACKGROUND },

  perfilArea: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20 },
  avatar: {
    width: 88, height: 88, borderRadius: 44, backgroundColor: COLORS.PRIMARY,
    alignItems: 'center', justifyContent: 'center', marginBottom: 12,
    shadowColor: COLORS.PRIMARY, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
  avatarTxt: { fontSize: 28, fontWeight: '800', color: COLORS.WHITE },
  nome: { fontSize: 20, fontWeight: '800', color: COLORS.DARK, textAlign: 'center' },
  email: { fontSize: 13, color: COLORS.TEXT_SECONDARY, marginTop: 2 },
  cidadeChip: {
    marginTop: 10, backgroundColor: COLORS.PRIMARY_LIGHT, paddingVertical: 5,
    paddingHorizontal: 14, borderRadius: 20,
  },
  cidadeChipTxt: { fontSize: 13, color: COLORS.PRIMARY, fontWeight: '600' },
  avalRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  avEstrela: { fontSize: 16, color: COLORS.WARNING },
  avNota: { fontSize: 16, fontWeight: '800', color: COLORS.DARK },

  modoCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: COLORS.WHITE, borderRadius: 14, padding: 14,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  modoInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  modoEmoji: { fontSize: 28 },
  modoTitulo: { fontSize: 15, fontWeight: '700', color: COLORS.TEXT },
  modoSub: { fontSize: 12, color: COLORS.TEXT_SECONDARY, marginTop: 2 },

  secao: { marginHorizontal: 20, marginBottom: 16 },
  secaoTitulo: {
    fontSize: 12, fontWeight: '700', color: COLORS.TEXT_SECONDARY,
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8,
  },
  grupo: {
    backgroundColor: COLORS.WHITE, borderRadius: 14, overflow: 'hidden',
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  menuEmoji: { fontSize: 20, width: 28, textAlign: 'center' },
  menuTextos: { flex: 1 },
  menuTitulo: { fontSize: 15, fontWeight: '600', color: COLORS.TEXT },
  menuSub: { fontSize: 12, color: COLORS.TEXT_SECONDARY, marginTop: 2 },
  chevron: { fontSize: 20, color: COLORS.TEXT_LIGHT },
  sep: { height: 1, backgroundColor: COLORS.BORDER, marginLeft: 56 },

  versao: { fontSize: 12, color: COLORS.TEXT_LIGHT, textAlign: 'center', marginTop: 20 },
});
