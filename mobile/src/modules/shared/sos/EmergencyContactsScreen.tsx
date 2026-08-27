import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Pencil, Trash2, Plus, X } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import { createSosService, EmergencyContact, SosConfig } from './sos.service';

const FORM_VAZIO = { nome: '', parentesco: '', telefone: '' };

export default function EmergencyContactsScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { user } = useAuth();
  const sosService = useMemo(() => createSosService(user?.role === 'driver' ? 'motoristas' : 'passengers'), [user?.role]);

  const [contatos, setContatos] = useState<EmergencyContact[]>([]);
  const [config, setConfig] = useState<SosConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [formAberto, setFormAberto] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);

  const load = useCallback(async () => {
    const [c, cfg] = await Promise.all([sosService.listContacts(), sosService.config()]);
    setContatos(c);
    setConfig(cfg);
  }, [sosService]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const abrirNovo = () => {
    if (config && contatos.length >= config.maxContatosEmergencia) {
      Alert.alert('Limite atingido', `Você já cadastrou o máximo de ${config.maxContatosEmergencia} contato(s) de emergência.`);
      return;
    }
    setEditandoId(null);
    setForm(FORM_VAZIO);
    setFormAberto(true);
  };

  const abrirEdicao = (c: EmergencyContact) => {
    setEditandoId(c.id);
    setForm({ nome: c.nome, parentesco: c.parentesco, telefone: c.telefone });
    setFormAberto(true);
  };

  const salvar = async () => {
    if (!form.nome.trim() || !form.parentesco.trim() || !form.telefone.trim()) return;
    setSalvando(true);
    try {
      if (editandoId) await sosService.updateContact(editandoId, form);
      else await sosService.createContact(form);
      setFormAberto(false);
      await load();
    } catch (err: any) {
      Alert.alert('Não foi possível salvar', err?.response?.data?.message ?? 'Tente novamente.');
    } finally {
      setSalvando(false);
    }
  };

  const remover = (c: EmergencyContact) => {
    Alert.alert('Remover contato', `Remover ${c.nome} dos seus contatos de emergência?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: async () => { await sosService.removeContact(c.id); load(); } },
    ]);
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader title="Contatos de Emergência" onBack={() => navigation.goBack()} />

          <Text style={s.helper}>
            Esses contatos só são usados em situações de emergência — nunca compartilhados fora disso.
            {config ? ` Máximo de ${config.maxContatosEmergencia} contato(s).` : ''}
          </Text>

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : (
            <>
              {contatos.map((c) => (
                <View key={c.id} style={s.card}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.nome}>{c.nome}</Text>
                    <Text style={s.detalhe}>{c.parentesco} · {c.telefone}</Text>
                  </View>
                  <TouchableOpacity onPress={() => abrirEdicao(c)} style={s.iconBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Pencil size={16} color={colors.authTextSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => remover(c)} style={s.iconBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Trash2 size={16} color={colors.error} />
                  </TouchableOpacity>
                </View>
              ))}

              {contatos.length === 0 && !formAberto && (
                <Text style={s.emptyText}>Você ainda não cadastrou nenhum contato de emergência.</Text>
              )}

              {formAberto ? (
                <View style={s.formCard}>
                  <View style={s.formHeader}>
                    <Text style={s.formTitle}>{editandoId ? 'Editar contato' : 'Novo contato'}</Text>
                    <TouchableOpacity onPress={() => setFormAberto(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <X size={18} color={colors.authTextSecondary} />
                    </TouchableOpacity>
                  </View>
                  <TextInput style={s.input} value={form.nome} onChangeText={(v) => setForm({ ...form, nome: v })} placeholder="Nome" placeholderTextColor={colors.authPlaceholder} />
                  <TextInput style={s.input} value={form.parentesco} onChangeText={(v) => setForm({ ...form, parentesco: v })} placeholder="Parentesco (ex.: Esposa, Irmão)" placeholderTextColor={colors.authPlaceholder} />
                  <TextInput style={s.input} value={form.telefone} onChangeText={(v) => setForm({ ...form, telefone: v })} placeholder="Telefone com DDD" placeholderTextColor={colors.authPlaceholder} keyboardType="phone-pad" />
                  <TouchableOpacity
                    style={[s.saveBtn, (!form.nome.trim() || !form.parentesco.trim() || !form.telefone.trim() || salvando) && s.saveBtnDisabled]}
                    onPress={salvar}
                    disabled={!form.nome.trim() || !form.parentesco.trim() || !form.telefone.trim() || salvando}
                    activeOpacity={0.85}
                  >
                    {salvando ? <ActivityIndicator size="small" color={colors.black} /> : <Text style={s.saveBtnText}>Salvar</Text>}
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={s.addBtn} onPress={abrirNovo} activeOpacity={0.85}>
                  <Plus size={18} color={colors.turquoise} />
                  <Text style={s.addBtnText}>Adicionar contato</Text>
                </TouchableOpacity>
              )}
            </>
          )}

          <View style={{ height: 24 }} />
        </ScrollView>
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
    helper: { fontSize: 12, color: c.authTextSecondary, lineHeight: 18, marginBottom: 18 },
    centerBox: { paddingVertical: 40, alignItems: 'center' },

    card: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, padding: 14, marginBottom: 10,
    },
    nome: { fontSize: 14, fontWeight: '700', color: textColor },
    detalhe: { fontSize: 12, color: c.authTextSecondary, marginTop: 2 },
    iconBtn: { padding: 4 },

    emptyText: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', paddingVertical: 20 },

    addBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      borderWidth: 1, borderColor: c.turquoise, borderStyle: 'dashed', borderRadius: 14,
      paddingVertical: 14, marginTop: 8,
    },
    addBtnText: { fontSize: 14, fontWeight: '700', color: accentText },

    formCard: {
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 16, padding: 16, marginTop: 8, gap: 10,
    },
    formHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
    formTitle: { fontSize: 14, fontWeight: '700', color: textColor },
    input: {
      borderWidth: 1, borderColor: c.authBorder, borderRadius: 10,
      paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: textColor,
    },
    saveBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
    saveBtnDisabled: { opacity: 0.5 },
    saveBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
