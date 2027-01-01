# Apps website

One page per app, with its privacy policy, support page and terms of use, and one page about the site itself. Plain files: no server code, no packages, no cookies, nothing loaded from elsewhere.

```bash
python3 build.py --serve
```

builds the site into `docs/` and shows it on http://localhost:8123. `docs/` is what goes online. Never edit it by hand: the next build replaces it.

## Where things are

| What | Where |
|---|---|
| Your name, the site's address, and the email address for pages that belong to no app | `site.json` |
| Each app's support address | `email` in `apps.json`. It needs a forwarding rule for the domain before it's published |
| The list of apps: name, colors, price, pictures, App Store link | `apps.json` |
| Which devices an app is out for, while one is still with Apple | `download` in `apps.json`, the line under the App Store button. Once the last one is out, delete it and add that device to `Works on` |
| An app's features, privacy policy, support text and terms | `apps/<slug>/details.md`, `privacy.md`, `support.md`, `terms.md` |
| The page about the site: cookies, accessibility, who makes it | `website.md` |
| Its icon and pictures | `apps/<slug>/icon.png` (512), `icon-180.png`, `screens/`, `screenshots/<iphone, ipad, mac or watch>/1.jpg` … |
| Its videos | `apps/<slug>/films/1.mp4` and `2.mp4`, each with its first picture `1.jpg`, and their names in `films` in `apps.json`. They load only when someone presses play. The apps make them: `AppStore/Film/README.md` in their folders |
| Optional: a drawing for its panel | `apps/<slug>/art.html` and `style.css` |
| Look and motion for all apps | `assets/site.css`, `assets/site.js` |
| The picture shown when someone shares the home page | `assets/preview.png`, made by `swift tools/preview.swift` from the icons and names. Run it again after an icon changed or an app was added |
| The icon in browser tabs and on a Home Screen | `assets/icon.svg`, `favicon.ico` and `touch-icon.png` |

`[YOUR NAME]` and `[SUPPORT EMAIL]` in the texts are filled in from `site.json` and, on an app's pages, the app's `email`. While one is missing, the pages show it in yellow and `python3 build.py --release` fails.

## How pages change

`assets/site.js` fetches the other pages ahead and swaps only `.page`, so the bar stays where it is and nothing waits for the network. Addresses, the back button and plain links work as usual. What a page needs from JavaScript goes in `setUp(page)`, which runs again for every page. A new build is noticed by the `?v=` of the stylesheet, and then the page loads normally.

## Small pictures

The JPEGs and PNGs in `apps/` stay as they are. `build.py` makes an AVIF copy of each with `sips`, about a fifth of its size, and the pages use that one; a browser that doesn't know AVIF gets the original. A copy has its picture's fingerprint in its name, so a changed picture gets a new copy by itself, and the others are kept from the last build. After a merge, run `python3 build.py` again instead of sorting out `docs/` by hand.

The first app's pictures load right away, and `setUp()` fetches those of the other apps once the page stands.

## The home page's stage

`showcase()` in `build.py` makes it: a row of cards that scrolls sideways and stops at every app, and a glass bar of icons that links to them (`/#<slug>` opens the page at that app). That much works without JavaScript. `stage()` in `assets/site.js` keeps the bar in step and goes on to the next app every seven seconds (`runs` in `assets/site.css`), until someone swipes, clicks or presses the pause button. With Reduce Motion it never moves by itself.

Whatever moves by itself has to cost nothing: animate only `transform`, `translate`, `scale` or `opacity`, give endless animations `will-change: transform`, and put an entrance on another element than the endless movement. Then the graphics chip does it alone. A drawing's `animation-play-state: var(--play, running)` lets it rest on the help cards that aren't showing. While a page or its look changes, the browser shows pictures that swallow a press; `pressThrough()` in `assets/theme.js` ends the change and passes the press on, so call it with every `startViewTransition()`.

A drawing in `art.html` also stands behind the titles of the privacy, support and terms pages (`.head`), on the cards under *Help, privacy and terms* (`.sheet`) and on the Mac's desktop (`.wall`). On the stage's wide cards (`.tile`) it stays below 150 px, clear of the words.

## Add an app

1. Copy the entry in `apps.json` and change it. `slug` becomes the address: `/<slug>/`, `/<slug>/privacy/`, `/<slug>/support/` and `/<slug>/terms/`.
2. Make `apps/<slug>/` with the files from the table. Pictures are JPEG: iPhone 880 × 1912, iPad 1120 × 1493, Mac 1800 × 1125, Watch 832 × 992 (made by `AppStore/watch-frames.swift` in each app's repository). `heroScreens` and `{screen: …}` use pictures of the screen alone, 972 × 2116, in `screens/`. `short` is the line on the home page's card, and `macScreen` the window on the home page's Mac desktop: 1600 × 1126, also in `screens/`. Every app gets a card on the stage, an icon in the bar below it, one in the Mac's Dock and a row under *Help, privacy and terms*, all in the order of `apps.json`. The home page stays as long as it is, tried with ten apps.
3. In `details.md`, `## Title {screen: name}` makes a large section with a picture, `## Title {compare: price}` the table of what's free and what Pro adds (`- What | free | Pro`, each a few words, `yes` or nothing), `## Title {plan: price}` a price card, and a plain `## Title` a small card. What the app isn't, such as "A logbook, not a vet", is a small card with a sentence instead of a list, next to the features it's about.
4. `python3 build.py`. It stops when a link leads nowhere, a page loads something from another server, a picture has no alt text, a link or button has no words, or an app's colors are hard to read.

An app that isn't released yet keeps these files in its own private repository, in `website/`, with its entry for `apps.json` as `app.json`. This repository is public, so they move here only when the app may be seen. To look at them before that:

```bash
python3 build.py --draft ~/Developer/NewApp/website --serve
```

That builds into `preview/`, which git ignores. `docs/` stays as it is.

## Keep it legal

- `website.md` promises: no cookies, analytics, ads, forms or embeds, and no reviews or ratings. Before adding any of those, change that page and every privacy policy, and ask for consent where it's needed.
- Claim only what the released app does. Prices, "free" and numbers ("more than 150 fish") have to be true on the day.
- Only pictures made for these apps. No stock photos, other people's logos or badges without their license.
- A change to a policy or to terms gets a new date at the top.
- `YEAR` in `build.py` is the year of the copyright line.

Never change the `slug` of a released app: the app and App Store Connect link to it.

## Halfmoon, Sandstep and Lilac

Their privacy, support and terms texts come from `website/` in their own repositories: copy them after a change there. `details.md` and the entries in `apps.json` are kept here. Their pictures are made from copies of the apps with sample data: nothing in them is a real person's.

## Waterline

Its texts and pictures come from the Waterline repository. After a change there, run `tools/import-waterline.sh`, then `python3 build.py`. `details.md` is written here, from the App Store description.

## The App Store button

An app gets its button from `appStore` in `apps.json`. Waterline, Cozy Meadow Farms, Tallybird and Big Night In have their addresses there. The other three are empty, so their pages show no button and say nothing about it: put the address in when an app is in the App Store.
