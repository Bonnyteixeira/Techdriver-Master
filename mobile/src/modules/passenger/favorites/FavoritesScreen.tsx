import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Modal, KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

type Place = { id: string; label: string; address: string; icon: string; fixed?: boolean };

const INITIAL_PLACES: Place[] = [
  { id: 'home', label: 'Casa', address: '', icon: '🏠', fixed: true },
  { id: 'work', label: 'Trabalho', address: '', icon: '💼', fixed: true },
];

type ModalState = { visible: boolean; editing: Place | null; labelField: string; addressField: string };

const MODAL_CLOSED: ModalState = { visible: false, editing: null, labelField: '', addressField: '' };

export default function FavoritesScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [places, setPlaces] = useState<Place[]>(INITIAL_PLACES);
  const [modal, setModal] = useState<ModalState>(MODAL_CLOSED);
  const [errors, setErrors] = useState<{ label?: string; address?: string }>({});

  const openAdd = () =>
    setModal({ visible: true, editing: null, labelField: '', addressField: '' });

  const openEdit = (place: Place) =>
    setModal({ visible: true, editing: place, labelField: place.label, addressField: place.address });

  const closeModal = () => { setModal(MODAL_CLOSED); setErrors({}); };

  const handleSave = () => {
    const errs: typeof errors = {};
    if (!modal.editing?.fixed && !modal.labelField.trim()) errs.label = 'Nome obrigatório';
    if (!modal.addressField.trim()) errs.address = 'Endereço obrigatório';
    if (Object.keys(errs).length) { setErrors(errs); return; }

    if (modal.editing) {
      setPlaces((prev) =>
        prev.map((p) =>
          p.id === modal.editing!.id
            ? { ...p, address: modal.addressField.trim(), label: modal.editing!.fixed ? p.label : modal.labelField.trim() }
            : p
        )
      );
    } else {
      const newPlace: Place = {
        id: Date.now().toString(),
        label: modal.labelField.trim(),
        address: modal.addressField.trim(),
        icon: '📍',
      };
      setPlaces((prev) => [...prev, newPlace]);
    }
    closeModal();
  };

  const handleDelete = (place: Place) => {
    Alert.alert(
      'Remover local',
      `Deseja remover "${place.label}" dos seus favoritos?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover', style: 'destructive',
          onPress: () => setPlaces((prev) => prev.filter((p) => p.id !== place.id)),
        },
      ]
    );
  };

  const fixed = places.filter((p) => p.fixed);
  const custom = places.filter((p) => !p.fixed);

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Locais salvos</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Locais fixos</Text>
          <View style={s.card}>
            {fixed.map((place, i) => (
              <TouchableOpacity
                key={place.id}
                style={[s.placeRow, i < fixed.length - 1 && s.rowBorder]}
                onPress={() => openEdit(place)}
                activeOpacity={0.75}
              >
                <View style={s.placeIconWrap}>
                  <Text style={s.placeIcon}>{place.icon}</Text>
                </View>
                <View style={s.placeInfo}>
                  <Text style={s.placeLabel}>{place.label}</Text>
                  {place.address ? (
                    <Text style={s.placeAddress} numberOfLines={1}>{place.address}</Text>
                  ) : (
                    <Text style={s.placeEmpty}>Toque para adicionar</Text>
                  )}
                </View>
                <Text style={s.editChevron}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Outros locais</Text>
          {custom.length > 0 && (
            <View style={s.card}>
              {custom.map((place, i) => (
                <View key={place.id} style={[s.placeRow, i < custom.length - 1 && s.rowBorder]}>
                  <TouchableOpacity style={s.placeRowInner} onPress={() => openEdit(place)} activeOpacity={0.75}>
                    <View style={s.placeIconWrap}>
                      <Text style={s.placeIcon}>{place.icon}</Text>
                    </View>
                    <View style={s.placeInfo}>
                      <Text style={s.placeLabel}>{place.label}</Text>
                      <Text style={s.placeAddress} numberOfLines={1}>{place.address}</Text>
                    </View>
                    <Text style={s.editChevron}>›</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={s.deleteBtn}
                    onPress={() => handleDelete(place)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={s.deleteBtnText}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          <TouchableOpacity style={s.addBtn} onPress={openAdd} activeOpacity={0.8}>
            <Text style={s.addBtnPlus}>+</Text>
            <Text style={s.addBtnText}>Adicionar local</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      <Modal visible={modal.visible} transparent animationType="slide" onRequestClose={closeModal}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.modalOverlay}>
          <TouchableOpacity style={s.modalBackdrop} onPress={closeModal} activeOpacity={1} />
          <View style={s.modalSheet}>
            <View style={s.modalHandle} />
            <Text style={s.modalTitle}>
              {modal.editing ? (modal.editing.fixed ? `Editar ${modal.editing.label}` : 'Editar local') : 'Novo local'}
            </Text>

            {(!modal.editing || !modal.editing.fixed) && (
              <View style={s.fieldWrap}>
                <Text style={s.fieldLabel}>Nome do local</Text>
                <TextInput
                  style={[s.fieldInput, errors.label ? s.fieldInputError : null]}
                  value={modal.labelField}
                  onChangeText={(v) => {
                    setModal((m) => ({ ...m, labelField: v }));
                    setErrors((e) => ({ ...e, label: undefined }));
                  }}
                  placeholder="Ex: Academia, Escola..."
                  placeholderTextColor={colors.authPlaceholder}
                  autoCapitalize="words"
                />
                {errors.label ? <Text style={s.errorText}>{errors.label}</Text> : null}
              </View>
            )}

            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>Endereço</Text>
              <TextInput
                style={[s.fieldInput, s.addressInput, errors.address ? s.fieldInputError : null]}
                value={modal.addressField}
                onChangeText={(v) => {
                  setModal((m) => ({ ...m, addressField: v }));
                  setErrors((e) => ({ ...e, address: undefined }));
                }}
                placeholder="Rua, número, bairro..."
                placeholderTextColor={colors.authPlaceholder}
                autoCapitalize="words"
                multiline
                numberOfLines={2}
              />
              {errors.address ? <Text style={s.errorText}>{errors.address}</Text> : null}
            </View>

            <View style={s.modalActions}>
              <TouchableOpacity style={s.modalBtnCancel} onPress={closeModal} activeOpacity={0.75}>
                <Text style={s.modalBtnCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.modalBtnSave} onPress={handleSave} activeOpacity={0.85}>
                <Text style={s.modalBtnSaveText}>Salvar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <DevNavBar
        label="Favoritos"
        onPrev={() => navigation.navigate(Routes.PASSENGER_HOME)}
        onNext={() => navigation.navigate(Routes.PASSENGER_PROFILE)}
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

    scroll: { paddingBottom: 16 },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    card: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    placeRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
    rowBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    placeRowInner: { flex: 1, flexDirection: 'row', alignItems: 'center' },
    placeIconWrap: {
      width: 40, height: 40, borderRadius: 20,
      backgroundColor: c.turquoise + '18',
      alignItems: 'center', justifyContent: 'center', marginRight: 12,
    },
    placeIcon: { fontSize: 20 },
    placeInfo: { flex: 1 },
    placeLabel: { fontSize: 15, fontWeight: '600', color: c.text, marginBottom: 2 },
    placeAddress: { fontSize: 13, color: c.authTextSecondary },
    placeEmpty: { fontSize: 13, color: c.turquoise + 'AA', fontStyle: 'italic' },
    editChevron: { fontSize: 22, color: c.authTextSecondary, fontWeight: '300', marginLeft: 8 },

    deleteBtn: { paddingLeft: 12, paddingRight: 4 },
    deleteBtnText: { fontSize: 14, color: c.error, fontWeight: '700' },

    addBtn: {
      marginTop: 12, flexDirection: 'row', alignItems: 'center',
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1.5, borderColor: c.turquoise + '40',
      borderStyle: 'dashed', paddingVertical: 16, paddingHorizontal: 20,
    },
    addBtnPlus: { fontSize: 22, color: c.turquoise, fontWeight: '300', marginRight: 10, lineHeight: 26 },
    addBtnText: { fontSize: 15, color: c.turquoise, fontWeight: '600' },

    modalOverlay: { flex: 1, justifyContent: 'flex-end' },
    modalBackdrop: { flex: 1, backgroundColor: '#00000060' },
    modalSheet: {
      backgroundColor: c.authSurface,
      borderTopLeftRadius: 24, borderTopRightRadius: 24,
      borderWidth: 1, borderBottomWidth: 0, borderColor: c.authBorder,
      paddingHorizontal: 24, paddingBottom: Platform.OS === 'ios' ? 36 : 24, paddingTop: 12,
    },
    modalHandle: {
      width: 36, height: 4, borderRadius: 2,
      backgroundColor: c.authBorder, alignSelf: 'center', marginBottom: 20,
    },
    modalTitle: { fontSize: 18, fontWeight: '700', color: c.text, marginBottom: 20 },

    fieldWrap: { marginBottom: 16 },
    fieldLabel: { fontSize: 12, fontWeight: '600', color: c.authTextSecondary, marginBottom: 6 },
    fieldInput: {
      backgroundColor: c.authBg,
      borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13,
      fontSize: 15, color: c.text,
    },
    addressInput: { minHeight: 64, textAlignVertical: 'top' },
    fieldInputError: { borderColor: c.error },
    errorText: { fontSize: 12, color: c.error, marginTop: 4 },

    modalActions: { flexDirection: 'row', gap: 12, marginTop: 8 },
    modalBtnCancel: {
      flex: 1, borderRadius: 14, paddingVertical: 15,
      alignItems: 'center', borderWidth: 1.5, borderColor: c.authBorder,
    },
    modalBtnCancelText: { fontSize: 15, fontWeight: '600', color: c.authTextSecondary },
    modalBtnSave: {
      flex: 1, borderRadius: 14, paddingVertical: 15,
      alignItems: 'center', backgroundColor: c.turquoise,
    },
    modalBtnSaveText: { fontSize: 15, fontWeight: '700', color: c.black },
  });
}
