import { ImageSourcePropType } from 'react-native';

export interface ThemeAssets {
  splash: ImageSourcePropType;
  welcome: ImageSourcePropType;
  location: ImageSourcePropType;
  profile: ImageSourcePropType;
  login: ImageSourcePropType;
  // Imagem de fundo das telas de formulário/menu do motorista (Perfil,
  // Documentos, Bancário, Veículo etc.) — ver ScreenBackground em
  // @shared/components. Não é a mesma coisa que `splash`/`welcome`/
  // `location`/`profile`/`login`, que são mockups de tela inteira.
  background: ImageSourcePropType;
}

export const darkAssets: ThemeAssets = {
  splash:     require('../../../assets/themes/dark/Tela-Abertura-Dark.png'),
  welcome:    require('../../../assets/themes/dark/Tela-Começar-Dark.png'),
  location:   require('../../../assets/themes/dark/Tela-Localização-Dark.png'),
  profile:    require('../../../assets/themes/dark/Tela-Perfil-Dark.png'),
  login:      require('../../../assets/themes/dark/Tela -Login-Dark.png'),
  background: require('../../../assets/themes/dark/Background-Dark.png'),
};
