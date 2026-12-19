# Apps website

One page per app, with its privacy policy and support page. Plain files: no server code, no packages, no cookies, nothing loaded from elsewhere.

```bash
python3 build.py --serve
```

builds the site into `docs/` and shows it on http://localhost:8123. `docs/` is what goes online. Never edit it by hand: the next build replaces it.

## Where things are

| What | Where |
|---|---|
| Your name, support email, the site's address | `site.json`, the only place |
| The list of apps: name, colors, price, pictures, App Store link | `apps.json` |
| An app's features, privacy policy and support text | `apps/<slug>/details.md`, `privacy.md`, `support.md` |
| Its icon and pictures | `apps/<slug>/icon.png` (512), `icon-180.png`, `screens/`, `screenshots/<iphone, ipad, mac or watch>/1.jpg` … |
| Optional: a drawing for its panel | `apps/<slug>/art.html` and `style.css` |
| Look and motion for all apps | `assets/site.css`, `assets/site.js` |

`[YOUR NAME]` and `[SUPPORT EMAIL]` in the texts are filled in from `site.json`. While one is missing, the pages show it in yellow and `python3 build.py --release` fails.

## How pages change

`assets/site.js` fetches the other pages ahead and swaps only `.page`, so the bar stays where it is and nothing waits for the network. Addresses, the back button and plain links work as usual. What a page needs from JavaScript goes in `setUp(page)`, which runs again for every page. A new build is noticed by the `?v=` of the stylesheet, and then the page loads normally.

## Add an app

1. Copy the entry in `apps.json` and change it. `slug` becomes the address: `/<slug>/`, `/<slug>/privacy/` and `/<slug>/support/`.
2. Make `apps/<slug>/` with the files from the table. Pictures are JPEG: iPhone 880 × 1912, iPad 1120 × 1493, Mac 1800 × 1125, Watch 416 × 496. `heroScreens` and `{screen: …}` use pictures of the screen alone, 972 × 2116, in `screens/`.
3. In `details.md`, `## Title {screen: name}` makes a large section with a picture, `## Title {plan: price}` a price card, and a plain `## Title` a small card.
4. `python3 build.py`. It stops when a link leads nowhere or a page loads something from another server.

Never change the `slug` of a released app: the app and App Store Connect link to it.

## Waterline

Its texts and pictures come from the Waterline repository. After a change there, run `tools/import-waterline.sh`, then `python3 build.py`. `details.md` is written here, from the App Store description.

When it's in the App Store, put the address in `appStore` in `apps.json`. Until then the page shows no button.
