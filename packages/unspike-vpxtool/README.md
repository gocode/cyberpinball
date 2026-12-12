# unspike-vpxtool

Command-line tool that prepares a copy of a VPX table for [UnSpike](https://github.com/mGGk-fr/unspike-emulator) (MIT licence, `vendor/LICENSE`).
The published UnSpike release cannot prepare a table without its window, so Cyber Pinball builds this tool from its sources.

## Origin

`vendor/` was extracted from tag `v1.1.0` (commit `35e51adc`) with `git archive`, without the engine or dynarmic: `src/vpx`, `src/version.h`, `compat/` and `LICENSE`.
Removed: the COM controller and its registration.

One change, in `vendor/src/vpx/vpxtool.cpp`: `patch <table> <folder> [maps...]` takes the names of the table maps to try, as the UnSpike launcher does.

## Build

```
node scripts/unspike-vpxtool.mjs
```

`npm run fabriquer` ships the tool, `UnSpike.vbs` and the licence in `natif\unspike`.

To move to another UnSpike version: take `vendor/` from the new tag, apply the change again, and regenerate `packages/core/src/spikemaps-data.ts` (the `unspike-installer` test compares the two).
