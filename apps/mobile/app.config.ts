import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => {
  const plugins = [...(config.plugins ?? [])];
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();
  const iosGoogleMapsApiKey = process.env.GOOGLE_MAPS_IOS_API_KEY?.trim();

  if (androidGoogleMapsApiKey || iosGoogleMapsApiKey) {
    plugins.push([
      "react-native-maps",
      {
        ...(androidGoogleMapsApiKey ? { androidGoogleMapsApiKey } : {}),
        ...(iosGoogleMapsApiKey ? { iosGoogleMapsApiKey } : {}),
      },
    ]);
  }
  plugins.push("expo-secure-store");
  plugins.push([
    "expo-image-picker",
    {
      photosPermission:
        "Izipark necesita acceder a tus fotos para adjuntarlas a un reporte.",
    },
  ]);

  return {
    ...config,
    plugins,
    extra: {
      ...config.extra,
      googleMapsConfigured: Boolean(androidGoogleMapsApiKey),
      googleMapsIosConfigured: Boolean(iosGoogleMapsApiKey),
    },
  } as ExpoConfig;
};
