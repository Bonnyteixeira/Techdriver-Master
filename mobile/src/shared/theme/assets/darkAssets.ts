import { ImageSourcePropType } from 'react-native';

export interface ThemeAssets {
  splash: ImageSourcePropType;
  welcome: ImageSourcePropType;
  location: ImageSourcePropType;
  profile: ImageSourcePropType;
  login: ImageSourcePropType;
}

export const darkAssets: ThemeAssets = {
  splash:   require('../../../assets/themes/dark/Tela-Abertura-Dark.png'),
  welcome:  require('../../../assets/themes/dark/Tela-Começar-Dark.png'),
  location: require('../../../assets/themes/dark/location-dark.png'),
  profile:  require('../../../assets/themes/dark/profile-dark.png'),
  login:    require('../../../assets/themes/dark/Tela -Login-Dark.png'),
};
