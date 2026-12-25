# Gamedev.js Weekly

Weekly newsletter about Web Game Development. Visit [gamedevjsweekly.com](https://gamedevjsweekly.com/) to subscribe.

## Build from the public archive

Use Node 24 and run `npm ci`, `npm test`, then `npm run build`. Local builds, branch previews and tests use the checked-in archive offline. Cloudflare production also checks the Mailchimp 01 folder before building. Run `npm run dev` for local development.

Each `archive/NNN.json` contains an issue number, UTC publication time, title, public HTML fragment and local sharing image path. The historical import comes from the published website through #676. Issues 1-25 use the site default, 26-499 share one banner, and 500 onward have individual artwork. Files under `public/issues/` include the inline sponsor artwork used in #675. Issue 404 lives at `/issue-404` because Cloudflare reserves `/404` for errors.

## Add a Friday issue

1. Finish the issue and its social artwork in Mailchimp 01. Use the usual subject (`Issue #N: headline`) and matching issue number in the email.
2. Move the next numbered draft into the Weekly folder **only when ready to publish**. Any production build, including one triggered by a push to main, can now publish it. Keep unfinished drafts outside this folder.
3. Before sending, retry the **latest production deployment on main** in Cloudflare Pages. Look for `Prepared pre-send issue #N for Cloudflare` in the build log. Open the numbered link from the email and check the title, content and artwork. If you edit the email, rebuild again.
4. Send the issue. GitHub backs up the final sent copy, artwork and send time automatically. A pre-send build uses its publication time until the sent copy replaces it.

The production-only `MAILCHIMP_AUTH` header is sent to the US3 API. The importer accepts sent campaigns and at most one matching next issue in draft, scheduled or sending status. Paused campaigns are ignored. Duplicate drafts for the next number stop the build. Only cleaned editorial content and checked images go into Cloudflare's temporary checkout. Cloudflare never writes to GitHub. If the folder is unavailable or authorization is missing, the public RSS fallback can recover sent issues only. Check the numbered page before sending even after a successful build.

The separate **Archive new issues** workflow saves a permanent copy from the public feed to main, including when Cloudflare has already published it. It also checks immediately when the importer changes on main. It checks Friday at 13:23, 16:23, 19:23 and 22:23 UTC and checks again during the week for late sends. You can also use Run workflow on main. The job needs permission to push the archive to main. It uses the repository token and the public newsletter RSS feed. GitHub does not need a Mailchimp secret.

To run it locally, use `npm run archive:sync` from a clean checkout. Inspect the changes under `archive/` and `public/issues/`, run tests and build, then commit those files together. The importer appends consecutive numbered issues, saves local PNGs and updates `archive/latest.txt`. Existing issues are never overwritten. For a corrected send, review and edit the existing public record.

The public feed contains only the ten most recent sends. If the feed is unavailable, the template changes, a number is skipped or artwork fails validation, existing builds still work. Check the Actions log. Recover missing issues in order from their public editions, follow the JSON format, add their local artwork and update the latest number. Test before committing. A build stops on gaps, invalid public data or missing image files.

## Public content only

Keep mailbox exports, email templates, recipient links, API keys, campaign identifiers and private backup ZIPs outside this repository. The public importer selects the editorial section, limits HTML and link parameters, excludes tracking pixels and removes PNG metadata. Review new template formats before enabling them. Raw sources and private recovery copies belong in separate storage.

## Sponsorship updates

Edit `src/data/sponsorship.js` for readership, pricing, copy limits and classifieds. When figures in the media kit change, print the updated production-origin `/media-kit` page to A4 with backgrounds enabled and browser headers and footers disabled. Replace `public/gamedevjs-weekly-media-kit.pdf` and check its links and single-page layout.

## Archive link checks

The [December 2026 audit](https://github.com/EnclaveGames/gamedevjsweekly.com/blob/audit/weekly-links-2026-12-20/audit/2026-12-20/README.md) found 367 distinct URLs that returned 404 or 410 twice. The separate `src/data/link-status.json` file uses the original URL as the key, including any query string or fragment. Keep timeouts, blocked requests, DNS failures and questionable redirects out of the missing list.

For each confirmed failure set `status` to `missing` and `checked` to the last check date in YYYY-MM-DD format. Remove the entry when the page recovers. To offer a checked replacement, add its HTTPS URL as `replacement`. For a verified Wayback copy, add a `snapshot` object with the replay URL in `url` and the capture day in `date` (YYYY-MM-DD). Prefer captures close to publication. Check the content against the issue before adding a copy. Without one, readers can search the capture history.

The issue renderer adds a badge and an unlisted, noindex page under `/unavailable/` for each missing issue link. The original issue files, search text and RSS content stay intact. The website build makes no requests to the Internet Archive.

When the same content is available at a verified new address, use `"status": "moved"` and map issue numbers to HTTPS destinations in `byIssue`. The issue page links directly to the new address without a warning. Only the listed issues change, so a competition homepage can point to the right edition in each newsletter. Keep existing snapshot details for reference.

## Archive discovery

The website uses three case-sensitive excerpts from three separate link labels in each of issues 1-240. Edit `src/data/issue-headlines.json` for editorial corrections. Leave the historical emails intact. Later subjects come from the original newsletter. Run `npm test` to check the excerpts and cross-links.

The rules and three reading suggestions for each topic live in `src/data/discovery.js`. New issues join matching topics automatically. Related issues share keywords or topics with the current email and exclude the adjacent issues already linked below it.

The sitemap and Article data use the same dates. The December 2026 archive update is a fixed baseline. New publication dates flow through to affected pages. Record a significant correction in `corrections` with its issue number and ISO date, and update the baseline only for a material archive-wide change. Omit unknown modification dates instead of using build timestamps.

## Reader tools and deployment checks

Use `/topics` for the topic directory and `/archive?category=games` for a category. Search within a category jumps to the matching section. Random issue uses the entire archive initially and respects explicit filters. Share links use the production canonical. In a publication confirmation, link to `/featured#issue=676` with the published number substituted. The fragment preselects the badge without creating a separate page to crawl for every issue. Bookmarks using `?issue=676` still work. The embed contains only a link and an SVG image.

### Social previews

The homepage and every section have their own 1200 by 630 PNG for Open Graph and X. `src/data/social-cards.js` maps routes to headlines, captions and illustrations. Add new sections there. Topic pages get a card automatically from their collection name. To customise a topic, add its caption and matching `src/assets/social/<slug>.webp`. The source illustrations are build inputs. Share the page URL, with no separate attachment.

The first 499 issues get individual 1200 by 630 PNG social cards at build time. Issue #500 onward keeps the original art. Display-only title corrections are in `specialTitles`. Neither the archive sources nor the RSS content are rewritten.

Every Astro production build checks the final HTML for broken internal pages and fragments, missing image files, duplicate or missing titles, incorrect canonicals, mismatched social tags or image dimensions, absent issue pages and invalid issue metadata. An error stops the build before deployment. External destinations still need a separate link audit.
