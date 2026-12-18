const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// lucide-react-native publishes its React Native entry point as .mjs and
// imports each icon from another .mjs file. Metro lists mjs as an additional
// extension by default, but does not resolve it as a source extension.
if (!config.resolver.sourceExts.includes("mjs")) {
  config.resolver.sourceExts.push("mjs");
}

module.exports = config;
