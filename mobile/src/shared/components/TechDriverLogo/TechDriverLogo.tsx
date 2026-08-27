import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';

const PIN = 68;
const WHEEL = 40;
const HUB = 8;
const BW = 2.5;
const SPOKE_W = 2.5;
const SPOKE_H = WHEEL / 2 - BW - HUB / 2;
const SPOKE_OFFSET = WHEEL / 2 - BW - SPOKE_H / 2;

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    wrap: { alignItems: 'center' },
    iconWrap: { alignItems: 'center', marginBottom: 10 },
    pinCircle: {
      width: PIN, height: PIN, borderRadius: PIN / 2,
      borderWidth: BW, borderColor: c.turquoise,
      backgroundColor: c.authBg,
      alignItems: 'center', justifyContent: 'center',
    },
    wheelRing: {
      width: WHEEL, height: WHEEL, borderRadius: WHEEL / 2,
      borderWidth: BW, borderColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
    },
    spoke: {
      position: 'absolute',
      width: SPOKE_W, height: SPOKE_H,
      backgroundColor: c.turquoise,
      borderRadius: SPOKE_W / 2,
      top: BW, left: (WHEEL - SPOKE_W) / 2,
    },
    hub: {
      position: 'absolute',
      width: HUB, height: HUB, borderRadius: HUB / 2,
      backgroundColor: c.turquoise,
    },
    pinTail: {
      width: 0, height: 0,
      borderLeftWidth: 13, borderRightWidth: 13, borderTopWidth: 22,
      borderLeftColor: 'transparent', borderRightColor: 'transparent',
      borderTopColor: c.turquoise,
      marginTop: -BW,
    },
    nameRow: { flexDirection: 'row', marginTop: 4 },
    nameTech: { fontSize: 30, fontWeight: '800', color: c.turquoiseText, letterSpacing: -0.5 },
    nameDriver: { fontSize: 30, fontWeight: '800', color: c.authText, letterSpacing: -0.5 },
    slogan: { fontSize: 10, color: c.authTextSecondary, letterSpacing: 2.5, marginTop: 4 },
  });
}

function Spoke({ deg, spokeStyle }: { deg: number; spokeStyle: object }) {
  return (
    <View
      style={[spokeStyle, {
        transform: [
          { translateY: SPOKE_OFFSET },
          { rotate: `${deg}deg` },
          { translateY: -SPOKE_OFFSET },
        ],
      }]}
    />
  );
}

export default function TechDriverLogo({ showSlogan = true }: { showSlogan?: boolean }) {
  const s = useThemedStyles(createStyles);
  const { colors, theme } = useTheme();
  // Gold: esta wordmark aparece sobre fundos claros/creme (splash/welcome/
  // login) — "Tech" em dourado sobre creme fica ilegível.
  const accentText = theme === 'gold' ? colors.authText : colors.turquoise;

  return (
    <View style={s.wrap}>
      <View style={s.iconWrap}>
        <View style={s.pinCircle}>
          <View style={s.wheelRing}>
            <Spoke deg={0} spokeStyle={s.spoke} />
            <Spoke deg={120} spokeStyle={s.spoke} />
            <Spoke deg={-120} spokeStyle={s.spoke} />
            <View style={s.hub} />
          </View>
        </View>
        <View style={s.pinTail} />
      </View>
      <View style={s.nameRow}>
        <Text style={[s.nameTech, { color: accentText }]}>Tech</Text>
        <Text style={s.nameDriver}>Driver</Text>
      </View>
      {showSlogan && <Text style={s.slogan}>MOBILIDADE E CONFIANÇA</Text>}
    </View>
  );
}
