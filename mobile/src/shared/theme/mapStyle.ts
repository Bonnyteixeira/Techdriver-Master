// Estilo escuro padrão do Google Maps (JSON de style, formato documentado em
// https://developers.google.com/maps/documentation/android-sdk/style-reference)
// — usado nos temas dark/gold pra não quebrar a identidade visual do app com
// um mapa branco do Google por baixo.
export const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#0A1628' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0A1628' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#6B7A90' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#1B2D45' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#132035' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#0F1A2E' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#1B2D45' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#4A5A70' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#080E1A' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#3A4A60' }] },
];
