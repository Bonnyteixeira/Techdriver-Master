import React, { useState } from 'react';
import { View } from 'react-native';
import { Modal, Input } from '@shared/components';

interface Props {
  visible: boolean;
  onClose: () => void;
  onConfirm: (range: { dataInicial: string; dataFinal: string }) => void;
}

// Sem lib de calendário instalada no projeto — dois campos de texto
// mascarados DD/MM/AAAA é o seletor "elegante" possível sem adicionar
// dependência nova só pra esta tela.
function maskDate(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('/');
}

function parseDateBR(text: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return null;
  const dd = Number(m[1]);
  const mm = Number(m[2]);
  const yyyy = Number(m[3]);
  const d = new Date(yyyy, mm - 1, dd);
  if (d.getMonth() !== mm - 1 || d.getDate() !== dd) return null; // rejeita 31/02 etc
  return d;
}

export default function PeriodPickerModal({ visible, onClose, onConfirm }: Props) {
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [erro, setErro] = useState('');

  const handleClose = () => {
    setErro('');
    onClose();
  };

  const handleConfirm = () => {
    const dataInicio = parseDateBR(inicio);
    const dataFim = parseDateBR(fim);
    if (!dataInicio || !dataFim) {
      setErro('Informe as duas datas no formato DD/MM/AAAA.');
      return;
    }
    if (dataInicio > dataFim) {
      setErro('A data inicial não pode ser depois da data final.');
      return;
    }
    dataFim.setHours(23, 59, 59, 999);
    setErro('');
    onConfirm({ dataInicial: dataInicio.toISOString(), dataFinal: dataFim.toISOString() });
  };

  return (
    <Modal
      visible={visible}
      title="Período personalizado"
      onClose={handleClose}
      onConfirm={handleConfirm}
      confirmLabel="Aplicar"
      cancelLabel="Cancelar"
    >
      <View style={{ gap: 12 }}>
        <Input
          label="Data inicial"
          placeholder="DD/MM/AAAA"
          keyboardType="number-pad"
          value={inicio}
          onChangeText={(t) => setInicio(maskDate(t))}
          maxLength={10}
        />
        <Input
          label="Data final"
          placeholder="DD/MM/AAAA"
          keyboardType="number-pad"
          value={fim}
          onChangeText={(t) => setFim(maskDate(t))}
          maxLength={10}
          error={erro || undefined}
        />
      </View>
    </Modal>
  );
}
