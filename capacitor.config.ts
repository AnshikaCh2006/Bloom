import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.bloom.app",
  appName: "Bloom",
  // Unused when server.url is set, kept as a valid placeholder directory
  webDir: "public",
  server: {
    url: "https://bloom-six-roan.vercel.app",
    cleartext: false,
    // Keep only Bloom's origin inside the WebView so Google OAuth opens externally
    allowNavigation: ["bloom-six-roan.vercel.app"],
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#FFFFFF",
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      backgroundColor: "#FFFFFF",
      showSpinner: false,
    },
  },
};

export default config;
