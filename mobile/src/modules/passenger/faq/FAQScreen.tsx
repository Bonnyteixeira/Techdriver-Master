import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

type FAQItem = { q: string; a: string };

const FAQ_DATA: { category: string; items: FAQItem[] }[] = [
  {
    category: 'Como usar o app',
    items: [
      {
        q: 'Como solicito uma corrida?',
        a: 'Na tela inicial, informe seu destino no campo de busca, confirme o ponto de partida, escolha o tipo de serviço e toque em "Solicitar corrida". Um motorista próximo será alocado automaticamente.',
      },
      {
        q: 'Como acompanho minha corrida em tempo real?',
        a: 'Após a confirmação, a tela de acompanhamento mostrará a localização do motorista no mapa, o tempo estimado de chegada e os dados do veículo.',
      },
      {
        q: 'Posso agendar uma corrida?',
        a: 'Sim! Na tela de solicitação, toque em "Agendar" para escolher data e horário com antecedência. Você receberá uma confirmação e lembrete antes do horário marcado.',
      },
    ],
  },
  {
    category: 'Pagamentos',
    items: [
      {
        q: 'Quais formas de pagamento são aceitas?',
        a: 'Aceitamos cartão de crédito, débito, Pix e saldo na carteira TechDriver. Você pode cadastrar múltiplos cartões e escolher o método antes de solicitar.',
      },
      {
        q: 'Como funciona a carteira TechDriver?',
        a: 'Você pode adicionar saldo à carteira via Pix ou cartão. O saldo é descontado automaticamente ao final de cada corrida quando selecionado como forma de pagamento.',
      },
      {
        q: 'Recebi uma cobrança errada, o que faço?',
        a: 'Acesse Histórico, selecione a corrida em questão e toque em "Contestar cobrança". Nossa equipe analisa em até 2 dias úteis e entra em contato pelo e-mail cadastrado.',
      },
    ],
  },
  {
    category: 'Segurança',
    items: [
      {
        q: 'Como funciona o botão SOS?',
        a: 'O botão SOS está disponível durante qualquer corrida ativa. Ao acioná-lo, sua localização é enviada para contatos de emergência e nossa central de segurança.',
      },
      {
        q: 'Como verificar os dados do motorista?',
        a: 'Na tela de acompanhamento você verá nome, foto, placa do veículo e avaliação do motorista. Sempre confira esses dados antes de entrar no veículo.',
      },
      {
        q: 'O que faço se me sentir inseguro durante a corrida?',
        a: 'Use o botão SOS para acionar ajuda. Você também pode compartilhar a rota em tempo real com um contato de confiança pelo ícone de compartilhamento na tela da corrida.',
      },
    ],
  },
  {
    category: 'Conta e perfil',
    items: [
      {
        q: 'Como altero minha senha?',
        a: 'Acesse Perfil > Segurança > Alterar senha. Informe a senha atual e crie uma nova com pelo menos 8 caracteres, incluindo letras maiúsculas, minúsculas e números.',
      },
      {
        q: 'Como cancelo uma corrida?',
        a: 'Você pode cancelar antes do motorista chegar sem custo. Após a chegada do motorista, pode haver uma taxa de cancelamento. Toque nos três pontos na tela de acompanhamento e selecione "Cancelar corrida".',
      },
      {
        q: 'Como avalio um motorista?',
        a: 'Ao final de cada corrida, uma tela de avaliação aparece automaticamente. Dê de 1 a 5 estrelas e, se quiser, deixe um comentário sobre a experiência.',
      },
    ],
  },
];

export default function FAQScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [search, setSearch] = useState('');
  const [openItem, setOpenItem] = useState<string | null>(null);

  const filtered = FAQ_DATA.map((cat) => ({
    ...cat,
    items: cat.items.filter(
      (item) =>
        !search ||
        item.q.toLowerCase().includes(search.toLowerCase()) ||
        item.a.toLowerCase().includes(search.toLowerCase())
    ),
  })).filter((cat) => cat.items.length > 0);

  const toggle = (key: string) => setOpenItem((prev) => (prev === key ? null : key));

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Perguntas frequentes</Text>
        <View style={s.backBtn} />
      </View>

      <View style={s.searchWrap}>
        <Text style={s.searchIcon}>⌕</Text>
        <TextInput
          style={s.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Buscar pergunta..."
          placeholderTextColor={colors.authPlaceholder}
          returnKeyType="search"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={s.searchClear}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {filtered.length === 0 ? (
          <View style={s.emptyWrap}>
            <Text style={s.emptyIcon}>🔍</Text>
            <Text style={s.emptyText}>Nenhum resultado para "{search}"</Text>
          </View>
        ) : (
          filtered.map((cat) => (
            <View key={cat.category} style={s.section}>
              <Text style={s.sectionTitle}>{cat.category}</Text>
              <View style={s.card}>
                {cat.items.map((item, i) => {
                  const key = `${cat.category}-${i}`;
                  const isOpen = openItem === key;
                  return (
                    <View key={key} style={i < cat.items.length - 1 ? s.itemBorder : undefined}>
                      <TouchableOpacity
                        style={s.itemHeader}
                        onPress={() => toggle(key)}
                        activeOpacity={0.75}
                      >
                        <Text style={s.itemQ}>{item.q}</Text>
                        <Text style={[s.itemChevron, isOpen && s.itemChevronOpen]}>›</Text>
                      </TouchableOpacity>
                      {isOpen && (
                        <View style={s.itemBody}>
                          <Text style={s.itemA}>{item.a}</Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          ))
        )}

        <View style={s.contactBox}>
          <Text style={s.contactTitle}>Não encontrou sua resposta?</Text>
          <Text style={s.contactSub}>Entre em contato pelo suporte ou abra uma reclamação.</Text>
          <TouchableOpacity
            style={s.contactBtn}
            onPress={() => navigation.navigate(Routes.PASSENGER_COMPLAINTS)}
            activeOpacity={0.85}
          >
            <Text style={s.contactBtnText}>Abrir reclamação</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>

      <DevNavBar
        label="FAQ"
        onPrev={() => navigation.navigate(Routes.PASSENGER_HOME)}
        onNext={() => navigation.navigate(Routes.PASSENGER_COMPLAINTS)}
      />
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    backBtn: { width: 40, alignItems: 'center' },
    backArrow: { fontSize: 28, color: c.turquoise, lineHeight: 32, fontWeight: '300' },
    title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: c.text },

    searchWrap: {
      flexDirection: 'row', alignItems: 'center',
      marginHorizontal: 20, marginVertical: 14,
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 14,
    },
    searchIcon: { fontSize: 18, color: c.authTextSecondary, marginRight: 8 },
    searchInput: { flex: 1, fontSize: 15, color: c.text, paddingVertical: 12 },
    searchClear: { fontSize: 14, color: c.authTextSecondary, padding: 4 },

    scroll: { paddingBottom: 16 },

    section: { paddingHorizontal: 20, paddingBottom: 16 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10,
    },
    card: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    itemBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    itemHeader: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
    },
    itemQ: { flex: 1, fontSize: 14, fontWeight: '600', color: c.text, lineHeight: 20 },
    itemChevron: {
      fontSize: 22, color: c.authTextSecondary, fontWeight: '300',
      marginLeft: 8, transform: [{ rotate: '0deg' }],
    },
    itemChevronOpen: { transform: [{ rotate: '90deg' }] },
    itemBody: {
      paddingHorizontal: 16, paddingBottom: 14,
      borderTopWidth: 1, borderTopColor: c.authBorder + '80',
    },
    itemA: { fontSize: 13, color: c.authTextSecondary, lineHeight: 20 },

    emptyWrap: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 40 },
    emptyIcon: { fontSize: 40, marginBottom: 16 },
    emptyText: { fontSize: 15, color: c.authTextSecondary, textAlign: 'center', lineHeight: 22 },

    contactBox: {
      marginHorizontal: 20, marginTop: 8,
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 20, alignItems: 'center',
    },
    contactTitle: { fontSize: 15, fontWeight: '700', color: c.text, marginBottom: 6 },
    contactSub: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', lineHeight: 19, marginBottom: 16 },
    contactBtn: {
      backgroundColor: c.turquoise, borderRadius: 12,
      paddingVertical: 12, paddingHorizontal: 28,
    },
    contactBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
