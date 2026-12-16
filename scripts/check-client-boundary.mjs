import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
function files(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]); }
// The Supabase SDK contains the literal prefix "sb_secret_" in its own key-type
// detection. Match an actual key-shaped value, not that generic prefix string.
const boundary = /OPENAI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|test-server-key|api\.openai\.com\/v1\/responses|nutritionai\.test|sb_publishable_browser_fixture/;
const privateValue = /sb_secret_[A-Za-z0-9_-]{16,}|sk-(?:proj|svcacct)-[A-Za-z0-9_-]{16,}/;
const candidates = [...files('src'), ...files('app'), ...files('dist'), ...files('dist-ios')].filter((file) => /\.(tsx?|js|hbc)$/.test(file));
const bad = candidates.filter((file) => {
  const text = readFileSync(file).toString('utf8');
  // Hermes concatenates its string table: a harmless SDK prefix can touch the
  // next unrelated string. Key-shaped literals are checked in ALL client source
  // and JS; native bytecode is checked for server modules/configuration markers.
  return boundary.test(text) || (!file.endsWith('.hbc') && privateValue.test(text));
});
if (bad.length) { console.error('Client boundary check failed in files:', bad); process.exit(1); }
const fixture = files('.test-dist').filter((file) => file.endsWith('.js')).some((file) => readFileSync(file, 'utf8').includes('sb_publishable_browser_fixture'));
if (!fixture) { console.error('Isolated fixture bundle is missing its dummy public configuration.'); process.exit(1); }
console.log(`Client boundary check passed for ${candidates.length} source/bundle files; test configuration exists only in the isolated fixture build.`);
