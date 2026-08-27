import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Siren, FileWarning, CheckCircle2 } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import { createSosService, PanicEvent, Occurrence, OCCURRENCE_TYPE_LABEL } from './sos.service';

type Item =
  | { tipo: 'SOS'; data: string; evento: PanicEvent }
  | { tipo: 'OCORRENCIA'; data: string; ocorrencia: Occurrence };

const PANIC_STATUS_LABEL: Record<PanicEvent['status'], string> = {
  ATIVO: 'SOS Acionado',
  RECONHECIDO: 'Central respondendo',
  ENCERRADO: 'Finalizado',
};

const OCC_STATUS_LABEL: Record<Occurrence['status'], string> = {
  ABERTA: 'Ocorrência Registrada',
  EM_ANALISE: 'Em análise',
  EM_TRATATIVA: 'Em tratativa',
  RESOLVIDA: 'Resolvida',
  ARQUIVADA: 'Arquivada',
};

export default function SOSHistoryScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { user } = useAuth();
  const sosService = useMemo(() => createSosService(user?.role === 'driver' ? 'motoristas' : 'passengers'), [user?.role]);

  const [itens, setItens] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [panicos, ocorrencias] = await Promise.all([sosService.history(), sosService.listOccurrences()]);
      const combinados: Item[] = [
        ...panicos.map((evento): Item => ({ tipo: 'SOS', data: evento.dataHora, evento })),
        ...ocorrencias.map((ocorrencia): Item => ({ tipo: 'OCORRENCIA', data: ocorrencia.createdAt, ocorrencia })),
      ].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
      setItens(combinados);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [sosService]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.turquoise} />}
        >
          <ScreenHeader title="Histórico SOS" onBack={() => navigation.goBack()} />

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : failed ? (
            <View style={s.centerBox}><Text style={s.stateBody}>Não foi possível carregar o histórico.</Text></View>
          ) : itens.length === 0 ? (
            <View style={s.centerBox}><Text style={s.stateBody}>Nenhum registro ainda. Que bom!</Text></View>
          ) : (
            itens.map((item, i) => {
              if (item.tipo === 'SOS') {
                const finalizado = item.evento.status === 'ENCERRADO';
                return (
                  <View key={`sos-${item.evento.id}`} style={s.card}>
                    <View style={[s.iconWrap, finalizado ? s.iconWrapDone : s.iconWrapAlert]}>
                      {finalizado ? <CheckCircle2 size={18} color={colors.success} /> : <Siren size={18} color={colors.error} />}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.title}>{PANIC_STATUS_LABEL[item.evento.status]}</Text>
                      <Text style={s.subtitle}>{new Date(item.evento.dataHora).toLocaleString('pt-BR')}</Text>
                    </View>
                  </View>
                );
              }
              return (
                <View key={`occ-${item.ocorrencia.id}`} style={s.card}>
                  <View style={[s.iconWrap, s.iconWrapOcc]}>
                    <FileWarning size={18} color={colors.warning} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.title}>{OCCURRENCE_TYPE_LABEL[item.ocorrencia.tipo]}</Text>
                    <Text style={s.subtitle}>
                      {item.ocorrencia.numero} · {OCC_STATUS_LABEL[item.ocorrencia.status]} · {new Date(item.ocorrencia.createdAt).toLocaleString('pt-BR')}
                    </Text>
                  </View>
                </View>
              );
            })
          )}

          <View style={{ height: 24 }} />
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },
    centerBox: { paddingVertical: 60, alignItems: 'center' },
    stateBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center' },

    card: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, padding: 14, marginBottom: 10,
    },
    iconWrap: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    iconWrapAlert: { backgroundColor: c.error + '22' },
    iconWrapDone: { backgroundColor: c.success + '22' },
    iconWrapOcc: { backgroundColor: c.warning + '22' },
    title: { fontSize: 14, fontWeight: '700', color: textColor },
    subtitle: { fontSize: 12, color: c.authTextSecondary, marginTop: 2 },
  });
}
