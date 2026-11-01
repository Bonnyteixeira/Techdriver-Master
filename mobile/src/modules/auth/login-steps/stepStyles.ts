import { StyleSheet } from 'react-native';
import { LOGO_SAFE_TOP } from '@shared/components';
import { ThemeColors } from '@shared/theme';

// Mesmo visual de ForgotPasswordScreen: card translúcido sobre o background
// ilustrado, nunca um painel opaco no topo (não cobre a logo — LOGO_SAFE_TOP).
export function createStepStyles(c: ThemeColors) {
  return StyleSheet.create({
    safe: { flex: 1 },
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    card: {
      backgroundColor: c.authSurface + 'D9',
      borderRadius: 20,
      borderWidth: 1,
      borderColor: c.authBorder,
      padding: 22,
    },
    iconRing: {
      width: 60, height: 60, borderRadius: 30, alignSelf: 'flex-start',
      alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.turquoise + '1A',
      borderWidth: 1, borderColor: c.turquoise + '3D',
      marginBottom: 18,
    },
    title: { fontSize: 20, fontWeight: '800', color: c.authText, letterSpacing: -0.3, marginBottom: 8 },
    body: { fontSize: 13.5, color: c.authTextSecondary, lineHeight: 21, marginBottom: 18 },
    mono: { fontSize: 13, color: c.authText, fontWeight: '700', letterSpacing: 1, textAlign: 'center', marginBottom: 16 },
    qr: { width: 180, height: 180, alignSelf: 'center', marginBottom: 14, borderRadius: 8, backgroundColor: '#fff' },
    btn: {
      backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15,
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      marginTop: 6,
    },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
    errorText: { fontSize: 12.5, color: c.error, marginTop: 14, textAlign: 'center' },
    ghostBtn: { marginTop: 16, paddingVertical: 12, alignItems: 'center' },
    ghostText: { fontSize: 13, fontWeight: '700' },
  });
}
