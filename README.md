# Live & Work Toyama

Jobs and daily life in Toyama — https://liveworktoyama.com (by Oiyo)

Static site in 5 languages: English `/en/`, やさしいにほんご `/easy/`, 日本語 `/ja/`, Tiếng Việt `/vi/`, Bahasa Indonesia `/id/`.
Japanese-only pages: `/business/`, `/partners/`, `/about/`.

## Build

```bash
python3 build.py          # writes everything to _site/ (no packages needed)
cd _site && python3 -m http.server 8000   # preview at http://localhost:8000
```

Pushing to `main` builds and publishes to GitHub Pages (`.github/workflows/pages.yml`).

## Where things are

| What | File |
|---|---|
| Domain, GA4 ID, Search Console token, featured guides | `content/site.json` |
| Menu and page text for each language | `content/ui.json` |
| News article | `content/news/<date>-<slug>/meta.json` + `en.md` `easy.md` `ja.md` `vi.md` `id.md` |
| Life guide | `content/guides/<slug>/meta.json` + one `.md` per language |
| Business / partners / about (Japanese) | `content/pages-ja/*.html` |
| Ads (sponsor slot under guides and news) and partner perks (`/<lang>/perks/`) | `content/sponsors.json` |
| Design (CSS, JS, icons, images) | `static/` |
| Template images (news, OGP, logo) | `node tools/make-images.mjs` |

### Adding a news article

1. Copy a folder in `content/news/` and rename it `YYYY-MM-DD-short-slug`.
2. Edit `meta.json`: `date`, `category` (rules / news / life / work / outings), `region` (japan / toyama / uozu — add new ones to `ui.json` as `region_<name>`), `sources`, `related` guides, `easy_summary`, `scene`, `og_title`, `og_sub`.
3. Write each language file: front matter (`title`, `description`, `image_alt`), then `+++ short` (3 lines), `+++ body`, `+++ meaning`.
4. Run `node tools/make-images.mjs` to make the image, then `python3 build.py && python3 tools/check.py`.

### Optional metadata for an outings article

1. Add `at_a_glance` to `meta.json` to show a summary card near the top of the article. Supported fields are `cost`, `period`, `hours`, `closed`, `access`, `fare`, `food`, `winter` and `contact`. Use a map with `en`, `easy`, `ja`, `vi` and `id` for translated text. Use a shared plain string for values such as a phone number. Omit unknown fields. The card requires at least one field for the current language.
2. Add `tourist_attraction` for a specific place covered by the article. Provide its verified `name` and, where known, `address`, `isAccessibleForFree` (a JSON boolean) and `openingHours` (a schema.org string such as `"Mo-Fr 09:00-17:00"` or an array of such strings). Names and addresses can be either shared strings or translated maps. The build emits `TouristAttraction` only for outings with a name in the current language. Use `at_a_glance` for exceptions or irregular hours that cannot be expressed in the structured data.
3. Both objects are optional. When adding a summary card to an existing article, check the Markdown for a duplicate summary.

Markdown supported: `## heading`, `1.` lists, `-` lists, paragraphs, `**bold**`, `[text](url)`.
Guide headings should be questions (they become FAQ structured data).

Generated automatically: title/description, canonical, hreflang, OGP, JSON-LD (NewsArticle, Article, FAQPage, Organization, WebSite, BreadcrumbList), `sitemap.xml`, `robots.txt`, `llms.txt`, `CNAME`, `404.html`.

## Home hero photo, share images and contact cards (2026-12-18)

1. Hero photo slot: put a 1080×500 photo at `static/img/hero/home.jpg` (and `home.webp`). Without it the home page uses the owner's photo `home-hero-uchikawa`.
2. Share images with titles: `node tools/make_og.mjs` (only missing ones; `--force` after a title changes) → `static/img/og/<lang>/`.
3. Contact cards: `pip install segno && python3 tools/make_cards.py` → `static/cards/*.pdf`.
4. Help pages: `content/help/topics.json` (7 topics × 5 languages) and `content/help/phones.json` (numbers).
