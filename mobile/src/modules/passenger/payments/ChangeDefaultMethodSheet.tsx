import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, Pressable, ActivityIndicator } from 'react-native';
import { CreditCard, QrCode, Wallet, Banknote, Check } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';
import { PassengerCardDto, RidePaymentMethod } from './payment.types';

interface Option {
  metodo: RidePaymentMethod;
  label: string;
  sub?: string;
  icon: any;
}

interface Props {
  visible: boolean;
  cards: PassengerCardDto[];
  aceitaDinheiro: boolean;
  current: RidePaymentMethod | null;
  onClose: () => void;
  // cardId só é relevante quando metodo é CARTAO_CREDITO — precisa marcar
  // aquele cartão específico como principal junto (é o que a corrida de
  // fato vai cobrar).
  onSelect: (metodo: RidePaymentMethod, cardId?: string) => Promise<void>;
}

// Bottom sheet de escolha do Método Padrão (Tela Forma de Pagamento, Seção
// 1). Cada cartão salvo já sabe se é Crédito ou Débito (escolhido no
// cadastro, ver AddCardSheet/PassengerCardToken.tipo) — selecioná-lo aqui
// marca esse mesmo cartão como principal E aponta o método padrão pro
// CARTAO_CREDITO/CARTAO_DEBITO correspondente.
export default function ChangeDefaultMethodSheet({ visible, cards, aceitaDinheiro, current, onClose, onSelect }: Props) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  useHideStatusBarOnVisible(visible);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const handlePick = async (metodo: RidePaymentMethod, cardId?: string) => {
    const key = cardId ?? metodo;
    setSavingKey(key);
    try {
      await onSelect(metodo, cardId);
      onClose();
    } finally {
      setSavingKey(null);
    }
  };

  const options: Option[] = [
    { metodo: 'CARTEIRA_DIGITAL', label: 'Carteira TechDriver', sub: 'Usa o saldo disponível', icon: Wallet },
    { metodo: 'PIX', label: 'Pix', sub: 'QR Code gerado na hora', icon: QrCode },
    ...(aceitaDinheiro ? [{ metodo: 'DINHEIRO' as RidePaymentMethod, label: 'Dinheiro', icon: Banknote }] : []),
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} />
      <View style={s.sheetWrap}>
        <View style={s.sheet}>
          <View style={s.handle} />
          <Text style={s.headerTitle}>Método padrão</Text>
          <Text style={s.headerSub}>Usado automaticamente sempre que você solicitar uma corrida.</Text>

          {cards.length > 0 && (
            <>
              <Text style={s.sectionLabel}>Cartões</Text>
              {cards.map((card) => {
                const cardMetodo: RidePaymentMethod = card.tipo === 'DEBITO' ? 'CARTAO_DEBITO' : 'CARTAO_CREDITO';
                const selected = current === cardMetodo && card.isPrincipal;
                const busy = savingKey === card.id;
                return (
                  <TouchableOpacity
                    key={card.id}
                    style={[s.optionRow, selected && s.optionRowSelected]}
                    onPress={() => handlePick(cardMetodo, card.id)}
                    activeOpacity={0.75}
                    disabled={!!savingKey}
                  >
                    <View style={s.optionIcon}><CreditCard size={18} color={colors.turquoise} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.optionLabel}>{card.brand ?? 'Cartão'} •••• {card.last4}</Text>
                      <Text style={s.optionSub}>{card.tipo === 'DEBITO' ? 'Débito' : 'Crédito'}{card.holderName ? ` · ${card.holderName}` : ''}</Text>
                    </View>
                    {busy ? <ActivityIndicator size="small" color={colors.turquoise} /> : selected ? <Check size={18} color={colors.turquoise} /> : null}
                  </TouchableOpacity>
                );
              })}
            </>
          )}

          <Text style={s.sectionLabel}>Outros métodos</Text>
          {options.map((opt) => {
            const selected = current === opt.metodo;
            const busy = savingKey === opt.metodo;
            return (
              <TouchableOpacity
                key={opt.metodo}
                style={[s.optionRow, selected && s.optionRowSelected]}
                onPress={() => handlePick(opt.metodo)}
                activeOpacity={0.75}
                disabled={!!savingKey}
              >
                <View style={s.optionIcon}><opt.icon size={18} color={colors.turquoise} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.optionLabel}>{opt.label}</Text>
                  {!!opt.sub && <Text style={s.optionSub}>{opt.sub}</Text>}
                </View>
                {busy ? <ActivityIndicator size="small" color={colors.turquoise} /> : selected ? <Check size={18} color={colors.turquoise} /> : null}
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity style={s.cancelBtn} onPress={onClose} activeOpacity={0.8} disabled={!!savingKey}>
            <Text style={s.cancelBtnText}>Fechar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
    sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
    sheet: {
      backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28,
      paddingHorizontal: 22, paddingTop: 10, paddingBottom: 28,
      shadowColor: '#000', shadowOffset: { width: 0, height: -6 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 12,
    },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.authBorder, alignSelf: 'center', marginBottom: 16 },
    headerTitle: { fontSize: 16, fontWeight: '700', color: c.text, marginBottom: 4 },
    headerSub: { fontSize: 12, color: c.authTextSecondary, marginBottom: 18 },

    sectionLabel: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10, marginTop: 14 },

    optionRow: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      backgroundColor: c.authSurface + 'A8', borderRadius: 14, borderWidth: 1.5, borderColor: 'transparent',
      padding: 14, marginBottom: 8,
    },
    optionRowSelected: { borderColor: c.turquoise },
    optionIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.turquoise + '18', alignItems: 'center', justifyContent: 'center' },
    optionLabel: { fontSize: 14, fontWeight: '600', color: c.text },
    optionSub: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 2 },

    cancelBtn: { paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: c.authSurface + 'A8', marginTop: 8 },
    cancelBtnText: { fontSize: 14, fontWeight: '600', color: c.authTextSecondary },
  });
}
