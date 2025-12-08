import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.distributedgame.app',
  appName: 'Distributed Game System',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;

