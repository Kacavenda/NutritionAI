# NutritionAI — AI-first text assistant and local journal

The Expo SDK 58 iPhone app includes a private text assistant, a local SQLite journal, Supabase synchronization and a separate demo. The deployed `ai-chat` function checks the signed-in owner and reads daily nutrition and hydration totals. The device validates proposed actions, saves the results and synchronizes them. Single factual additions allow Undo. Edits, deletions, batches and profile changes require confirmation.

**AI setup, secrets, deployment and iPhone test steps:** [AI architecture](AI_ARCHITECTURE.md). **Automated test evidence and limits:** [AI verification](docs/AI_VERIFICATION.md).

Start here: [Run on iPhone](RUN_ON_IPHONE.md), [local journal details and verification](docs/LOCAL_JOURNAL.md), [initial architecture](docs/ITERATION_1.md), [verification history](docs/VERIFICATION.md), [changelog](CHANGELOG.md).

Open **Ishrana → Otvori moj dnevnik**, or **Podešavanja → Moji podaci**, to begin. Personal entries and goals start empty; demonstration values are never copied into the personal journal. Switching back to Demo does not erase anything. In personal mode, check the signed-in assistant under **AI podešavanja → Proveri AI vezu**. Questions about today's recorded water and total fluid can be answered directly from Supabase. Model requests share selected journal context with OpenAI through Supabase. See [database status](DATABASE_PHASE3.md).

```powershell
cd path\to\NutritionAI
npx.cmd expo login
npm.cmd start
```

The original handoff documentation below is preserved for planning context; its description of an unimplemented package refers to the original ZIP.

---

# Original project handoff, 14 October 2026

These are the *agreed requirements, initial unexecuted SQL draft, design references and starter prompt* for the private iPhone 17 Pro Max app. **This package is not an already implemented application** and Codex does not automatically see the complete original ChatGPT conversation. Start with the summary files below.

## Contents
- `AGENTS.md` — standing instructions Codex reads from repo root.
- `PROJECT_CONTEXT.md` — decisions across this ChatGPT planning discussion.
- `DESIGN.md` — minimal approved Home, blue/purple palette, light/dark and screenshots.
- `FEATURES.md` — MVP scope, invariants and implementation phases.
- `DATABASE_PHASE3.md` — database data model rationale.
- `OFFLINE_SYNC.md` — architecture and conflict-handling requirements.
- `supabase/migrations/202610140001_initial_schema.sql` — **UNTESTED DRAFT** migration. The file received a duplicate-column cleanup; do not apply blindly to an existing project.
- `CODEX_START_PROMPT.md` — ready-to-paste iteration-1 prompt.
- `assets/references/approved_dashboard_light_dark.png` — approved Home reference.
- `assets/references/hydration_card_placement.png` — specific widget placement markup.
- `assets/references/inspiration_*.png` — user-provided general visual references.
- `.env.example` — safe public-variable names only, no real secrets.

## Start here on Windows
1. Extract this ZIP to a clean folder, e.g. `Desktop\NutritionAI`.
2. Open that *folder* in VS Code / Codex; ensure `AGENTS.md` is at the repository root.
3. Copy the body of `CODEX_START_PROMPT.md` into Codex and ask it to implement iteration 1.
4. Let Codex create/install the Expo project; it will provide current version-compatible commands. Do not overwrite your approved design refs.
5. Install Expo Go on iPhone and sign in with the same (free) Expo account as the development CLI. Then run the Expo dev server on Windows and scan QR with iPhone Camera. Use tunnel mode if LAN fails.
6. Review Home in Light & Dark on your phone. Only after approval proceed to Nutrition/Hydration and Supabase deployment phases.

## Supabase / secrets
- You already have a Supabase account. You may create a fresh **development project** later; no need to share database passwords.
- Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` locally; these are client-public values but depend on correct RLS. Never embed the Supabase `service_role` key, OpenAI secret, database password, or personal credentials in mobile code or ChatGPT prompts.
- Database migration is a draft and **has not** been validated in a live Supabase environment. Verify it, especially RLS with two different users, before applying.
- Expo Go is a temporary testing shell, not a freely installed independent `.ipa`. Later a standalone iOS install normally requires Apple's paid developer program.
