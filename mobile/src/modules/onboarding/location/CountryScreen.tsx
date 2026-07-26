import React, { useState } from 'react';
import {
  View, Image, StyleSheet, StatusBar, Text,
  TouchableOpacity, Modal, FlatList, useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';

const COUNTRIES = ['Brasil', 'Estados Unidos', 'Espanha'];

const BR_STATES = [
  'Acre (AC)', 'Alagoas (AL)', 'Amapá (AP)', 'Amazonas (AM)',
  'Bahia (BA)', 'Ceará (CE)', 'Distrito Federal (DF)', 'Espírito Santo (ES)',
  'Goiás (GO)', 'Maranhão (MA)', 'Mato Grosso (MT)', 'Mato Grosso do Sul (MS)',
  'Minas Gerais (MG)', 'Pará (PA)', 'Paraíba (PB)', 'Paraná (PR)',
  'Pernambuco (PE)', 'Piauí (PI)', 'Rio de Janeiro (RJ)', 'Rio Grande do Norte (RN)',
  'Rio Grande do Sul (RS)', 'Rondônia (RO)', 'Roraima (RR)', 'Santa Catarina (SC)',
  'São Paulo (SP)', 'Sergipe (SE)', 'Tocantins (TO)',
];

const CITIES: Record<string, string[]> = {
  'São Paulo (SP)': ['São Paulo', 'Campinas', 'Guarulhos', 'Santos', 'Sorocaba', 'Ribeirão Preto', 'São José dos Campos', 'Osasco', 'Barueri', 'Jundiaí'],
  'Rio de Janeiro (RJ)': ['Rio de Janeiro', 'Niterói', 'Duque de Caxias', 'Nova Iguaçu', 'São Gonçalo', 'Petrópolis', 'Volta Redonda'],
  'Minas Gerais (MG)': ['Belo Horizonte', 'Uberlândia', 'Contagem', 'Juiz de Fora', 'Betim', 'Montes Claros'],
  'Bahia (BA)': ['Salvador', 'Feira de Santana', 'Vitória da Conquista', 'Camaçari', 'Ilhéus'],
  'Paraná (PR)': ['Curitiba', 'Londrina', 'Maringá', 'Ponta Grossa', 'Cascavel', 'Foz do Iguaçu'],
  'Rio Grande do Sul (RS)': ['Porto Alegre', 'Caxias do Sul', 'Pelotas', 'Canoas', 'Santa Maria'],
  'Pernambuco (PE)': ['Recife', 'Caruaru', 'Olinda', 'Petrolina', 'Jaboatão dos Guararapes'],
  'Ceará (CE)': ['Fortaleza', 'Caucaia', 'Juazeiro do Norte', 'Sobral'],
  'Pará (PA)': ['Belém', 'Ananindeua', 'Santarém', 'Marabá'],
  'Goiás (GO)': ['Goiânia', 'Aparecida de Goiânia', 'Anápolis', 'Rio Verde'],
  'Maranhão (MA)': ['São Luís', 'Imperatriz', 'Timon', 'Caxias'],
  'Amazonas (AM)': ['Manaus', 'Parintins', 'Itacoatiara'],
  'Espírito Santo (ES)': ['Vitória', 'Vila Velha', 'Serra', 'Cariacica'],
  'Santa Catarina (SC)': ['Florianópolis', 'Joinville', 'Blumenau', 'Chapecó', 'Itajaí'],
  'Mato Grosso (MT)': ['Cuiabá', 'Várzea Grande', 'Rondonópolis'],
  'Mato Grosso do Sul (MS)': ['Campo Grande', 'Dourados', 'Três Lagoas'],
  'Alagoas (AL)': ['Maceió', 'Arapiraca'],
  'Piauí (PI)': ['Teresina', 'Parnaíba', 'Picos'],
  'Rio Grande do Norte (RN)': ['Natal', 'Mossoró', 'Parnamirim'],
  'Paraíba (PB)': ['João Pessoa', 'Campina Grande'],
  'Rondônia (RO)': ['Porto Velho', 'Ji-Paraná'],
  'Tocantins (TO)': ['Palmas', 'Araguaína'],
  'Sergipe (SE)': ['Aracaju', 'Lagarto'],
  'Roraima (RR)': ['Boa Vista'],
  'Amapá (AP)': ['Macapá', 'Santana'],
  'Acre (AC)': ['Rio Branco', 'Cruzeiro do Sul'],
  'Distrito Federal (DF)': ['Brasília', 'Ceilândia', 'Taguatinga', 'Samambaia', 'Gama'],
};

function citiesFor(state: string): string[] {
  return CITIES[state] ?? ['Capital', 'Outra cidade'];
}

type ModalType = 'country' | 'state' | 'city' | null;

function PickerModal({ visible, title, options, selected, onSelect, onClose }: {
  visible: boolean; title: string; options: string[];
  selected: string; onSelect: (v: string) => void; onClose: () => void;
}) {
  const mod = useThemedStyles(createModStyles);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={mod.overlay}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} />
        <View style={mod.sheet}>
          <View style={mod.handle} />
          <Text style={mod.title}>{title}</Text>
          <FlatList
            data={options}
            keyExtractor={(item) => item}
            style={mod.list}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const active = item === selected;
              return (
                <TouchableOpacity
                  style={[mod.item, active && mod.itemActive]}
                  onPress={() => { onSelect(item); onClose(); }}
                  activeOpacity={0.7}
                >
                  <Text style={[mod.itemText, active && mod.itemTextActive]}>{item}</Text>
                  {active && <Text style={mod.check}>✓</Text>}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

export default function CountryScreen() {
  const navigation = useNavigation<any>();
  const { width, height } = useWindowDimensions();
  const { theme, assets } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [country, setCountry] = useState('Brasil');
  const [state, setState] = useState('São Paulo (SP)');
  const [city, setCity] = useState('São Paulo');
  const [openModal, setOpenModal] = useState<ModalType>(null);

  const handleStateSelect = (s: string) => {
    setState(s);
    setCity(citiesFor(s)[0] ?? '');
  };

  const isBrasil = country === 'Brasil';

  return (
    <View style={[styles.root, { width, height }]}>
      <StatusBar hidden translucent backgroundColor="transparent" />

      <Image
        key={theme}
        source={assets.location}
        style={[styles.bg, { width, height }]}
        resizeMode="cover"
      />

      {/* Inputs transparentes sobrepostos à imagem */}
      <View style={styles.formOverlay}>
        {/* País */}
        <Text style={styles.label}>País</Text>
        <TouchableOpacity
          style={styles.input}
          onPress={() => setOpenModal('country')}
          activeOpacity={0.8}
        >
          <Text style={styles.inputText}>{country}</Text>
          <Text style={styles.chevron}>∨</Text>
        </TouchableOpacity>

        {/* Estado */}
        <Text style={styles.label}>Estado</Text>
        <TouchableOpacity
          style={[styles.input, !isBrasil && styles.inputDisabled]}
          onPress={() => isBrasil && setOpenModal('state')}
          activeOpacity={0.8}
        >
          <Text style={[styles.inputText, !isBrasil && styles.inputTextDisabled]}>
            {isBrasil ? state : 'Selecione o país primeiro'}
          </Text>
          <Text style={styles.chevron}>∨</Text>
        </TouchableOpacity>

        {/* Cidade */}
        <Text style={styles.label}>Cidade</Text>
        <TouchableOpacity
          style={[styles.input, !isBrasil && styles.inputDisabled]}
          onPress={() => isBrasil && setOpenModal('city')}
          activeOpacity={0.8}
        >
          <Text style={[styles.inputText, !isBrasil && styles.inputTextDisabled]}>
            {isBrasil ? city : 'Selecione o estado primeiro'}
          </Text>
          <Text style={styles.chevron}>∨</Text>
        </TouchableOpacity>

        {/* Botão Continuar */}
        <TouchableOpacity
          style={styles.btn}
          onPress={() => navigation.replace(Routes.PROFILE_SELECTION)}
          activeOpacity={0.85}
        >
          <Text style={styles.btnText}>Continuar</Text>
        </TouchableOpacity>
      </View>

      {/* Modals */}
      <PickerModal
        visible={openModal === 'country'} title="Selecione o País"
        options={COUNTRIES} selected={country}
        onSelect={setCountry} onClose={() => setOpenModal(null)}
      />
      <PickerModal
        visible={openModal === 'state'} title="Selecione o Estado"
        options={BR_STATES} selected={state}
        onSelect={handleStateSelect} onClose={() => setOpenModal(null)}
      />
      <PickerModal
        visible={openModal === 'city'} title="Selecione a Cidade"
        options={citiesFor(state)} selected={city}
        onSelect={setCity} onClose={() => setOpenModal(null)}
      />

      <DevNavBar
        label="3 / 4 — Localização"
        onPrev={() => navigation.replace(Routes.WELCOME)}
        onNext={() => navigation.replace(Routes.PROFILE_SELECTION)}
      />
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: { backgroundColor: c.authBg },
    bg: { position: 'absolute', top: 0, left: 0 },

    formOverlay: {
      position: 'absolute',
      bottom: 90,
      left: 28,
      right: 28,
    },

    label: {
      fontSize: 12,
      fontWeight: '700',
      color: c.text,
      letterSpacing: 0.5,
      marginBottom: 6,
      opacity: 0.85,
    },
    input: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'transparent',
      borderBottomWidth: 1.5,
      borderBottomColor: c.turquoise + '80',
      paddingVertical: 10,
      marginBottom: 20,
    },
    inputDisabled: {
      borderBottomColor: c.authBorder,
    },
    inputText: {
      flex: 1,
      fontSize: 15,
      fontWeight: '500',
      color: c.text,
    },
    inputTextDisabled: {
      color: c.authTextSecondary,
    },
    chevron: {
      fontSize: 16,
      color: c.turquoise,
      fontWeight: '600',
    },
    btn: {
      backgroundColor: c.turquoise,
      borderRadius: 10,
      paddingVertical: 10,
      alignItems: 'center',
      marginTop: 8,
      shadowColor: c.turquoise,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.4,
      shadowRadius: 10,
      elevation: 7,
    },
    btnText: {
      color: c.black,
      fontSize: 15,
      fontWeight: '700',
      letterSpacing: 0.3,
    },
  });
}

function createModStyles(c: ThemeColors) {
  return StyleSheet.create({
    overlay: { flex: 1, backgroundColor: c.overlay },
    sheet: {
      backgroundColor: c.authSurface,
      borderTopLeftRadius: 24, borderTopRightRadius: 24,
      paddingTop: 12, paddingBottom: 40,
      maxHeight: '70%',
      borderTopWidth: 1, borderColor: c.authBorder,
    },
    handle: {
      width: 40, height: 4, borderRadius: 2,
      backgroundColor: c.authBorder, alignSelf: 'center', marginBottom: 16,
    },
    title: { fontSize: 16, fontWeight: '700', color: c.text, paddingHorizontal: 24, marginBottom: 12 },
    list: { maxHeight: 360 },
    item: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingVertical: 14, paddingHorizontal: 24,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    itemActive: { backgroundColor: c.turquoise + '18' },
    itemText: { fontSize: 15, color: c.authTextSecondary },
    itemTextActive: { color: c.turquoise, fontWeight: '600' },
    check: { color: c.turquoise, fontSize: 16, fontWeight: '700' },
  });
}
