import { registerRootComponent } from 'expo';

import App from './App';
// P0-17 — a tarefa de GPS em segundo plano precisa estar definida antes do
// registro do app (o sistema pode acordar o JS só para ela).
import './src/modules/driver/services/gpsSegundoPlano';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
