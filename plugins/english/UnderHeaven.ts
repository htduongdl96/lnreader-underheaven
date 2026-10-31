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
  icon = 'src/en/underheaven/icon.png';
  site = 'https://under-heaven.com';
  version = '1.0.2';
  imageRequestInit: Plugin.ImageRequestInit = {
    headers: {
      Referer: 'https://under-heaven.com/',
    },
  };

  async popularNovels(
    pageNo: number,
    {
      showLatestNovels,
      filters,
    }: Plugin.PopularNovelsOptions<typeof this.filters>,
  ): Promise<Plugin.NovelItem[]> {
    if (pageNo > 1) return [];

    const url = `${this.site}/library/`;
    const body = await fetchText(url);
    const $ = loadCheerio(body);

    const novels: Plugin.NovelItem[] = [];

    $('.uhd-card').each((i, el) => {
      const $el = $(el);
      const a = $el.find('.uhd-card-body h3 a, a[href*="/story/"]').first();
      const name = a.text().trim();
      const url = a.attr('href');
      const cover = $el.find('img.uhd-cover, img').attr('src') || defaultCover;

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

    novel.summary = $(
      '.story__summary, .story__synopsis, .fictioneer-content, .story-synopsis',
    )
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
      const genre = $(el).text().trim();
      if (genre && !genres.includes(genre)) {
        genres.push(genre);
      }
    });
    novel.genres = genres.join(', ');

    const chapters: Plugin.ChapterItem[] = [];

    $('.story__chapters')
      .find('.chapter-group__list-item-link, a[href*="/story/"]')
      .each((i, el) => {
        const url = $(el).attr('href');
        const name = $(el).text().trim();
        const dateStr = $(el).parent().find('time').attr('datetime');
        const releaseTime = dateStr
          ? isNaN(Number(dateStr))
            ? dateStr
            : dayjs.unix(Number(dateStr)).format('YYYY-MM-DD')
          : undefined;

        if (url && name && !url.includes('#') && !url.includes('?')) {
          chapters.push({
            name,
            path: url.replace(this.site, ''),
            releaseTime: releaseTime || null,
            chapterNumber: chapters.length + 1,
          });
        }
      });

    // Fallback if .story__chapters didn't match anything
    if (chapters.length === 0) {
      $(`a[href*="${novelPath}"]`).each((i, el) => {
        const url = $(el).attr('href');
        const name = $(el).text().trim();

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
    }

    // Deduplicate
    const uniqueChapters = new Map<string, Plugin.ChapterItem>();
    chapters.forEach(ch => uniqueChapters.set(ch.path, ch));
    novel.chapters = Array.from(uniqueChapters.values());

    return novel;
  }

  async parseChapter(chapterPath: string): Promise<string> {
    const body = await fetchText(this.site + chapterPath);
    const $ = loadCheerio(body);

    const content = $('.chapter__content, .fictioneer-content, .entry-content');

    // Normalize all chapter images for offline caching
    content.find('img').each((i, el) => {
      const $img = $(el);
      const dataSrc = $img.attr('data-src') || $img.attr('data-original');
      if (dataSrc) {
        $img.attr('src', dataSrc);
      }
      const src = $img.attr('src');
      if (src && src.startsWith('/')) {
        $img.attr('src', this.site + src);
      }
    });

    return content.html() || '';
  }

  async searchNovels(
    searchTerm: string,
    pageNo: number,
  ): Promise<Plugin.NovelItem[]> {
    try {
      const endpoint = `${this.site}/wp-admin/admin-ajax.php`;
      const formData = new URLSearchParams();
      formData.append('action', 'uhd_search');
      formData.append('s', searchTerm);
      formData.append('mode', 'novels');
      formData.append('page', pageNo.toString());

      const res = await fetchApi(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formData.toString(),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          success?: boolean;
          data?: {
            hits?: Array<{
              id: number;
              title: string;
              url: string;
              cover?: string;
            }>;
          };
        };

        if (data.success && Array.isArray(data.data?.hits)) {
          return data.data.hits.map(hit => ({
            name: hit.title,
            path: hit.url.replace(this.site, ''),
            cover: hit.cover || defaultCover,
          }));
        }
      }
    } catch {
      // Fallback to library search
    }

    const novels = await this.popularNovels(1, {} as any);
    const term = searchTerm.toLowerCase();
    return novels.filter(novel => novel.name.toLowerCase().includes(term));
  }

  resolveUrl = (path: string, isNovel?: boolean) => this.site + path;
}

export default new UnderHeaven();
