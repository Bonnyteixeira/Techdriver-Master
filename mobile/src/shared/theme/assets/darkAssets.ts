import { ImageSourcePropType } from 'react-native';

export interface ThemeAssets {
  splash: ImageSourcePropType;
  welcome: ImageSourcePropType;
  location: ImageSourcePropType;
  profile: ImageSourcePropType;
}

export const darkAssets: ThemeAssets = {
  splash:   require('../../../assets/themes/dark/splash-dark.jpeg'),
  welcome:  require('../../../assets/themes/dark/welcome-dark.png'),
  location: require('../../../assets/themes/dark/location-dark.png'),
  profile:  require('../../../assets/themes/dark/profile-dark.png'),
};
