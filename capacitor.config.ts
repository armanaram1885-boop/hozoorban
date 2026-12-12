import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ir.hozorban.app',
  appName: 'حضوربان',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
