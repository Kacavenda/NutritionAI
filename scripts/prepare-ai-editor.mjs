// Produce a standalone index.ts for Supabase's browser editor. Includes no env files.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
const base = 'supabase/functions';
const { imports } = JSON.parse(readFileSync(base + '/deno.json', 'utf8'));
const { outputFiles } = await build({
  entryPoints: [base + '/ai-chat/index.ts'], bundle: true, format: 'esm', platform: 'neutral',
  target: 'es2022', charset: 'utf8', write: false, external: ['zod/v4'],
});
const output = outputFiles[0].text.replace('from "zod/v4"', 'from "' + imports['zod/v4'] + '"');
if (!output.includes('from "npm:zod@') || !output.includes('Deno.serve(') ||
    /sb_(?:secret|publishable)_\w{10,}|sk-[a-zA-Z0-9_-]{20,}|https:\/\/[a-z0-9]+\.supabase\.co|service_role/i.test(output)) {
  throw new Error('Check the imports and server bundle before deploying.');
}
mkdirSync('.expo', { recursive: true });
writeFileSync('.expo/nutritionai-ai-chat.txt', output);
console.log('Prepared .expo/nutritionai-ai-chat.txt for the Edge editor.');
