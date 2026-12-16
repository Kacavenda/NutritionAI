const { getDefaultConfig } = require('expo/metro-config');
const { createHash } = require('node:crypto');
const config = getDefaultConfig(__dirname);
// Expo inlines public variables into transformed modules. Keep fixture and real
// project configuration in separate cache namespaces, including parallel exports.
config.cacheVersion = `nutritionai-${createHash('sha256').update(JSON.stringify([
  process.env.EXPO_PUBLIC_AI_CHAT_ENABLED ?? '',
  process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
])).digest('hex')}`;
module.exports = config;
