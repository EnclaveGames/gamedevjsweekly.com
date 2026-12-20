# Gamedev.js Weekly

Weekly newsletter about Web Game Development. Visit [gamedevjsweekly.com](https://gamedevjsweekly.com/) to subscribe.

## Build from the public archive

Use Node 24 and run `npm ci`, `npm test`, then `npm run build`. After dependencies are installed, builds work offline with no Mailchimp account or environment variables. Both preview and production use the same local files. Run `npm run dev` for local development.

Each `archive/NNN.json` contains an issue number, UTC publication time, title, public HTML fragment and local sharing image path. The historical import comes from the published website through #676. Issues 1-25 use the site default, 26-499 share one banner, and 500 onward have individual artwork. Files under `public/issues/` include the inline sponsor artwork used in #675. Issue 404 lives at `/issue-404` because Cloudflare reserves `/404` for errors.

## Add a Friday issue

The Archive new issues workflow runs on main after merge. It checks Friday at 13:23, 16:23, 19:23 and 22:23 UTC and checks again during the week for late sends. You can also use Run workflow on main. The job needs permission to push the archive to main. It uses the repository token and the public newsletter RSS feed. No Mailchimp secret is required.

To run it locally, use `npm run archive:sync` from a clean checkout. Inspect the changes under `archive/` and `public/issues/`, run tests and build, then commit those files together. The importer appends consecutive numbered issues, saves local PNGs and updates `archive/latest.txt`. Existing issues are never overwritten. For a corrected send, review and edit the existing public record.

The public feed contains only the ten most recent sends. If the feed is unavailable, the template changes, a number is skipped or artwork fails validation, existing builds still work. Check the Actions log. Recover missing issues in order from their public editions, follow the JSON format, add their local artwork and update the latest number. Test before committing. A build stops on gaps, invalid public data or missing image files.

## Public content only

Keep mailbox exports, email templates, recipient links, API keys, campaign identifiers and private backup ZIPs outside this repository. The public importer selects the editorial section, limits HTML and link parameters, excludes tracking pixels and removes PNG metadata. Review new template formats before enabling them. Raw sources and private recovery copies belong in separate storage.

## Sponsorship updates

Edit `src/data/sponsorship.js` for readership, pricing, copy limits and classifieds. When figures in the media kit change, print the updated production-origin `/media-kit` page to A4 with backgrounds enabled and browser headers and footers disabled. Replace `public/gamedevjs-weekly-media-kit.pdf` and check its links and single-page layout.
