import { fetchApi, fetchText } from '@libs/fetch';
import { Plugin } from '@/types/plugin';
import { Filters } from '@libs/filterInputs';
import { load as loadCheerio } from 'cheerio';
import { defaultCover } from '@libs/defaultCover';
import { NovelStatus } from '@libs/novelStatus';
import dayjs from 'dayjs';

class UnderHeaven implements Plugin.PluginBase {
  id = 'underheaven';
  name = 'Under Heaven';
  icon = 'src/en/underheaven/icon.png'; // Need to provide an icon
  site = 'https://under-heaven.com';
  version = '1.0.0';

  async popularNovels(
    pageNo: number,
    {
      showLatestNovels,
      filters,
    }: Plugin.PopularNovelsOptions<typeof this.filters>,
  ): Promise<Plugin.NovelItem[]> {
    const url = `${this.site}/library/page/${pageNo}/`;
    const body = await fetchText(url);
    const $ = loadCheerio(body);

    const novels: Plugin.NovelItem[] = [];

    $('.card').each((i, el) => {
      const $el = $(el);
      const name =
        $el.find('.card__title a, h2 a, h3 a').text().trim() ||
        $el.find('a').attr('title');
      const url = $el.find('a').attr('href');
      const cover = $el.find('img').attr('src') || defaultCover;

      if (name && url) {
        novels.push({
          name,
          cover,
          path: url.replace(this.site, ''),
        });
      }
    });

    return novels;
  }

  async parseNovel(novelPath: string): Promise<Plugin.SourceNovel> {
    const body = await fetchText(this.site + novelPath);
    const $ = loadCheerio(body);

    const novel: Plugin.SourceNovel = {
      path: novelPath,
      name:
        $('h1.story__identity-title').text().trim() ||
        $('h1').text().trim() ||
        'Untitled',
    };

    novel.author = $('.story__identity-meta a, a[rel="author"]').text().trim();
    novel.cover =
      $('.story__thumbnail-image, img.wp-post-image').attr('src') ||
      defaultCover;

    // Synopsis can be under different classes depending on the fictioneer setup
    novel.summary = $('.story__synopsis, .fictioneer-content, .story-synopsis')
      .text()
      .trim();

    const statusText = $('span[class*="status"], div[class*="status"]')
      .text()
      .trim()
      .toLowerCase();
    novel.status = statusText.includes('ongoing')
      ? NovelStatus.Ongoing
      : statusText.includes('completed')
        ? NovelStatus.Completed
        : statusText.includes('hiatus')
          ? NovelStatus.OnHiatus
          : NovelStatus.Unknown;

    const genres: string[] = [];
    $('a[href*="/genre/"]').each((i, el) => {
      genres.push($(el).text().trim());
    });
    novel.genres = genres.join(', ');

    const chapters: Plugin.ChapterItem[] = [];

    // Links to chapters within the story
    $(`a[href*="${novelPath}"]`).each((i, el) => {
      const url = $(el).attr('href');
      const name = $(el).text().trim();

      // Exclude comments, page links, or the story link itself
      if (
        url &&
        name &&
        !name.includes('Comment') &&
        url.includes(novelPath) &&
        url !== this.site + novelPath &&
        !url.includes('#') &&
        !url.includes('?')
      ) {
        chapters.push({
          name,
          path: url.replace(this.site, ''),
          chapterNumber: chapters.length + 1,
        });
      }
    });

    // Deduplicate
    const uniqueChapters = new Map<string, Plugin.ChapterItem>();
    chapters.forEach(ch => uniqueChapters.set(ch.path, ch));
    novel.chapters = Array.from(uniqueChapters.values());

    return novel;
  }

  async parseChapter(chapterPath: string): Promise<string> {
    const body = await fetchText(this.site + chapterPath);
    const $ = loadCheerio(body);

    // Fictioneer chapter content usually in .fictioneer-content or .chapter__content
    const chapterText =
      $('.chapter__content, .fictioneer-content, .entry-content').html() || '';
    return chapterText;
  }

  async searchNovels(
    searchTerm: string,
    pageNo: number,
  ): Promise<Plugin.NovelItem[]> {
    const url = `${this.site}/page/${pageNo}/?s=${encodeURIComponent(searchTerm)}`;
    const body = await fetchText(url);
    const $ = loadCheerio(body);

    const novels: Plugin.NovelItem[] = [];

    // Assuming search results follow similar structure
    $('.card, article').each((i, el) => {
      const $el = $(el);
      const name =
        $el.find('.card__title a, h2 a, h3 a').text().trim() ||
        $el.find('a').attr('title');
      const url = $el.find('a').attr('href');
      const cover = $el.find('img').attr('src') || defaultCover;

      // Ensure it is a story link
      if (name && url && url.includes('/story/')) {
        novels.push({
          name,
          cover,
          path: url.replace(this.site, ''),
        });
      }
    });

    return novels;
  }

  resolveUrl = (path: string, isNovel?: boolean) => this.site + path;
}

export default new UnderHeaven();
