import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.craft.betray',
  appName: 'Craft & Betray',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
