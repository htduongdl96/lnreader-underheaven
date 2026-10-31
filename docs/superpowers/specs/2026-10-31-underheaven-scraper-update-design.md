# Design: Under Heaven Plugin Scraper Update

## Intent and Why
`under-heaven.com` updated its site theme to a custom "Under Heaven Discovery" (`.uhd`) architecture. The previous plugin scraper selectors (which targeted legacy `.card` elements and static search query URLs) broke, returning 0 novels and empty synopses. This update restores scraping functionality for library browsing, novel details, chapter lists, and search.

## Goals, Non-goals, Anti-goals
- **Goals**:
  - Successfully fetch and parse all novels in `popularNovels` from `https://under-heaven.com/library/`.
  - Accurately parse novel metadata (title, author, cover, status, genres, summary from `.story__summary`).
  - Correctly extract all chapters with clean titles, paths, and release timestamps from `.story__chapters`.
  - Enable robust novel search via the site's native AJAX endpoint (`/wp-admin/admin-ajax.php`, `action: 'uhd_search'`).
  - Retain chapter content parsing via `.chapter__content`.
- **Non-goals**:
  - Adding complex multi-page filtering or comment scraping.
  - Modifying other repository tools or dependencies.
- **Anti-goals**:
  - Looping infinitely on pagination (library contains all 58 novels on page 1 without pagination).
  - Mixing in navigation links ("First chapter", "Latest chapter") as novel chapters.

## Constraints
- Must conform to LNReader `Plugin.PluginBase` interface.
- Must compile under `npm run build:compile` and pass manifest building via `npm run build:manifest`.
- Must handle both standalone Node environments and LNReader runtime.

## Approaches Considered
1. **Hybrid DOM Scraping + Native Search AJAX (Chosen)**:
   - Scrape `/library/` using `.uhd-card` for popular novels.
   - Use `POST /wp-admin/admin-ajax.php` with `action=uhd_search&mode=novels` for search queries.
   - Parse novel details with `.story__summary` and `.story__chapters .chapter-group__list-item-link`.
   - *Why chosen*: Delivers rich search results with cover URLs directly from the server, perfectly matching the site's frontend behavior.
2. **Pure DOM Scraping**:
   - In-memory substring filtering on `/library/` for search queries.
   - *Rejected*: Lacks server-side keyword/synopsis matching.
3. **Pure Catalogue API**:
   - Query `uhd_catalogue` for popular novels.
   - *Rejected*: Catalogue API lacks cover image URLs.

## Implementation Details (How)
1. **`popularNovels(pageNo)`**:
   - If `pageNo > 1`, return `[]`.
   - Fetch `${this.site}/library/`.
   - Iterate over `.uhd-card`.
   - Extract title: `$el.find('.uhd-card-body h3 a').text().trim()`.
   - Extract path: `$el.find('.uhd-card-body h3 a').attr('href').replace(this.site, '')`.
   - Extract cover: `$el.find('img.uhd-cover, img').attr('src') || defaultCover`.
2. **`parseNovel(novelPath)`**:
   - Title: `$('h1.story__identity-title').text().trim() || $('h1').text().trim()`.
   - Author: `$('.story__identity-meta a, a[rel="author"]').text().trim()`.
   - Cover: `$('.story__thumbnail-image, img.wp-post-image').attr('src') || defaultCover`.
   - Summary: `$('.story__summary, .story__synopsis, .fictioneer-content').text().trim()`.
   - Status: Check `span[class*="status"], div[class*="status"]` for `ongoing`, `completed`, or `hiatus`.
   - Genres: Map text from `a[href*="/genre/"]`.
   - Chapters: Find all `.chapter-group__list-item-link, a[href*="/story/"]` inside `.story__chapters`. Extract `name`, `path`, and parse `time[datetime]` timestamp as `YYYY-MM-DD` releaseTime. Deduplicate by path.
3. **`parseChapter(chapterPath)`**:
   - Return HTML from `$('.chapter__content, .fictioneer-content, .entry-content').html() || ''`.
4. **`searchNovels(searchTerm, pageNo)`**:
   - Send POST request to `${this.site}/wp-admin/admin-ajax.php` with URLSearchParams:
     - `action: 'uhd_search'`
     - `s: searchTerm`
     - `mode: 'novels'`
     - `page: pageNo`
   - Parse JSON `hits` array to `{ name: hit.title, path: hit.url.replace(this.site, ''), cover: hit.cover }`.
   - Fallback: If network/AJAX fails, fetch `/library/` and filter `.uhd-card` by title containing `searchTerm`.

## What's Left to the Builder
- Drop-in implementation into `plugins/english/UnderHeaven.ts`.
- Running verification against the live site (`popularNovels`, `parseNovel`, `searchNovels`, `parseChapter`).
- Verifying `npm run build:full`.
