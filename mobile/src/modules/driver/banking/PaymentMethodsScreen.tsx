import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl, LayoutAnimation, Platform, UIManager } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Landmark, Send, Star, Pencil, Trash2, ChevronDown } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, Modal } from '@shared/components';
import {
  paymentMethodsService, BankAccount, PixKey, BankAccountType, PixKeyType,
  CreateBankAccountInput, CreatePixKeyInput,
} from '@modules/driver/services/paymentMethods.service';
import AddBankAccountSheet from './AddBankAccountSheet';
import AddPixKeySheet from './AddPixKeySheet';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const ACCOUNT_TYPE_LABEL: Record<BankAccountType, string> = { CORRENTE: 'Conta Corrente', POUPANCA: 'Conta Poupança' };
const PIX_TYPE_LABEL: Record<PixKeyType, string> = { CPF: 'CPF', EMAIL: 'E-mail', PHONE: 'Telefone', RANDOM: 'Chave Aleatória' };

function maskAccountNumber(account: string): string {
  const digits = account.replace(/\D/g, '');
  return digits.length > 4 ? `****${digits.slice(-4)}` : account;
}

function last4(account: string): string {
  const digits = account.replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : digits;
}

function maskPixValue(type: PixKeyType, value: string): string {
  if (type === 'EMAIL') {
    const [user, domain] = value.split('@');
    if (!domain) return value;
    return `${user.slice(0, Math.min(4, user.length))}****@${domain}`;
  }
  if (type === 'CPF') {
    const digits = value.replace(/\D/g, '');
    return digits.length >= 11 ? `***.***.**${digits.slice(9, 11)}` : value;
  }
  if (type === 'PHONE') {
    const digits = value.replace(/\D/g, '');
    return digits.length >= 4 ? `(**) *****-${digits.slice(-4)}` : value;
  }
  return value.length > 8 ? `${value.slice(0, 8)}****` : value;
}

type ConfirmAction =
  | { type: 'delete-bank'; id: string; label: string }
  | { type: 'principal-bank'; id: string; label: string }
  | { type: 'delete-pix'; id: string; label: string }
  | { type: 'principal-pix'; id: string; label: string };

export default function PaymentMethodsScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;

  const [bankAccounts, setBankAccounts] = useState<BankAccount[] | null>(null);
  const [pixKeys, setPixKeys] = useState<PixKey[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [expandedBankId, setExpandedBankId] = useState<string | null>(null);
  const [expandedPixId, setExpandedPixId] = useState<string | null>(null);

  const [bankSheetVisible, setBankSheetVisible] = useState(false);
  const [editingBank, setEditingBank] = useState<BankAccount | null>(null);
  const [pixSheetVisible, setPixSheetVisible] = useState(false);
  const [editingPix, setEditingPix] = useState<PixKey | null>(null);

  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    try {
      const [banks, pix] = await Promise.all([paymentMethodsService.listBankAccounts(), paymentMethodsService.listPixKeys()]);
      setBankAccounts(banks);
      setPixKeys(pix);
    } catch {
      setBankAccounts([]);
      setPixKeys([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleRefresh = useCallback(() => { setRefreshing(true); load(); }, [load]);

  const principalBank = useMemo(() => bankAccounts?.find((a) => a.isPrincipal) ?? null, [bankAccounts]);

  const toggleBank = useCallback((id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedBankId((prev) => (prev === id ? null : id));
  }, []);
  const togglePix = useCallback((id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedPixId((prev) => (prev === id ? null : id));
  }, []);

  const handleCreateBank = async (input: CreateBankAccountInput) => {
    if (editingBank) await paymentMethodsService.updateBankAccount(editingBank.id, input);
    else await paymentMethodsService.createBankAccount(input);
    setBankSheetVisible(false);
    setEditingBank(null);
    await load();
  };

  const handleCreatePix = async (input: CreatePixKeyInput) => {
    if (editingPix) await paymentMethodsService.updatePixKey(editingPix.id, input);
    else await paymentMethodsService.createPixKey(input);
    setPixSheetVisible(false);
    setEditingPix(null);
    await load();
  };

  const runConfirmedAction = async () => {
    if (!confirmAction) return;
    setConfirming(true);
    setErrorMsg(null);
    try {
      if (confirmAction.type === 'delete-bank') await paymentMethodsService.deleteBankAccount(confirmAction.id);
      else if (confirmAction.type === 'principal-bank') await paymentMethodsService.setPrincipalBankAccount(confirmAction.id);
      else if (confirmAction.type === 'delete-pix') await paymentMethodsService.deletePixKey(confirmAction.id);
      else if (confirmAction.type === 'principal-pix') await paymentMethodsService.setPrincipalPixKey(confirmAction.id);
      setConfirmAction(null);
      await load();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message ?? 'Não foi possível concluir a operação. Tente novamente.');
    } finally {
      setConfirming(false);
    }
  };

  const loadingAll = loading && bankAccounts === null;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.turquoise} />}
        >
          <ScreenHeader
            title="Formas de Recebimento"
            subtitle="Gerencie suas contas bancárias e chaves PIX para recebimento."
            onBack={() => navigation.goBack()}
          />

          {loadingAll ? (
            <View style={s.loadingWrap}><ActivityIndicator color={colors.turquoise} /></View>
          ) : (
          <>
            {/* Resumo — Conta Principal Ativa */}
            <View style={s.heroWrap}>
              <Text style={s.heroLabel}>Conta Principal Ativa</Text>
              {principalBank ? (
                <>
                  <View style={s.heroTitleRow}>
                    <Text style={s.heroValue}>{principalBank.bankName}</Text>
                    <View style={s.principalBadge}><Text style={s.principalBadgeText}>Principal</Text></View>
                  </View>
                  <Text style={s.heroSub}>
                    {ACCOUNT_TYPE_LABEL[principalBank.accountType]} · Final {last4(principalBank.account)}
                  </Text>
                </>
              ) : (
                <Text style={s.heroEmpty}>Nenhuma conta bancária cadastrada ainda.</Text>
              )}
            </View>

            {/* Ações rápidas */}
            <View style={s.actionsRow}>
              <QuickAction icon={Landmark} label="Adicionar Conta" onPress={() => { setEditingBank(null); setBankSheetVisible(true); }} colors={colors} theme={theme} />
              <QuickAction icon={Send} label="Adicionar PIX" onPress={() => { setEditingPix(null); setPixSheetVisible(true); }} colors={colors} theme={theme} />
            </View>

            {/* Contas Bancárias */}
            <Text style={s.sectionTitle}>Contas Bancárias</Text>
            {bankAccounts && bankAccounts.length > 0 ? (
              <View style={{ marginBottom: 36 }}>
                {bankAccounts.map((acc, i) => (
                  <View key={acc.id}>
                    {i > 0 && <View style={{ height: 22 }} />}
                    <BankAccountRow
                      account={acc}
                      expanded={expandedBankId === acc.id}
                      onToggle={() => toggleBank(acc.id)}
                      onEdit={() => { setEditingBank(acc); setBankSheetVisible(true); }}
                      onDelete={() => setConfirmAction({ type: 'delete-bank', id: acc.id, label: `Excluir ${acc.bankName}?` })}
                      onSetPrincipal={() => setConfirmAction({ type: 'principal-bank', id: acc.id, label: `Definir ${acc.bankName} como conta principal?` })}
                      colors={colors} theme={theme}
                    />
                  </View>
                ))}
              </View>
            ) : (
              <Text style={[s.heroEmpty, { marginBottom: 36 }]}>Nenhuma conta bancária cadastrada.</Text>
            )}

            {/* Chaves PIX */}
            <Text style={s.sectionTitle}>Chaves PIX</Text>
            {pixKeys && pixKeys.length > 0 ? (
              <View>
                {pixKeys.map((k, i) => (
                  <View key={k.id}>
                    {i > 0 && <View style={{ height: 22 }} />}
                    <PixKeyRow
                      pixKey={k}
                      expanded={expandedPixId === k.id}
                      onToggle={() => togglePix(k.id)}
                      onEdit={() => { setEditingPix(k); setPixSheetVisible(true); }}
                      onDelete={() => setConfirmAction({ type: 'delete-pix', id: k.id, label: 'Excluir esta chave Pix?' })}
                      onSetPrincipal={() => setConfirmAction({ type: 'principal-pix', id: k.id, label: 'Definir esta chave como Pix principal?' })}
                      colors={colors} theme={theme}
                    />
                  </View>
                ))}
              </View>
            ) : (
              <Text style={s.heroEmpty}>Nenhuma chave Pix cadastrada.</Text>
            )}
          </>
          )}
        </ScrollView>
      </SafeAreaView>

      <AddBankAccountSheet
        visible={bankSheetVisible}
        initial={editingBank}
        onClose={() => { setBankSheetVisible(false); setEditingBank(null); }}
        onSubmit={handleCreateBank}
      />
      <AddPixKeySheet
        visible={pixSheetVisible}
        initial={editingPix}
        onClose={() => { setPixSheetVisible(false); setEditingPix(null); }}
        onSubmit={handleCreatePix}
      />

      {/* Confirmação de segurança (BR-REC-011) antes de excluir ou trocar principal */}
      <Modal
        visible={!!confirmAction}
        title="Confirmar alteração"
        message={confirmAction?.label ?? ''}
        onClose={() => { if (!confirming) { setConfirmAction(null); setErrorMsg(null); } }}
        onConfirm={runConfirmedAction}
        confirmLabel={confirming ? 'Confirmando…' : 'Confirmar'}
      >
        {errorMsg && <Text style={{ color: colors.error, fontSize: 12, marginTop: -8, marginBottom: 8 }}>{errorMsg}</Text>}
      </Modal>
    </ScreenBackground>
  );
}

function QuickAction({ icon: Icon, label, onPress, colors, theme }: { icon: any; label: string; onPress: () => void; colors: ThemeColors; theme: ThemeMode }) {
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  return (
    <TouchableOpacity style={s.quickAction} onPress={onPress} activeOpacity={0.75}>
      <View style={s.quickIconBadge}><Icon size={19} color={colors.turquoise} /></View>
      <Text style={s.quickLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

interface BankRowProps {
  account: BankAccount; expanded: boolean; onToggle: () => void;
  onEdit: () => void; onDelete: () => void; onSetPrincipal: () => void; colors: ThemeColors; theme: ThemeMode;
}
const BankAccountRow = React.memo(function BankAccountRow({ account, expanded, onToggle, onEdit, onDelete, onSetPrincipal, colors, theme }: BankRowProps) {
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  return (
    <TouchableOpacity activeOpacity={0.6} onPress={onToggle}>
      <View style={s.rowTop}>
        <Text style={s.rowTitle} numberOfLines={1}>{account.bankName}</Text>
        {account.isPrincipal ? (
          <Text style={s.principalText}>Principal</Text>
        ) : (
          <Text style={s.secondaryText}>Secundária</Text>
        )}
      </View>
      <Text style={s.rowSub}>{ACCOUNT_TYPE_LABEL[account.accountType]}</Text>
      <Text style={s.rowSub}>Agência {account.agency} · Conta {maskAccountNumber(account.account)}</Text>
      <Text style={s.rowMuted}>{account.holderName}</Text>

      <View style={s.expandHint}><ChevronDown size={14} color={colors.authPlaceholder} style={expanded ? s.chevronUp : undefined} /></View>

      {expanded && (
        <View style={s.actionsExpanded}>
          <RowAction icon={Pencil} label="Editar" onPress={onEdit} colors={colors} textColor={accentText} />
          {!account.isPrincipal && <RowAction icon={Star} label="Definir Principal" onPress={onSetPrincipal} colors={colors} textColor={accentText} />}
          <RowAction icon={Trash2} label="Excluir" onPress={onDelete} colors={colors} textColor={accentText} destructive />
        </View>
      )}
    </TouchableOpacity>
  );
});

interface PixRowProps {
  pixKey: PixKey; expanded: boolean; onToggle: () => void;
  onEdit: () => void; onDelete: () => void; onSetPrincipal: () => void; colors: ThemeColors; theme: ThemeMode;
}
const PixKeyRow = React.memo(function PixKeyRow({ pixKey, expanded, onToggle, onEdit, onDelete, onSetPrincipal, colors, theme }: PixRowProps) {
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  return (
    <TouchableOpacity activeOpacity={0.6} onPress={onToggle}>
      <View style={s.rowTop}>
        <Text style={s.rowTitle}>{PIX_TYPE_LABEL[pixKey.keyType]}</Text>
        {pixKey.isPrincipal ? (
          <Text style={s.principalText}>Principal</Text>
        ) : (
          <Text style={s.secondaryText}>Secundária</Text>
        )}
      </View>
      <Text style={s.rowSub}>{maskPixValue(pixKey.keyType, pixKey.keyValue)}</Text>

      <View style={s.expandHint}><ChevronDown size={14} color={colors.authPlaceholder} style={expanded ? s.chevronUp : undefined} /></View>

      {expanded && (
        <View style={s.actionsExpanded}>
          <RowAction icon={Pencil} label="Editar" onPress={onEdit} colors={colors} textColor={accentText} />
          {!pixKey.isPrincipal && <RowAction icon={Star} label="Definir Principal" onPress={onSetPrincipal} colors={colors} textColor={accentText} />}
          <RowAction icon={Trash2} label="Excluir" onPress={onDelete} colors={colors} textColor={accentText} destructive />
        </View>
      )}
    </TouchableOpacity>
  );
});

function RowAction({ icon: Icon, label, onPress, colors, destructive, textColor }: { icon: any; label: string; onPress: () => void; colors: ThemeColors; destructive?: boolean; textColor?: string }) {
  const iconColor = destructive ? colors.error : colors.turquoise;
  const labelColor = destructive ? colors.error : (textColor ?? colors.turquoise);
  return (
    <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} onPress={onPress} activeOpacity={0.7}>
      <Icon size={13} color={iconColor} />
      <Text style={{ fontSize: 12.5, fontWeight: '600', color: labelColor }}>{label}</Text>
    </TouchableOpacity>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 48 },
    loadingWrap: { alignItems: 'center', paddingTop: 60 },

    heroWrap: { marginTop: 28, marginBottom: 40 },
    heroLabel: { fontSize: 12, color: c.authTextSecondary, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: '700' },
    heroTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    heroValue: { fontSize: 24, fontWeight: '800', color: textColor },
    heroSub: { fontSize: 13, color: c.authTextSecondary, marginTop: 6 },
    heroEmpty: { fontSize: 13, color: c.authPlaceholder, fontStyle: 'italic' },
    principalBadge: { backgroundColor: c.turquoise + '20', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
    principalBadgeText: { fontSize: 10.5, fontWeight: '700', color: accentText, textTransform: 'uppercase' },

    actionsRow: { flexDirection: 'row', marginBottom: 44 },
    quickAction: { flex: 1, alignItems: 'center', gap: 8 },
    quickIconBadge: { width: 48, height: 48, borderRadius: 24, backgroundColor: c.turquoise + '18', alignItems: 'center', justifyContent: 'center' },
    quickLabel: { fontSize: 11.5, fontWeight: '600', color: textColor, textAlign: 'center' },

    sectionTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 18 },

    rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    rowTitle: { flex: 1, fontSize: 14.5, fontWeight: '700', color: textColor, marginRight: 10 },
    principalText: { fontSize: 11, fontWeight: '700', color: accentText, textTransform: 'uppercase' },
    secondaryText: { fontSize: 11, fontWeight: '600', color: c.authPlaceholder, textTransform: 'uppercase' },
    rowSub: { fontSize: 12.5, color: c.authTextSecondary, marginTop: 5 },
    rowMuted: { fontSize: 11.5, color: c.authPlaceholder, marginTop: 3 },

    expandHint: { alignItems: 'center', paddingTop: 10, paddingBottom: 4 },
    chevronUp: { transform: [{ rotate: '180deg' }] },

    actionsExpanded: { flexDirection: 'row', gap: 22, marginTop: 8 },
  });
}
