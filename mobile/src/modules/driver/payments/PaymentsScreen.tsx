import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { ScreenBackground } from '@shared/components';

type Method = { id: string; type: 'pix' | 'bank'; label: string; sub: string; isDefault: boolean };

const INITIAL_METHODS: Method[] = [
  { id: '1', type: 'pix', label: 'Pix — CPF', sub: '•••.•••.•••-••', isDefault: true },
  { id: '2', type: 'bank', label: 'Bradesco', sub: 'Ag: 1234-5 · CC: ••••••-0', isDefault: false },
];

const TYPE_LABEL: Record<Method['type'], string> = {
  pix: 'Chave Pix',
  bank: 'Conta bancária',
};

function MethodCard({ method, onSetDefault, onRemove }: {
  method: Method;
  onSetDefault: () => void;
  onRemove: () => void;
}) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  const TYPE_COLOR: Record<Method['type'], string> = {
    pix: colors.turquoise,
    bank: colors.pinOrigin,
  };
  return (
    <View style={s.methodCard}>
      <View style={[s.methodIcon, { backgroundColor: TYPE_COLOR[method.type] + '20', borderColor: TYPE_COLOR[method.type] + '40' }]}>
        <View style={[s.methodIconDot, { backgroundColor: TYPE_COLOR[method.type] }]} />
      </View>
      <View style={s.methodBody}>
        <View style={s.methodTitleRow}>
          <Text style={s.methodLabel}>{method.label}</Text>
          {method.isDefault && (
            <View style={s.defaultBadge}>
              <Text style={s.defaultBadgeText}>Padrão</Text>
            </View>
          )}
        </View>
        <Text style={s.methodSub}>{method.sub}</Text>
        <Text style={[s.methodTypeText, { color: TYPE_COLOR[method.type] }]}>{TYPE_LABEL[method.type]}</Text>
      </View>
      <View style={s.methodActions}>
        {!method.isDefault && (
          <TouchableOpacity style={s.setDefaultBtn} onPress={onSetDefault} activeOpacity={0.7}>
            <Text style={s.setDefaultText}>Tornar padrão</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={s.removeBtn} onPress={onRemove} activeOpacity={0.7}>
          <View style={s.removeDot} />
          <View style={s.removeDot} />
          <View style={s.removeLine} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function PaymentsScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [methods, setMethods] = useState(INITIAL_METHODS);

  const setDefault = (id: string) => {
    setMethods((prev) => prev.map((m) => ({ ...m, isDefault: m.id === id })));
  };

  const remove = (id: string) => {
    setMethods((prev) => prev.filter((m) => m.id !== id));
  };

  return (
    <ScreenBackground>
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Formas de Recebimento</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        {/* Info banner */}
        <View style={s.infoBanner}>
          <View style={s.infoDot} />
          <Text style={s.infoText}>
            Os saques são processados em até 1 dia útil. Certifique-se de que os dados bancários estão corretos.
          </Text>
        </View>

        {/* Active methods */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Contas cadastradas</Text>
          <View style={s.methodsList}>
            {methods.length === 0 ? (
              <View style={s.emptyCard}>
                <Text style={s.emptyText}>Nenhuma conta cadastrada.</Text>
                <Text style={s.emptySub}>Adicione uma conta para receber seus ganhos.</Text>
              </View>
            ) : (
              methods.map((m) => (
                <MethodCard
                  key={m.id}
                  method={m}
                  onSetDefault={() => setDefault(m.id)}
                  onRemove={() => remove(m.id)}
                />
              ))
            )}
          </View>
        </View>

        {/* Add new */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Adicionar conta</Text>
          <View style={s.addCard}>
            <TouchableOpacity style={s.addRow} activeOpacity={0.8}>
              <View style={[s.addIcon, { borderColor: colors.turquoise + '40' }]}>
                <View style={[s.addIconDot, { backgroundColor: colors.turquoise }]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.addLabel}>Adicionar chave Pix</Text>
                <Text style={s.addSub}>CPF, e-mail, telefone ou chave aleatória</Text>
              </View>
              <Text style={s.addChevron}>›</Text>
            </TouchableOpacity>
            <View style={s.addDivider} />
            <TouchableOpacity style={s.addRow} activeOpacity={0.8}>
              <View style={[s.addIcon, { borderColor: colors.pinOrigin + '40' }]}>
                <View style={[s.addIconBar, { backgroundColor: colors.pinOrigin }]} />
                <View style={[s.addIconBar, { backgroundColor: colors.pinOrigin, width: 8 }]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.addLabel}>Adicionar conta bancária</Text>
                <Text style={s.addSub}>TED — qualquer banco</Text>
              </View>
              <Text style={s.addChevron}>›</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Security note */}
        <View style={[s.section, { marginBottom: 40 }]}>
          <View style={s.securityNote}>
            <View style={s.securityDot} />
            <Text style={s.securityText}>
              Seus dados bancários são criptografados e utilizados exclusivamente para transferência dos seus ganhos.
            </Text>
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingBottom: 16 },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 20, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
      backgroundColor: c.authSurface,
    },
    backBtn: { padding: 4 },
    backText: { fontSize: 28, color: c.text, lineHeight: 32 },
    headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'center' },

    infoBanner: {
      flexDirection: 'row', alignItems: 'flex-start',
      margin: 20, marginBottom: 0,
      backgroundColor: c.turquoise + '12',
      borderRadius: 12, borderWidth: 1, borderColor: c.turquoise + '30',
      padding: 14,
    },
    infoDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.turquoise, marginRight: 10, marginTop: 3, flexShrink: 0 },
    infoText: { flex: 1, fontSize: 12, color: c.authTextSecondary, lineHeight: 18 },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    methodsList: { gap: 10 },
    methodCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      padding: 14, flexDirection: 'row', alignItems: 'flex-start',
    },
    methodIcon: {
      width: 40, height: 40, borderRadius: 12,
      borderWidth: 1, alignItems: 'center', justifyContent: 'center',
      marginRight: 12, flexShrink: 0,
    },
    methodIconDot: { width: 14, height: 14, borderRadius: 7 },
    methodBody: { flex: 1 },
    methodTitleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 3 },
    methodLabel: { fontSize: 14, fontWeight: '600', color: c.text, flex: 1 },
    defaultBadge: {
      backgroundColor: c.turquoise + '20',
      borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2,
      borderWidth: 1, borderColor: c.turquoise + '40', marginLeft: 6,
    },
    defaultBadgeText: { fontSize: 10, fontWeight: '700', color: c.turquoise },
    methodSub: { fontSize: 12, color: c.authPlaceholder, marginBottom: 4 },
    methodTypeText: { fontSize: 11, fontWeight: '700' },
    methodActions: { alignItems: 'flex-end', gap: 8, marginLeft: 8 },
    setDefaultBtn: {
      borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4,
    },
    setDefaultText: { fontSize: 11, color: c.authTextSecondary },
    removeBtn: { padding: 4, gap: 2, alignItems: 'center' },
    removeDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: c.error },
    removeLine: { width: 12, height: 1.5, backgroundColor: c.error, borderRadius: 1 },

    emptyCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      padding: 24, alignItems: 'center',
    },
    emptyText: { fontSize: 15, fontWeight: '600', color: c.text, marginBottom: 6 },
    emptySub: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center' },

    addCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    addRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    addDivider: { height: 1, backgroundColor: c.authBorder, marginHorizontal: 14 },
    addIcon: {
      width: 36, height: 36, borderRadius: 10,
      borderWidth: 1, alignItems: 'center', justifyContent: 'center',
      marginRight: 12, gap: 4, flexShrink: 0,
    },
    addIconDot: { width: 14, height: 14, borderRadius: 7 },
    addIconBar: { width: 14, height: 2, borderRadius: 1 },
    addLabel: { fontSize: 14, fontWeight: '600', color: c.text, marginBottom: 2 },
    addSub: { fontSize: 12, color: c.authPlaceholder },
    addChevron: { fontSize: 20, color: c.authTextSecondary, lineHeight: 24 },

    securityNote: {
      flexDirection: 'row', alignItems: 'flex-start',
      backgroundColor: c.authSurface,
      borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      padding: 14,
    },
    securityDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.turquoise, marginRight: 10, marginTop: 3, flexShrink: 0 },
    securityText: { flex: 1, fontSize: 12, color: c.authTextSecondary, lineHeight: 18 },
  });
}
