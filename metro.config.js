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
// A local, encrypted snapshot for Expo Go only. Never bundle it in app exports.
const { readFile } = require('node:fs');
const { join } = require('node:path');
const enhance = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const next = enhance ? enhance(middleware, server) : middleware;
  return (req, res, done) => {
    if (req.method !== 'GET' || req.url !== '/__nutritionai/blocks-v1') return next(req, res, done);
    readFile(join(__dirname, '.expo', 'blocks-v1.sealed'), (error, bytes) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/octet-stream');
      if (error) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.end(bytes);
    });
  };
};
module.exports = config;
