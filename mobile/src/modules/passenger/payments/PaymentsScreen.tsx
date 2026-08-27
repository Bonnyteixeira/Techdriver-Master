import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Alert, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  CreditCard, QrCode, Wallet, ShieldCheck, Fingerprint, Plus, Star, Trash2, Pencil, ChevronRight,
} from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { paymentMethodsService } from './payment-methods.service';
import { walletService } from '../wallet/wallet.service';
import { biometrics } from '@core/security/biometrics';
import { secureStorage } from '@core/storage/secureStore';
import { WalletBalanceDto } from '../wallet/wallet.types';
import { PaymentMethodsOverviewDto, PassengerCardDto, PassengerPixKeyDto, PixKeyType, RidePaymentMethod } from './payment.types';
import { resolveDefaultPaymentMethod } from '../services/defaultPaymentMethod';
import AddCardSheet, { TokenizeCardInput } from './AddCardSheet';
import AddPixKeySheet from './AddPixKeySheet';
import ChangeDefaultMethodSheet from './ChangeDefaultMethodSheet';

const PIX_TYPE_LABEL: Record<PixKeyType, string> = { CPF: 'CPF', EMAIL: 'E-mail', PHONE: 'Telefone', RANDOM: 'Chave Aleatória' };
const CARD_TIPO_LABEL: Record<'CREDITO' | 'DEBITO', string> = { CREDITO: 'Cartão de Crédito', DEBITO: 'Cartão de Débito' };
const METHOD_LABEL: Record<RidePaymentMethod, string> = {
  PIX: 'Pix', CARTAO_CREDITO: 'Cartão', CARTAO_DEBITO: 'Cartão', CARTEIRA_DIGITAL: 'Carteira TechDriver', DINHEIRO: 'Dinheiro',
};

const fmtMoeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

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

export default function PaymentsScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const [overview, setOverview] = useState<PaymentMethodsOverviewDto | null>(null);
  const [wallet, setWallet] = useState<WalletBalanceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [cardSheetVisible, setCardSheetVisible] = useState(false);
  const [pixSheetVisible, setPixSheetVisible] = useState(false);
  const [editingPix, setEditingPix] = useState<PassengerPixKeyDto | null>(null);
  const [defaultSheetVisible, setDefaultSheetVisible] = useState(false);
  const [savingAutoUse, setSavingAutoUse] = useState(false);

  const [biometricsAvailable, setBiometricsAvailable] = useState(false);
  const [confirmWithBiometrics, setConfirmWithBiometrics] = useState(false);
  const [savingBiometrics, setSavingBiometrics] = useState(false);

  const load = useCallback(async () => {
    try {
      const [ov, w] = await Promise.all([paymentMethodsService.getOverview(), walletService.getWallet()]);
      setOverview(ov);
      setWallet(w);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  // "Confirmar pagamento com biometria" — mesmo mecanismo local já usado
  // pelo Login com Biometria (core/security/biometrics.ts), mas como
  // preferência independente: o aparelho pode ter Face ID/Touch ID/Digital
  // configurado mesmo sem o login biométrico estar ativado.
  useEffect(() => {
    biometrics.isAvailable().then(setBiometricsAvailable).catch(() => setBiometricsAvailable(false));
    secureStorage.getConfirmPaymentWithBiometrics().then(setConfirmWithBiometrics).catch(() => {});
  }, []);

  const handleToggleConfirmBiometrics = async (next: boolean) => {
    if (savingBiometrics) return;
    if (next && !biometricsAvailable) {
      Alert.alert('Biometria não disponível', 'Nenhuma biometria foi encontrada neste aparelho. Configure Face ID/Touch ID/Digital nas configurações do sistema antes de ativar.');
      return;
    }
    setSavingBiometrics(true);
    setConfirmWithBiometrics(next);
    try {
      await secureStorage.setConfirmPaymentWithBiometrics(next);
    } finally {
      setSavingBiometrics(false);
    }
  };

  const reload = useCallback(async () => { await load(); }, [load]);

  // Regra de negócio central: qual método a corrida vai usar por padrão
  // agora — mesma função que o RideRequestScreen usa pra pré-selecionar de
  // verdade (ver services/defaultPaymentMethod.ts), nunca duas heurísticas
  // diferentes.
  const efetivo = useMemo(() => {
    if (!overview || !wallet) return null;
    return resolveDefaultPaymentMethod({
      metodoPagamentoPadrao: overview.metodoPagamentoPadrao,
      cards: overview.cards,
      aceitaDinheiro: overview.aceitaDinheiro,
      usarCarteiraAutomaticamente: wallet.usarCarteiraAutomaticamente,
      walletBalance: Number(wallet.wallet.balance),
    });
  }, [overview, wallet]);

  const efetivoLabel = useMemo(() => {
    if (!efetivo) return '—';
    if (efetivo.metodo === 'CARTAO_CREDITO' || efetivo.metodo === 'CARTAO_DEBITO') {
      const card = overview?.cards.find((c) => c.id === efetivo.cardId);
      return card ? `${card.brand ?? 'Cartão'} final ${card.last4}` : METHOD_LABEL[efetivo.metodo];
    }
    return METHOD_LABEL[efetivo.metodo];
  }, [efetivo, overview]);

  const handleAddCard = async (input: TokenizeCardInput) => {
    await paymentMethodsService.tokenizeCard(input);
    setCardSheetVisible(false);
    await reload();
  };

  const handleDeleteCard = (card: PassengerCardDto) => {
    Alert.alert('Excluir cartão', `Remover ${card.brand ?? 'cartão'} final ${card.last4}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir', style: 'destructive', onPress: async () => {
          try { await paymentMethodsService.deleteCard(card.id); await reload(); }
          catch (e: any) { Alert.alert('Não foi possível excluir', e?.response?.data?.message ?? 'Tente novamente.'); }
        },
      },
    ]);
  };

  const handleSetPrincipalCard = async (id: string) => {
    try { await paymentMethodsService.definirCartaoPrincipal(id); await reload(); }
    catch (e: any) { Alert.alert('Não foi possível definir como padrão', e?.response?.data?.message ?? 'Tente novamente.'); }
  };

  const handleAddOrEditPix = async (input: { keyType: PixKeyType; keyValue: string }) => {
    if (editingPix) await paymentMethodsService.updatePixKey(editingPix.id, input);
    else await paymentMethodsService.createPixKey(input);
    setPixSheetVisible(false);
    setEditingPix(null);
    await reload();
  };

  const handleDeletePix = (key: PassengerPixKeyDto) => {
    Alert.alert('Excluir chave Pix', `Remover esta chave de ${PIX_TYPE_LABEL[key.keyType]}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir', style: 'destructive', onPress: async () => {
          try { await paymentMethodsService.deletePixKey(key.id); await reload(); }
          catch (e: any) { Alert.alert('Não foi possível excluir', e?.response?.data?.message ?? 'Tente novamente.'); }
        },
      },
    ]);
  };

  const handleSetPrincipalPix = async (id: string) => {
    try { await paymentMethodsService.definirPixPrincipal(id); await reload(); }
    catch (e: any) { Alert.alert('Não foi possível definir como principal', e?.response?.data?.message ?? 'Tente novamente.'); }
  };

  const handleSelectDefault = async (metodo: RidePaymentMethod, cardId?: string) => {
    if (cardId) await paymentMethodsService.definirCartaoPrincipal(cardId);
    await paymentMethodsService.setMetodoPadrao(metodo);
    await reload();
  };

  const handleToggleAutoUse = async (ativo: boolean) => {
    if (!wallet) return;
    setSavingAutoUse(true);
    setWallet({ ...wallet, usarCarteiraAutomaticamente: ativo });
    try {
      await walletService.setUsoAutomatico(ativo);
    } catch {
      setWallet((prev) => (prev ? { ...prev, usarCarteiraAutomaticamente: !ativo } : prev));
      Alert.alert('Carteira', 'Não foi possível salvar essa preferência agora. Tente novamente.');
    } finally {
      setSavingAutoUse(false);
    }
  };

  const semMetodos = !!overview && overview.cards.length === 0 && overview.pixKeys.length === 0;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
          <ScreenHeader title="Forma de Pagamento" subtitle="Gerencie seus métodos de pagamento." onBack={() => navigation.goBack()} />

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : failed || !overview || !wallet ? (
            <View style={s.centerBox}>
              <Text style={s.stateTitle}>Não foi possível carregar suas formas de pagamento</Text>
              <TouchableOpacity style={s.retryBtn} onPress={() => { setLoading(true); load().finally(() => setLoading(false)); }} activeOpacity={0.85}>
                <Text style={s.retryBtnText}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {/* Seção 1 — Método Padrão */}
              <View style={s.heroCard}>
                <Text style={s.heroLabel}>Método Padrão</Text>
                <Text style={s.heroValue}>{efetivoLabel}</Text>
                <Text style={s.heroHint}>Usado primeiro sempre que você solicitar uma corrida.</Text>
                <TouchableOpacity style={s.heroBtn} onPress={() => setDefaultSheetVisible(true)} activeOpacity={0.85}>
                  <Text style={s.heroBtnText}>Alterar</Text>
                </TouchableOpacity>
              </View>

              {/* Estado vazio — nenhum cartão nem Pix cadastrado ainda. Só um
                  aviso pontual: Carteira/Histórico/Biometria/Segurança
                  continuam sempre visíveis logo abaixo, nunca escondidos. */}
              {semMetodos && (
                <View style={s.emptyBanner}>
                  <Text style={s.emptyBannerText}>Nenhuma forma de pagamento cadastrada.</Text>
                  <View style={s.emptyBannerActions}>
                    <TouchableOpacity style={s.emptyBannerBtn} onPress={() => setCardSheetVisible(true)} activeOpacity={0.85}>
                      <Text style={s.emptyBannerBtnText}>Adicionar Cartão</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.emptyBannerBtn, s.emptyBannerBtnGhost]}
                      onPress={() => { setEditingPix(null); setPixSheetVisible(true); }}
                      activeOpacity={0.85}
                    >
                      <Text style={[s.emptyBannerBtnText, s.emptyBannerBtnTextGhost]}>Adicionar Chave Pix</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Seção 2 — Cartões */}
              <SectionHeader title="Cartões" onAdd={() => setCardSheetVisible(true)} addLabel="Adicionar Cartão" />
              {overview.cards.length === 0 ? (
                <Text style={s.emptyHint}>Nenhum cartão cadastrado.</Text>
              ) : (
                overview.cards.map((card) => (
                  <CardRow
                    key={card.id}
                    card={card}
                    onSetPrincipal={() => handleSetPrincipalCard(card.id)}
                    onDelete={() => handleDeleteCard(card)}
                    colors={colors}
                    theme={theme}
                  />
                ))
              )}

              {/* Seção 3 — Pix */}
              <SectionHeader title="Pix" onAdd={() => { setEditingPix(null); setPixSheetVisible(true); }} addLabel="Adicionar Chave Pix" />
              <Text style={s.sectionSub}>Usadas só para reembolsos, estornos e cashback.</Text>
              {overview.pixKeys.length === 0 ? (
                <Text style={s.emptyHint}>Nenhuma chave Pix cadastrada.</Text>
              ) : (
                overview.pixKeys.map((key) => (
                  <PixRow
                    key={key.id}
                    pixKey={key}
                    onEdit={() => { setEditingPix(key); setPixSheetVisible(true); }}
                    onSetPrincipal={() => handleSetPrincipalPix(key.id)}
                    onDelete={() => handleDeletePix(key)}
                    colors={colors}
                    theme={theme}
                  />
                ))
              )}

              {/* Seção 4 — Carteira TechDriver */}
              <Text style={s.sectionTitle}>Carteira TechDriver</Text>
              <View style={s.walletCard}>
                <Text style={s.walletLabel}>Saldo Atual</Text>
                <Text style={s.walletValue}>{fmtMoeda(Number(wallet.wallet.balance))}</Text>
                <View style={s.walletDivider} />
                <View style={s.walletRow}>
                  <View style={{ flex: 1, marginRight: 12 }}>
                    <Text style={s.walletRowLabel}>Usar saldo automaticamente</Text>
                    <Text style={s.walletRowHint}>Quando o saldo cobrir o valor da corrida, a Carteira é usada antes de qualquer outro método.</Text>
                  </View>
                  <Switch
                    value={wallet.usarCarteiraAutomaticamente}
                    onValueChange={handleToggleAutoUse}
                    disabled={savingAutoUse}
                    trackColor={{ false: colors.authBorder, true: colors.turquoise + '88' }}
                    thumbColor={wallet.usarCarteiraAutomaticamente ? colors.turquoise : colors.authSurface}
                  />
                </View>
              </View>

              {/* Seção 5 — Histórico Financeiro */}
              <TouchableOpacity style={s.historyBtn} onPress={() => navigation.navigate(Routes.PASSENGER_WALLET)} activeOpacity={0.8}>
                <Wallet size={16} color={colors.turquoise} />
                <Text style={s.historyBtnText}>Ver Histórico Financeiro</Text>
                <ChevronRight size={16} color={colors.authPlaceholder} />
              </TouchableOpacity>

              {/* Biometria — reaproveita o mesmo mecanismo já usado no Login
                  com Biometria (core/security/biometrics.ts); aqui é uma
                  confirmação local antes de finalizar o pagamento de uma
                  corrida (ConfirmPaymentScreen), não um novo cadastro. */}
              <View style={s.biometryRow}>
                <Fingerprint size={16} color={colors.authTextSecondary} />
                <View style={{ flex: 1 }}>
                  <Text style={s.biometryText}>Confirmar pagamento com biometria</Text>
                  {!biometricsAvailable && <Text style={s.biometryHint}>Indisponível neste aparelho</Text>}
                </View>
                <Switch
                  value={confirmWithBiometrics}
                  onValueChange={handleToggleConfirmBiometrics}
                  disabled={savingBiometrics}
                  trackColor={{ false: colors.authBorder, true: colors.turquoise + '88' }}
                  thumbColor={confirmWithBiometrics ? colors.turquoise : colors.authSurface}
                />
              </View>

              {/* Segurança */}
              <View style={s.securityNote}>
                <ShieldCheck size={16} color={colors.turquoise} />
                <Text style={s.securityText}>Seus dados são protegidos e armazenados com segurança.</Text>
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <AddCardSheet visible={cardSheetVisible} onClose={() => setCardSheetVisible(false)} onSubmit={handleAddCard} />
      <AddPixKeySheet
        visible={pixSheetVisible}
        initial={editingPix}
        onClose={() => { setPixSheetVisible(false); setEditingPix(null); }}
        onSubmit={handleAddOrEditPix}
      />
      {overview && (
        <ChangeDefaultMethodSheet
          visible={defaultSheetVisible}
          cards={overview.cards}
          aceitaDinheiro={overview.aceitaDinheiro}
          current={overview.metodoPagamentoPadrao}
          onClose={() => setDefaultSheetVisible(false)}
          onSelect={handleSelectDefault}
        />
      )}
    </ScreenBackground>
  );
}

function SectionHeader({ title, onAdd, addLabel }: { title: string; onAdd: () => void; addLabel: string }) {
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  return (
    <View style={s.sectionHeaderRow}>
      <Text style={s.sectionTitle}>{title}</Text>
      <TouchableOpacity style={s.addChip} onPress={onAdd} activeOpacity={0.8}>
        <Plus size={13} color={colors.turquoise} />
        <Text style={s.addChipText}>{addLabel}</Text>
      </TouchableOpacity>
    </View>
  );
}

function CardRow({ card, onSetPrincipal, onDelete, colors, theme }: {
  card: PassengerCardDto; onSetPrincipal: () => void; onDelete: () => void; colors: ThemeColors; theme: ThemeMode;
}) {
  const s = createStyles(colors, theme);
  return (
    <View style={s.row}>
      <View style={s.rowIcon}><CreditCard size={17} color={colors.avatarPurple} /></View>
      <View style={{ flex: 1 }}>
        <View style={s.rowTop}>
          <Text style={s.rowTitle}>{card.brand ?? 'Cartão'} •••• {card.last4}</Text>
          {card.isPrincipal && <View style={s.defaultBadge}><Text style={s.defaultBadgeText}>Padrão</Text></View>}
        </View>
        <Text style={s.rowSub}>{CARD_TIPO_LABEL[card.tipo]}</Text>
        {!!card.holderName && <Text style={s.rowSub}>{card.holderName}</Text>}
        {(card.expMonth && card.expYear) ? (
          <Text style={s.rowSub}>Validade {String(card.expMonth).padStart(2, '0')}/{String(card.expYear).slice(-2)}</Text>
        ) : null}
      </View>
      <View style={s.rowActions}>
        {!card.isPrincipal && (
          <TouchableOpacity onPress={onSetPrincipal} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Star size={16} color={colors.turquoise} />
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={onDelete} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Trash2 size={16} color={colors.error} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function PixRow({ pixKey, onEdit, onSetPrincipal, onDelete, colors, theme }: {
  pixKey: PassengerPixKeyDto; onEdit: () => void; onSetPrincipal: () => void; onDelete: () => void; colors: ThemeColors; theme: ThemeMode;
}) {
  const s = createStyles(colors, theme);
  return (
    <View style={s.row}>
      <View style={s.rowIcon}><QrCode size={17} color={colors.turquoise} /></View>
      <View style={{ flex: 1 }}>
        <View style={s.rowTop}>
          <Text style={s.rowTitle}>{PIX_TYPE_LABEL[pixKey.keyType]}</Text>
          {pixKey.isPrincipal && <View style={s.defaultBadge}><Text style={s.defaultBadgeText}>Principal</Text></View>}
        </View>
        <Text style={s.rowSub}>{maskPixValue(pixKey.keyType, pixKey.keyValue)}</Text>
      </View>
      <View style={s.rowActions}>
        <TouchableOpacity onPress={onEdit} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Pencil size={15} color={colors.authTextSecondary} />
        </TouchableOpacity>
        {!pixKey.isPrincipal && (
          <TouchableOpacity onPress={onSetPrincipal} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Star size={16} color={colors.turquoise} />
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={onDelete} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Trash2 size={16} color={colors.error} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 48, paddingBottom: 48 },
    centerBox: { paddingVertical: 60, alignItems: 'center' },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 16, textAlign: 'center', paddingHorizontal: 20 },
    retryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingHorizontal: 24, paddingVertical: 14 },
    retryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },

    heroCard: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 20, borderWidth: 1, borderColor: c.turquoise + '30',
      padding: 22, marginTop: 6, marginBottom: 36, alignItems: 'center',
    },
    heroLabel: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
    heroValue: { fontSize: 22, fontWeight: '800', color: textColor, marginBottom: 6, textAlign: 'center' },
    heroHint: { fontSize: 12, color: c.authPlaceholder, textAlign: 'center', marginBottom: 16 },
    heroBtn: { paddingHorizontal: 22, paddingVertical: 11, borderRadius: 12, borderWidth: 1.5, borderColor: c.turquoise },
    heroBtnText: { fontSize: 13, fontWeight: '700', color: accentText },

    emptyBanner: {
      backgroundColor: c.authSurface + 'A8', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 32,
    },
    emptyBannerText: { fontSize: 13, fontWeight: '600', color: textColor, marginBottom: 12 },
    emptyBannerActions: { flexDirection: 'row', gap: 10 },
    emptyBannerBtn: { flex: 1, backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
    emptyBannerBtnGhost: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: c.turquoise },
    emptyBannerBtnText: { fontSize: 12, fontWeight: '700', color: c.black },
    emptyBannerBtnTextGhost: { color: accentText },

    sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 6 },
    sectionTitle: { fontSize: 15, fontWeight: '700', color: textColor },
    sectionSub: { fontSize: 11.5, color: c.authPlaceholder, marginBottom: 14 },
    addChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: c.turquoise + '14', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
    addChipText: { fontSize: 11.5, fontWeight: '700', color: accentText },

    emptyHint: { fontSize: 12.5, color: c.authPlaceholder, marginBottom: 24, fontStyle: 'italic' },

    row: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
    rowIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: c.authSurface + 'A8', alignItems: 'center', justifyContent: 'center', marginRight: 12, flexShrink: 0 },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    rowTitle: { fontSize: 14, fontWeight: '700', color: textColor },
    rowSub: { fontSize: 12, color: c.authTextSecondary, marginTop: 3 },
    defaultBadge: { backgroundColor: c.turquoise + '20', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
    defaultBadgeText: { fontSize: 9.5, fontWeight: '700', color: accentText, textTransform: 'uppercase' },
    rowActions: { flexDirection: 'row', alignItems: 'center', gap: 14, marginLeft: 8 },

    walletCard: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 18, borderWidth: 1, borderColor: c.authBorder,
      padding: 18, marginTop: 4, marginBottom: 24,
    },
    walletLabel: { fontSize: 11, color: c.authTextSecondary, marginBottom: 6 },
    walletValue: { fontSize: 26, fontWeight: '800', color: textColor },
    walletDivider: { height: 1, backgroundColor: c.authBorder, marginVertical: 16 },
    walletRow: { flexDirection: 'row', alignItems: 'center' },
    walletRowLabel: { fontSize: 13.5, fontWeight: '600', color: textColor, marginBottom: 4 },
    walletRowHint: { fontSize: 11, color: c.authPlaceholder, lineHeight: 15 },

    historyBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      backgroundColor: c.authSurface + 'A8', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14,
      marginBottom: 16,
    },
    historyBtnText: { flex: 1, fontSize: 13.5, fontWeight: '700', color: textColor },

    biometryRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4, marginBottom: 20 },
    biometryText: { fontSize: 12.5, fontWeight: '600', color: textColor },
    biometryHint: { fontSize: 10.5, color: c.authPlaceholder, marginTop: 2 },

    securityNote: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      backgroundColor: c.turquoise + '10', borderRadius: 12, borderWidth: 1, borderColor: c.turquoise + '30',
      padding: 14,
    },
    securityText: { flex: 1, fontSize: 12, color: c.authTextSecondary, lineHeight: 17 },
  });
}
