# Build, Test & Release Workflow (`aim-grammar`)

## Commands (Run from `/home/kingb/aim-grammar`)
- `npm test` — Builds `@aim-grammar/core`, runs Vitest across `packages/core` (30 tests) and `apps/extension` (9 tests).
- `npm run typecheck` — Builds `@aim-grammar/core` declarations, runs `tsc --noEmit` across both workspaces.
- `npm run build` — Compiles `@aim-grammar/core` and bundles minified MV3 extension to `apps/extension/dist` (stamping version from `apps/extension/package.json` into `dist/manifest.json`).
- `npm run sync:win` — Builds and mirrors `apps/extension/dist` to `/mnt/c/Users/<user>/aim-grammar-ext` (`C:\Users\<user>\aim-grammar-ext`) for Windows 11 Chrome/Brave/Edge (override via `AIM_WIN_USER` or `AIM_WIN_EXT_DIR`).
- `npm run bump:win` — Auto-increments patch version across root `package.json`, `packages/core/package.json`, `apps/extension/package.json`, and `apps/extension/public/manifest.json`, then runs `npm run sync:win`.

## Browser Testing Locations (Operator Machine: WSL2 + Windows 11)
- **Windows 11 Chrome / Brave / Edge:** Load unpacked from `C:\Users\kingb\aim-grammar-ext` (avoids WSL UNC disconnects).
- **WSL Linux Chrome / Chromium:** Load unpacked from `/home/kingb/aim-grammar/apps/extension/dist`.
- **Grammarly Extension ID:** `kbfnbcaeplbcioakkpcpgfkobkghlhen` (found in Windows Chrome Default + Profile 22, Windows Brave Default, WSL Chrome Default).

## GitOps Workflow
- Never edit application code directly on `main`. Always use `./aim fix <slug>`, test inside `workspace/issue-<slug>`, commit explicit files, and promote with `../../aim promote`.
- Pure `memory-wiki/**` and `HANDOFF.md` updates are exempt and push directly to `origin/main`.
