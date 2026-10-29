import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => {
  const plugins = [...(config.plugins ?? [])];
  plugins.push("@maplibre/maplibre-react-native");
  plugins.push("expo-secure-store");
  plugins.push([
    "expo-image-picker",
    {
      photosPermission:
        "Izipark necesita acceder a tus fotos para adjuntarlas a un reporte.",
    },
  ]);

  return { ...config, plugins };
};
