import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { useImagePicker } from '../hooks/useImagePicker';
import { DocumentDraft, DriverDocumentTypeDto } from '../types/driverRegistration.types';

interface DocumentUploadItemProps {
  type: DriverDocumentTypeDto;
  doc: DocumentDraft | undefined;
  onUpload: (doc: DocumentDraft) => void;
  onRemove: () => void;
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      borderWidth: 1.5, borderColor: c.authBorder, borderRadius: 14,
      backgroundColor: c.authSurface, padding: 16, marginBottom: 12,
    },
    cardDone: { borderColor: c.turquoise },
    headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8 },
    nameWrap: { flex: 1, marginRight: 8 },
    name: { fontSize: 15, fontWeight: '700', color: c.text },
    required: { color: c.error },
    desc: { fontSize: 12, color: c.authTextSecondary, marginTop: 2 },
    thumb: { width: 52, height: 52, borderRadius: 10 },
    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
    actionBtn: {
      flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center',
      borderWidth: 1, borderColor: c.turquoise,
    },
    actionBtnText: { color: c.turquoiseText, fontSize: 13, fontWeight: '600' },
    removeBtn: { borderColor: c.error },
    removeBtnText: { color: c.error, fontSize: 13, fontWeight: '600' },
    statusBadge: {
      alignSelf: 'flex-start', backgroundColor: c.turquoise + '18',
      borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10, marginTop: 8,
    },
    statusText: { fontSize: 11, color: c.turquoiseText, fontWeight: '700' },
  });
}

export default function DocumentUploadItem({ type, doc, onUpload, onRemove }: DocumentUploadItemProps) {
  const s = useThemedStyles(createStyles);
  const { pick, picking } = useImagePicker({ variant: 'document' });

  const handlePick = async (source: 'camera' | 'gallery') => {
    const uri = await pick(source);
    if (uri) onUpload({ uri, nome: `${type.nome}.jpg` });
  };

  return (
    <View style={[s.card, doc && s.cardDone]}>
      <View style={s.headerRow}>
        <View style={s.nameWrap}>
          <Text style={s.name}>{type.nome}{type.obrigatorio && <Text style={s.required}> *</Text>}</Text>
          {!!type.descricao && <Text style={s.desc}>{type.descricao}</Text>}
        </View>
        {doc && <Image source={{ uri: doc.uri }} style={s.thumb} />}
      </View>

      {doc ? (
        <>
          <View style={s.statusBadge}><Text style={s.statusText}>Enviado</Text></View>
          <View style={s.actionsRow}>
            <TouchableOpacity style={s.actionBtn} onPress={() => handlePick('gallery')} activeOpacity={0.8} disabled={picking}>
              <Text style={s.actionBtnText}>Trocar arquivo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.actionBtn, s.removeBtn]} onPress={onRemove} activeOpacity={0.8}>
              <Text style={s.removeBtnText}>Remover</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <View style={s.actionsRow}>
          <TouchableOpacity style={s.actionBtn} onPress={() => handlePick('camera')} activeOpacity={0.8} disabled={picking}>
            <Text style={s.actionBtnText}>Tirar foto</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.actionBtn} onPress={() => handlePick('gallery')} activeOpacity={0.8} disabled={picking}>
            <Text style={s.actionBtnText}>Galeria</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
