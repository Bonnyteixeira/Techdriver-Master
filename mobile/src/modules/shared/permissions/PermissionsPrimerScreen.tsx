import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { MapPin, Bell } from 'lucide-react-native';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useTheme, ThemeColors } from '@shared/theme';
import { marcarPrimerVisto, solicitarPermissoes } from './permissionsPrimer';

// TELA-06 / COMP-F0-03 — PERMISSIONS_PRIMER. Explica para que servem a
// localização e as notificações antes do diálogo do sistema.
export default function PermissionsPrimerScreen({ perfil, onDone }: { perfil: 'driver' | 'passenger'; onDone: () => void }) {
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const [pedindo, setPedindo] = useState(false);
  const motorista = perfil === 'driver';

  const continuar = async () => {
    setPedindo(true);
    await solicitarPermissoes();
    await marcarPrimerVisto(perfil);
    setPedindo(false);
    onDone();
  };

  const agoraNao = async () => {
    await marcarPrimerVisto(perfil);
    onDone();
  };

  return (
    <ScreenBackground>
      <ScrollView contentContainerStyle={s.scroll}>
        <ScreenHeader title="Antes de começar" subtitle="Permissões do aplicativo" />
        <View style={s.card}>
          <View style={s.row}>
            <View style={s.icon}><MapPin size={22} color={colors.turquoise} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>Localização</Text>
              <Text style={s.body}>
                {motorista
                  ? 'Usada para receber corridas perto de você e mostrar ao passageiro onde você está durante a viagem. Só é enviada enquanto você estiver online.'
                  : 'Usada para encontrar seu ponto de embarque, calcular o preço e mostrar o motorista chegando.'}
              </Text>
            </View>
          </View>
          <View style={s.row}>
            <View style={s.icon}><Bell size={22} color={colors.turquoise} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>Notificações</Text>
              <Text style={s.body}>
                {motorista
                  ? 'Avisam novas ofertas de corrida, aprovação do cadastro, documentos e saques — inclusive com o app fechado.'
                  : 'Avisam quando o motorista aceita, chega e quando a corrida termina.'}
              </Text>
            </View>
          </View>
          <TouchableOpacity style={s.btn} onPress={continuar} disabled={pedindo} activeOpacity={0.85}>
            {pedindo ? <ActivityIndicator color={colors.black} /> : <Text style={s.btnText}>Continuar</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={s.ghost} onPress={agoraNao} disabled={pedindo}>
            <Text style={s.ghostText}>Agora não</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    card: { backgroundColor: c.authSurface + 'D9', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder, padding: 22 },
    row: { flexDirection: 'row', gap: 14, marginBottom: 18 },
    icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.turquoise + '1A' },
    title: { fontSize: 16, fontWeight: '800', color: c.authText, marginBottom: 4 },
    body: { fontSize: 13.5, color: c.authTextSecondary, lineHeight: 20 },
    btn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 6 },
    btnText: { color: c.black, fontSize: 15, fontWeight: '800' },
    ghost: { paddingVertical: 12, alignItems: 'center', marginTop: 4 },
    ghostText: { fontSize: 13, fontWeight: '700', color: c.turquoise },
  });
}
