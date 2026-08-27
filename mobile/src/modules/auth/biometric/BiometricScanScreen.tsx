import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal as RNModal, View, Text, StyleSheet, TouchableOpacity, Animated, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Svg, { Circle } from 'react-native-svg';
import { Fingerprint, ScanFace, Check, X as XIcon } from 'lucide-react-native';
import { ScreenBackground, LOGO_SAFE_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';
import { biometrics, BiometricIconType } from '@core/security/biometrics';

type ScanStatus = 'scanning' | 'success' | 'error';

interface BiometricScanScreenProps {
  visible: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}

const INNER_SIZE = 240; // círculo com a câmera/ícone
const OUTER_SIZE = INNER_SIZE + 30; // caixa do arco giratório + cantos de mira
const ARC_RADIUS = OUTER_SIZE / 2 - 3;
const ARC_CIRCUMFERENCE = 2 * Math.PI * ARC_RADIUS;

// Tela de captura biométrica — mesmo padrão visual do resto do app
// (ScreenBackground + logo, igual toda outra tela do sistema, nunca
// full-bleed cobrindo a marca) com o círculo de scan por cima do conteúdo,
// no estilo usado por grandes apps de reconhecimento facial: câmera frontal
// ao vivo recortada em círculo, anel "respirando" (efeito de aproximação),
// arco girando em volta indicando escaneamento em progresso e cantos de
// mira. Em aparelhos só com leitor de digital (sem Face ID) o círculo mostra
// só o ícone, sem câmera.
//
// Importante: a câmera aqui é 100% cosmética — quem autentica de verdade
// continua sendo o Face ID/BiometricPrompt do sistema operacional
// (biometrics.authenticate(), hardware seguro do aparelho). Nenhum frame de
// vídeo é capturado, salvo ou enviado a lugar nenhum; se a permissão de
// câmera for negada, o círculo cai pro ícone estático e a autenticação real
// continua funcionando normalmente.
export default function BiometricScanScreen({ visible, onSuccess, onCancel }: BiometricScanScreenProps) {
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  useHideStatusBarOnVisible(visible);

  const [status, setStatus] = useState<ScanStatus>('scanning');
  const [iconType, setIconType] = useState<BiometricIconType>('fingerprint');
  const [permission, requestPermission] = useCameraPermissions();
  const runningRef = useRef(false);

  const pulse = useRef(new Animated.Value(1)).current;
  const arcRotate = useRef(new Animated.Value(0)).current;
  const resultScale = useRef(new Animated.Value(0)).current;

  const showCamera = iconType === 'face' && !!permission?.granted;
  const arcLength = ARC_CIRCUMFERENCE * 0.24;

  const runAuth = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    try {
      const icon = await biometrics.getIconType();
      setIconType(icon);
      const ok = await biometrics.authenticate(
        icon === 'face' ? 'Posicione seu rosto para ativar o Face ID' : 'Toque no sensor para ativar sua digital',
      );
      setStatus(ok ? 'success' : 'error');
    } catch {
      setStatus('error');
    } finally {
      runningRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    setStatus('scanning');
    resultScale.setValue(0);
    biometrics.getIconType().then((icon) => {
      setIconType(icon);
      if (icon === 'face' && !permission?.granted) requestPermission().catch(() => {});
    }).catch(() => {});
    const t = setTimeout(runAuth, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Anel "respirando" — efeito de aproximação (a moldura pulsa como se
  // estivesse ajustando o foco/distância do rosto) enquanto escaneia.
  useEffect(() => {
    if (status !== 'scanning') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.05, duration: 950, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 950, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [status, pulse]);

  // Arco girando continuamente em volta do círculo — leitura de
  // "escaneando", mesmo padrão do anel de progresso do setup de Face ID.
  useEffect(() => {
    if (status !== 'scanning') return;
    arcRotate.setValue(0);
    const loop = Animated.loop(
      Animated.timing(arcRotate, { toValue: 1, duration: 2000, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [status, arcRotate]);

  // Selo de resultado (check verde / X vermelho) "estoura" ao concluir
  useEffect(() => {
    if (status === 'scanning') return;
    Animated.spring(resultScale, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }).start();
    if (status === 'success') {
      const t = setTimeout(onSuccess, 1100);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const Icon = iconType === 'face' ? ScanFace : Fingerprint;
  const arcSpin = arcRotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const arcColor = status === 'success' ? colors.success : status === 'error' ? colors.error : colors.turquoise;

  const title = status === 'success'
    ? 'Verificado com sucesso!'
    : status === 'error'
      ? 'Não foi possível confirmar'
      : iconType === 'face' ? 'Reconhecendo seu rosto...' : 'Leia sua digital...';

  const subtitle = status === 'success'
    ? 'Sua biometria foi registrada. Da próxima vez, entrar é só um toque.'
    : status === 'error'
      ? 'Tente novamente ou cancele para continuar com senha.'
      : iconType === 'face'
        ? 'Centralize o rosto dentro do círculo e mantenha-o parado.'
        : 'Mantenha o dedo parado sobre o sensor.';

  return (
    <RNModal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <ScreenBackground>
        <SafeAreaView style={s.root} edges={['top', 'bottom']}>
          <View style={s.content}>
            <View style={s.scanBox}>
              {status === 'scanning' && (
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { transform: [{ rotate: arcSpin }] }]}>
                  <Svg width={OUTER_SIZE} height={OUTER_SIZE}>
                    <Circle
                      cx={OUTER_SIZE / 2} cy={OUTER_SIZE / 2} r={ARC_RADIUS}
                      stroke={colors.turquoise} strokeWidth={4} strokeLinecap="round" fill="none"
                      strokeDasharray={`${arcLength} ${ARC_CIRCUMFERENCE - arcLength}`}
                    />
                  </Svg>
                </Animated.View>
              )}

              <View style={[s.bracket, s.bracketTL, { borderColor: arcColor + '80' }]} />
              <View style={[s.bracket, s.bracketTR, { borderColor: arcColor + '80' }]} />
              <View style={[s.bracket, s.bracketBL, { borderColor: arcColor + '80' }]} />
              <View style={[s.bracket, s.bracketBR, { borderColor: arcColor + '80' }]} />

              <Animated.View
                style={[
                  s.innerCircle,
                  status === 'success' && s.innerCircleSuccess,
                  status === 'error' && s.innerCircleError,
                  { transform: [{ scale: status === 'scanning' ? pulse : 1 }] },
                ]}
              >
                {showCamera && <CameraView style={StyleSheet.absoluteFillObject} facing="front" active={visible} />}

                {status !== 'scanning' && (
                  <View style={[StyleSheet.absoluteFillObject, status === 'success' ? s.resultWashSuccess : s.resultWashError]} />
                )}

                {status === 'scanning' ? (
                  !showCamera && <Icon size={64} color={colors.turquoise} />
                ) : (
                  <Animated.View style={{ transform: [{ scale: resultScale }] }}>
                    {status === 'success' ? (
                      <Check size={60} color={colors.success} />
                    ) : (
                      <XIcon size={60} color={colors.error} />
                    )}
                  </Animated.View>
                )}
              </Animated.View>
            </View>

            <Text style={s.title}>{title}</Text>
            <Text style={s.subtitle}>{subtitle}</Text>
          </View>

          <View style={s.bottomBlock}>
            {status === 'error' ? (
              <>
                <TouchableOpacity style={s.primaryBtn} onPress={runAuth} activeOpacity={0.85}>
                  <Text style={s.primaryLabel}>Tentar Novamente</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.cancelBtn} onPress={onCancel} activeOpacity={0.75}>
                  <Text style={s.cancelLabel}>Cancelar</Text>
                </TouchableOpacity>
              </>
            ) : status === 'scanning' ? (
              <TouchableOpacity style={s.cancelBtn} onPress={onCancel} activeOpacity={0.75}>
                <Text style={s.cancelLabel}>Cancelar</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </SafeAreaView>
      </ScreenBackground>
    </RNModal>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const bracketSize = 26;
  const bracketThickness = 3;
  return StyleSheet.create({
    root: { flex: 1 },
    content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingTop: LOGO_SAFE_TOP },
    scanBox: {
      width: OUTER_SIZE, height: OUTER_SIZE, alignItems: 'center', justifyContent: 'center', marginBottom: 30,
    },
    innerCircle: {
      width: INNER_SIZE, height: INNER_SIZE, borderRadius: INNER_SIZE / 2,
      borderWidth: 1.5, borderColor: c.turquoise + '55',
      backgroundColor: c.turquoise + '14',
      alignItems: 'center', justifyContent: 'center',
      overflow: 'hidden',
    },
    innerCircleSuccess: { borderColor: c.success + '66', backgroundColor: c.success + '14' },
    innerCircleError: { borderColor: c.error + '66', backgroundColor: c.error + '14' },
    resultWashSuccess: { backgroundColor: c.success + '2E' },
    resultWashError: { backgroundColor: c.error + '2E' },
    bracket: { position: 'absolute', width: bracketSize, height: bracketSize },
    bracketTL: { top: 0, left: 0, borderTopWidth: bracketThickness, borderLeftWidth: bracketThickness, borderTopLeftRadius: 10 },
    bracketTR: { top: 0, right: 0, borderTopWidth: bracketThickness, borderRightWidth: bracketThickness, borderTopRightRadius: 10 },
    bracketBL: { bottom: 0, left: 0, borderBottomWidth: bracketThickness, borderLeftWidth: bracketThickness, borderBottomLeftRadius: 10 },
    bracketBR: { bottom: 0, right: 0, borderBottomWidth: bracketThickness, borderRightWidth: bracketThickness, borderBottomRightRadius: 10 },
    title: { fontSize: 20, fontWeight: '800', color: textColor, textAlign: 'center', marginBottom: 8, letterSpacing: -0.2 },
    subtitle: { fontSize: 13.5, color: c.authTextSecondary, textAlign: 'center', lineHeight: 20, maxWidth: 300 },
    bottomBlock: { paddingHorizontal: 24, paddingBottom: 28, paddingTop: 12, gap: 12 },
    primaryBtn: {
      backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15, alignItems: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 4,
    },
    primaryLabel: { fontSize: 14.5, color: c.black, fontWeight: '800' },
    cancelBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 1.5, borderColor: c.authBorder },
    cancelLabel: { fontSize: 14.5, color: c.authTextSecondary, fontWeight: '700' },
  });
}
