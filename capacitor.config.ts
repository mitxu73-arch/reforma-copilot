import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.reformacopilot.app',
  appName: 'ReformaCopilot',
  webDir: 'dist',
  android: { allowMixedContent: false, backgroundColor: '#f1f4f4' },
};
export default config;
