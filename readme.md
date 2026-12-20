# Gamedev.js Weekly

Weekly newsletter about Web Game Development - visit [gamedevjsweekly.com](https://gamedevjsweekly.com/) to subscribe.

## Archive builds

Cloudflare builds on `main` require `MAILCHIMP_AUTH`. A missing or incomplete campaign list stops the build. The minimum expected archive size in `src/data/campaigns.js` is based on the 676 issues already published. Increase it as the archive grows. Local builds without credentials use the sample issues. Run `node --test` for the campaign checks.

## Sponsorship updates

Edit `src/data/sponsorship.js` for readership, pricing, copy limits and classifieds. When figures in the media kit change, print the updated production-origin `/media-kit` page to A4 with backgrounds enabled and browser headers and footers disabled. Replace `public/gamedevjs-weekly-media-kit.pdf` and check its links and single-page layout.
