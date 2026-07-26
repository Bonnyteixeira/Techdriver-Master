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
    category: 'Primeiros passos',
    items: [
      {
        q: 'Como começo a receber corridas?',
        a: 'Após aprovação de todos os seus documentos e veículo, basta ligar o status para "Online" na tela inicial. As solicitações de corrida aparecerão automaticamente.',
      },
      {
        q: 'Quanto tempo leva a aprovação do cadastro?',
        a: 'A análise de documentos leva de 1 a 3 dias úteis. Você receberá uma notificação por e-mail e no app quando for aprovado.',
      },
      {
        q: 'Posso cadastrar mais de um veículo?',
        a: 'No momento cada motorista pode ter apenas um veículo cadastrado. Caso precise trocar de veículo, edite as informações na seção Veículo.',
      },
    ],
  },
  {
    category: 'Pagamentos e ganhos',
    items: [
      {
        q: 'Quando recebo meus ganhos?',
        a: 'Seus ganhos ficam disponíveis na carteira em tempo real após cada corrida. O saque para conta bancária ou Pix pode ser solicitado a qualquer momento.',
      },
      {
        q: 'Qual a taxa cobrada pela plataforma?',
        a: 'A TechDriver retém uma taxa de serviço de 20% sobre cada corrida concluída. Os 80% restantes são creditados diretamente na sua carteira.',
      },
      {
        q: 'Como funciona o saque?',
        a: 'Acesse Carteira > Sacar, informe o valor desejado e escolha entre Pix ou transferência bancária. O valor cai em até 30 minutos via Pix ou em 1 dia útil por TED.',
      },
      {
        q: 'O que é a carteira da plataforma?',
        a: 'A carteira é o saldo acumulado dos seus ganhos dentro do app. Você pode usar esse saldo para sacar ou para pagar taxas da plataforma.',
      },
    ],
  },
  {
    category: 'Corridas',
    items: [
      {
        q: 'Posso cancelar uma corrida aceita?',
        a: 'Sim, mas cancelamentos frequentes podem impactar sua avaliação. Se precisar cancelar, faça isso antes de chegar ao passageiro para minimizar o impacto na sua nota.',
      },
      {
        q: 'O que faço se o passageiro não aparecer?',
        a: 'Aguarde pelo menos 5 minutos no local indicado. Após esse tempo, você pode cancelar a corrida sem penalidade. Use o chat para tentar contato com o passageiro.',
      },
      {
        q: 'Como funciona a avaliação dos motoristas?',
        a: 'Após cada corrida, o passageiro pode dar de 1 a 5 estrelas. Sua média é exibida no perfil. Motoristas com nota abaixo de 4.0 por período prolongado podem ter o acesso suspenso.',
      },
    ],
  },
  {
    category: 'Conta e documentos',
    items: [
      {
        q: 'Meu documento foi reprovado, o que faço?',
        a: 'Acesse a seção Documentos, veja o motivo da reprovação indicado e reenvie o documento corrigido. A nova análise leva até 2 dias úteis.',
      },
      {
        q: 'Como altero meus dados bancários?',
        a: 'Vá em Financeiro > Conta Bancária e atualize os dados. Por segurança, alterações bancárias ficam em análise por até 24 horas antes de serem efetivadas.',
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
            onPress={() => navigation.navigate(Routes.DRIVER_COMPLAINTS)}
            activeOpacity={0.85}
          >
            <Text style={s.contactBtnText}>Abrir reclamação</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>

      <DevNavBar
        label="FAQ"
        onPrev={() => navigation.navigate(Routes.DRIVER_HOME)}
        onNext={() => navigation.navigate(Routes.DRIVER_COMPLAINTS)}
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
