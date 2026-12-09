import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Identificador propio: con otro igual, esta app y NutriLinkMov se reemplazarían en el teléfono
  appId: 'cl.nutrilink.nutricionista',
  appName: 'NutriLink Nutri',
  webDir: 'www',
  android: {
    // Desde Android 15, la app se dibuja debajo de las barras del sistema. Con esto queda entre ellas.
    adjustMarginsForEdgeToEdge: 'auto'
  },
  plugins: {
    Keyboard: {
      // Con el ajuste de arriba, el teclado ya no achica la pantalla por sí solo y tapa los campos
      resizeOnFullScreen: true
    }
  }
};

export default config;
