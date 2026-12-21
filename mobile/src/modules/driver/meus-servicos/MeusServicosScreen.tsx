import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import ServiceOptionCard from '@modules/driver-registration/components/ServiceOptionCard';
import { meusServicosService, MeuServicoDisponivel } from './meusServicos.service';

// "Meus serviços" — o motorista escolhe quais serviços personalizados da sua
// franquia ele oferece (Wi-Fi, Pet, Cadeirinha...). Só recebe corridas em que
// o passageiro pediu um serviço se tiver ativado esse serviço aqui. É também o
// destino do aviso "Novo serviço disponível" que a franquia dispara ao criar
// ou reativar um serviço. Tudo vem do painel; nada fixo no app.

function mensagemErro(e: unknown, padrao: string): string {
  const msg = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return (Array.isArray(msg) ? msg[0] : msg) || padrao;
}

export default function MeusServicosScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const [servicos, setServicos] = useState<MeuServicoDisponivel[]>([]);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const aplicar = (lista: MeuServicoDisponivel[]) => {
    setServicos(lista);
    setSelecionados(new Set(lista.filter((x) => x.aceito).map((x) => x.id)));
  };

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      aplicar(await meusServicosService.listar());
    } catch (e) {
      setErro(mensagemErro(e, 'Não foi possível carregar os serviços.'));
    } finally {
      setCarregando(false);
      setAtualizando(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void carregar(); }, [carregar]));

  const alterado = useMemo(
    () => servicos.some((x) => x.aceito !== selecionados.has(x.id)),
    [servicos, selecionados],
  );

  const alternar = (id: string) => {
    setAviso(null);
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id); else novo.add(id);
      return novo;
    });
  };

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      aplicar(await meusServicosService.salvar([...selecionados]));
      setAviso('Serviços salvos. Você já recebe corridas com os serviços ativados.');
    } catch (e) {
      setErro(mensagemErro(e, 'Não foi possível salvar. Tente novamente.'));
      // Um serviço pode ter sido desativado pela franquia enquanto a tela estava aberta.
      void carregar();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          refreshControl={<RefreshControl refreshing={atualizando} onRefresh={() => { setAtualizando(true); void carregar(); }} tintColor={colors.turquoise} />}
        >
          <ScreenHeader title="Meus serviços" subtitle="Escolha os extras que você oferece" onBack={() => navigation.goBack()} />

          <Text style={s.intro}>
            O passageiro pode pedir estes serviços ao chamar a corrida, e o valor é somado à corrida. Você só recebe
            pedidos com um serviço se ele estiver ativado aqui.
          </Text>

          {aviso && <Text style={s.aviso}>{aviso}</Text>}
          {erro && <Text style={s.erro}>{erro}</Text>}

          {carregando ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginTop: 32 }} />
          ) : servicos.length === 0 ? (
            <View style={s.vazio}>
              <Text style={s.vazioTitulo}>Nenhum serviço disponível</Text>
              <Text style={s.vazioTexto}>Sua franquia ainda não criou serviços personalizados. Avisaremos quando houver um novo.</Text>
            </View>
          ) : (
            servicos.map((servico) => (
              <ServiceOptionCard
                key={servico.id}
                option={{ id: servico.id, name: servico.nome, description: servico.descricao, icon: servico.icone, additionalValue: servico.valor, pricingType: 'FIXO' }}
                selected={selecionados.has(servico.id)}
                onToggle={() => alternar(servico.id)}
              />
            ))
          )}

          {servicos.length > 0 && (
            <TouchableOpacity
              style={[s.primaryBtn, (!alterado || salvando) && s.primaryBtnDisabled]}
              disabled={!alterado || salvando}
              onPress={salvar}
              activeOpacity={0.85}
            >
              {salvando ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Salvar</Text>}
            </TouchableOpacity>
          )}
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    intro: { fontSize: 13, lineHeight: 19, color: c.authTextSecondary, marginTop: 4, marginBottom: 16 },
    aviso: { fontSize: 13, color: c.success, textAlign: 'center', marginBottom: 12 },
    erro: { fontSize: 13, color: c.error, textAlign: 'center', marginBottom: 12 },
    vazio: { backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, padding: 20, alignItems: 'center' },
    vazioTitulo: { fontSize: 15, fontWeight: '700', color: textColor },
    vazioTexto: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', marginTop: 6, lineHeight: 18 },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
    primaryBtnDisabled: { opacity: 0.45 },
    primaryBtnText: { fontSize: 15, fontWeight: '700', color: c.black },
  });
}
