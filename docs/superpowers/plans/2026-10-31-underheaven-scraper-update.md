# Implementation Plan: Under Heaven Plugin Scraper Update

**Spec:** `docs/superpowers/specs/2026-10-31-underheaven-scraper-update-design.md`

## Task 1: Update UnderHeaven.ts Scraper Methods
- Update `popularNovels` to parse `.uhd-card` from `${this.site}/library/` and return `[]` when `pageNo > 1`.
- Update `parseNovel` to extract summary from `.story__summary`, parse chapters from `.story__chapters`, and parse `releaseTime` from `time[datetime]`.
- Update `parseChapter` to ensure `.chapter__content` is used.
- Update `searchNovels` to query `/wp-admin/admin-ajax.php` with `action: 'uhd_search'` and `mode: 'novels'`, with library in-memory fallback.
- Verify TypeScript compilation with `npm run build:compile`.

## Task 2: Live Integration Testing & Build Manifest
- Run live test against `under-heaven.com` for `popularNovels(1)`, `parseNovel('/story/how-could-the-villainous-young-master-be-a-saintess/')`, `searchNovels('magical', 1)`, and `parseChapter(...)`.
- Run `npm run build:full` to verify TypeScript compile + manifest generation.
- Commit all changes to git.
