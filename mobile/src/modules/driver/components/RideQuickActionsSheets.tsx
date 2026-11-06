import React from 'react';
import { Text, TouchableOpacity, StyleSheet, ActivityIndicator, Platform } from 'react-native';
import { spacing, typography, useTheme, ThemeColors } from '@shared/theme';
import { Modal } from '@shared/components';
import { CorridaMensagemTexto, MENSAGEM_RAPIDA_LABEL } from '../types/rideAccepted.types';
import { RideQuickActions } from '../rides/useRideQuickActions';

// Card 02 — sheets de Mensagem Rápida e Navegar, montados uma única vez em
// RideAcceptedContainer (fora do card em si) pra ficarem acessíveis tanto
// pelos botões de dentro do card quanto pelos botões flutuantes de depois do
// auto-recolhimento — ver useRideQuickActions.
export default function RideQuickActionsSheets({ qa }: { qa: RideQuickActions }) {
  const { colors } = useTheme();
  const s = createStyles(colors);

  return (
    <>
      <Modal visible={qa.sheet === 'mensagens'} title="Mensagem Rápida" onClose={() => qa.setSheet(null)} cancelLabel="Fechar">
        {(Object.keys(MENSAGEM_RAPIDA_LABEL) as CorridaMensagemTexto[]).map((texto) => (
          <TouchableOpacity key={texto} style={s.option} onPress={() => qa.handleEnviarMensagem(texto)} disabled={!!qa.enviando} activeOpacity={0.8}>
            <Text style={s.optionText}>{MENSAGEM_RAPIDA_LABEL[texto]}</Text>
            {qa.enviando === texto && <ActivityIndicator size="small" color={colors.primary} />}
            {qa.enviado === texto && <Text style={s.optionSent}>Enviado ✓</Text>}
          </TouchableOpacity>
        ))}
      </Modal>

      <Modal visible={qa.sheet === 'navegar'} title={qa.alvoNavegacao ? `Navegar até: ${qa.alvoNavegacao.rotulo}` : 'Navegar com'} onClose={() => qa.setSheet(null)} cancelLabel="Fechar">
        <TouchableOpacity style={s.option} onPress={() => qa.handleNavegar('google')} activeOpacity={0.8}>
          <Text style={s.optionText}>Google Maps</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.option} onPress={() => qa.handleNavegar('waze')} activeOpacity={0.8}>
          <Text style={s.optionText}>Waze</Text>
        </TouchableOpacity>
        {Platform.OS === 'ios' && (
          <TouchableOpacity style={s.option} onPress={() => qa.handleNavegar('apple')} activeOpacity={0.8}>
            <Text style={s.optionText}>Apple Maps</Text>
          </TouchableOpacity>
        )}
      </Modal>
    </>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    option: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingVertical: spacing.sm + 2, borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    optionText: { fontSize: typography.fontSize.md, color: c.text, fontWeight: typography.fontWeight.medium },
    optionSent: { fontSize: 12, color: c.success, fontWeight: typography.fontWeight.bold },
  });
}
