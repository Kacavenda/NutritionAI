import { spawnSync } from 'node:child_process';
// Isolated browser build. These public dummy values never touch .env or the real dist.
const result = spawnSync(process.execPath, ['node_modules/expo/bin/cli', 'export', '--platform', 'web', '--output-dir', '.test-dist'], {
  stdio: 'inherit', env: { ...process.env, EXPO_PUBLIC_AI_CHAT_ENABLED: 'true', EXPO_PUBLIC_SUPABASE_URL: 'https://nutritionai.test', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_browser_fixture', EXPO_NO_TELEMETRY: '1' },
});
process.exit(result.status ?? 1);
