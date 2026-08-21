import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Switch } from 'react-native';
import { Fingerprint, ScanFace, CheckCircle2 } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { biometrics, BiometricIconType } from '@core/security/biometrics';
import BiometricScanScreen from './BiometricScanScreen';

interface BiometricEnrollCardProps {
  value: boolean;
  onChange: (enabled: boolean) => void;
  title?: string;
  subtitle?: string;
}

// Card de opt-in de biometria usado no wizard de autocadastro do motorista
// (CredentialsScreen, junto da senha) — mesma decisão que hoje só existia
// pós-login (BiometricActivationModal) ou em Configurações → Segurança
// (SegurancaScreen), oferecida um passo antes, no momento em que o
// motorista já está criando as próprias credenciais de acesso. Só ativa de
// verdade (chamada a POST/PATCH no backend) depois que a conta existir —
// aqui só confirma a identidade no aparelho (BiometricScanScreen) e guarda a
// intenção; quem consome é RegistrationSuccessScreen, já com sessão válida.
export default function BiometricEnrollCard({
  value,
  onChange,
  title = 'Ative o Login com Biometria',
  subtitle = 'Use Face ID ou digital para entrar mais rápido nos próximos acessos, sem digitar a senha toda vez.',
}: BiometricEnrollCardProps) {
  const { colors } = useTheme();
  const s = createStyles(colors);

  const [available, setAvailable] = useState<boolean | null>(null);
  const [iconType, setIconType] = useState<BiometricIconType>('fingerprint');
  const [scanVisible, setScanVisible] = useState(false);
  const [justActivated, setJustActivated] = useState(false);
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    Promise.all([biometrics.isAvailable(), biometrics.getIconType()])
      .then(([av, icon]) => {
        setAvailable(av);
        setIconType(icon);
      })
      .catch(() => setAvailable(false));
  }, []);

  useEffect(() => () => { if (successTimer.current) clearTimeout(successTimer.current); }, []);

  // Sem hardware/biometria cadastrada no aparelho — não promete um recurso
  // que não vai funcionar (mesmo critério de SegurancaScreen.handleToggleBiometric).
  if (!available) return null;

  const handleToggle = (next: boolean) => {
    if (!next) {
      onChange(false);
      setJustActivated(false);
      return;
    }
    setScanVisible(true);
  };

  const handleScanSuccess = () => {
    setScanVisible(false);
    onChange(true);
    setJustActivated(true);
    if (successTimer.current) clearTimeout(successTimer.current);
    successTimer.current = setTimeout(() => setJustActivated(false), 3000);
  };

  const Icon = iconType === 'face' ? ScanFace : Fingerprint;

  return (
    <>
      <View style={[s.card, value && s.cardActive]}>
        <View style={[s.iconRing, value && s.iconRingActive]}>
          <Icon size={22} color={value ? colors.turquoise : colors.authTextSecondary} />
        </View>
        <View style={s.textWrap}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.subtitle}>{subtitle}</Text>
          {justActivated && (
            <View style={s.successRow}>
              <CheckCircle2 size={13} color={colors.success} />
              <Text style={s.successText}>Biometria ativada com sucesso!</Text>
            </View>
          )}
        </View>
        <Switch
          value={value}
          onValueChange={handleToggle}
          trackColor={{ true: colors.turquoise, false: colors.border }}
          thumbColor={colors.background}
        />
      </View>

      <BiometricScanScreen
        visible={scanVisible}
        onSuccess={handleScanSuccess}
        onCancel={() => setScanVisible(false)}
      />
    </>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 18,
      padding: 15,
      marginTop: 22,
      backgroundColor: c.authSurface + 'A8',
      borderWidth: 1,
      borderColor: c.authBorder,
    },
    cardActive: { borderColor: c.turquoise + '55' },
    iconRing: {
      width: 44, height: 44, borderRadius: 22,
      borderWidth: 1.5, borderColor: c.authBorder,
      backgroundColor: c.authBg,
      alignItems: 'center', justifyContent: 'center',
    },
    iconRingActive: { borderColor: c.turquoise + '66', backgroundColor: c.turquoise + '14' },
    textWrap: { flex: 1, marginLeft: 13, marginRight: 10 },
    title: { fontSize: 13.5, fontWeight: '700', color: c.text },
    subtitle: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 3, lineHeight: 15.5 },
    successRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
    successText: { fontSize: 11, fontWeight: '700', color: c.success },
  });
}
