#!/usr/bin/env python3
"""Makes the website in docs/ from site.json, apps.json and the texts in apps/<slug>/.

    python3 build.py            build
    python3 build.py --serve    build, then show it on http://localhost:8123
    python3 build.py --release  build, and fail while a [PLACEHOLDER] is left
    python3 build.py --draft ~/Developer/NewApp/website [--serve]
                                adds apps that aren't released yet, into preview/, which never goes online

It needs nothing but the Python that comes with Xcode. README.md says how to add an app.
"""
import functools
import hashlib
import html
import http.server
import json
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
DRAFTS = [Path(folder).expanduser().resolve() for flag, folder in zip(sys.argv, sys.argv[1:]) if flag == "--draft"]
OUT = ROOT / ("preview" if DRAFTS else "docs")
DEVICES = {"iphone": ("iPhone", 880, 1912), "ipad": ("iPad", 1120, 1493), "mac": ("Mac", 1800, 1125), "watch": ("Watch", 832, 992)}
SCREEN = (972, 2116)
WINDOW = (1600, 1126)  # of a Mac window without its desktop
YEAR = 2026  # of the copyright line
PLACEHOLDER = re.compile(r"\[[A-Z][A-Z ]+\]")

site = json.loads((ROOT / "site.json").read_text("utf-8"))
apps = json.loads((ROOT / "apps.json").read_text("utf-8"))
folders = {app["slug"]: ROOT / "apps" / app["slug"] for app in apps}
for folder in DRAFTS:  # A draft's folder has everything: app.json (its entry for apps.json), its texts and its icons.
    apps.append(json.loads((folder / "app.json").read_text("utf-8")))
    folders[apps[-1]["slug"]] = folder
esc = html.escape

ICONS = {  # drawn for this site, 24 × 24
    "back": '<path d="M15 4.5 7.5 12l7.5 7.5"/>',
    "next": '<path d="M9 4.5l7.5 7.5L9 19.5"/>',
    "close": '<path d="M6 6l12 12M18 6 6 18"/>',
    "overview": '<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M8 9.5h8M8 14h5"/>',
    "support": '<path d="M12 4c4.7 0 8.5 3.2 8.5 7.2s-3.8 7.2-8.5 7.2c-.9 0-1.800-.1-2.600-.3L5 20.200l.8-3.700c-1.500-1.300-2.300-3.200-2.300-5.300C3.500 7.200 7.300 4 12 4Z"/>',
    "privacy": '<rect x="5" y="10.500" width="14" height="9.500" rx="3"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
    "terms": '<path d="M7 3.500h6.500L18 8v12.500H7Z"/><path d="M13.500 3.500V8H18M10 12.500h5M10 16.500h5"/>',
    "once": '<circle cx="12" cy="12" r="8.500"/><path d="M14.600 9.300c-.5-.9-1.500-1.400-2.600-1.400-1.500 0-2.700.8-2.700 2s1.100 1.700 2.700 2.100 2.700.9 2.700 2.100-1.200 2-2.700 2c-1.200 0-2.200-.5-2.700-1.500M12 6.400v11.200"/>',
    "devices": '<rect x="3" y="5" width="13" height="9.500" rx="2"/><path d="M6.500 18h6"/><rect x="15.500" y="9.500" width="5.500" height="10" rx="1.800" fill="var(--card)"/>',
    "auto": '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor"/>',
    "light": '<circle cx="12" cy="12" r="4"/><path d="M12 2.800v2M12 19.200v2M2.800 12h2M19.200 12h2M5.500 5.500l1.400 1.400M17.100 17.100l1.400 1.400M18.500 5.500l-1.400 1.400M6.900 17.100l-1.400 1.400"/>',
    "yes": '<path d="M5.500 12.500l4.300 4.300L18.500 8"/>',
    "dark": '<path d="M19.500 14.200A8 8 0 0 1 9.800 4.500a8 8 0 1 0 9.700 9.700Z"/>',
}


def icon(name):
    return f'<svg class="i" viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg>'


# ---- Texts ----------------------------------------------------------------------------------------

def personal(text):
    """Fills in the name and the email address. What's still missing is marked so nobody overlooks it."""
    name, email = esc(site["name"]), esc(site["email"])
    text = text.replace("[YOUR NAME]", name)
    if not PLACEHOLDER.fullmatch(site["email"]):
        text = text.replace("[SUPPORT EMAIL]", f'<a href="mailto:{email}">{email}</a>')
    return PLACEHOLDER.sub(lambda m: f"<mark>{m[0]}</mark>", text)


def inline(text):
    """**bold**, _italic_ and [links](…). Links between the texts point to the pages made from them."""
    pages = {"privacy-policy.md": "../privacy/", "support.md": "../support/", "terms.md": "../terms/", "website.md": "../../website/"}
    text = esc(text, quote=False)
    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", lambda m: f'<a href="{pages.get(m[2], m[2])}">{m[1]}</a>', text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<!\w)_(.+?)_(?!\w)", r"<em>\1</em>", text)
    return personal(text)


def blocks(path):
    """The small part of Markdown that the texts use, as (kind, text) pairs."""
    text = re.sub(r"\A---\n.*?\n---\n", "", path.read_text("utf-8"), flags=re.S)
    for part in re.split(r"\n\s*\n", text.strip()):
        lines = part.strip().split("\n")
        if heading := re.match(r"(#{1,2}) (.+)", lines[0]):
            yield "h" + str(len(heading[1])), heading[2]
            lines = lines[1:]
        elif question := re.fullmatch(r"\*\*([^*]+)\*\*", lines[0]):
            yield "h3", question[1]
            lines = lines[1:]
        if lines and lines[0].startswith("- "):
            yield "ul", [line[2:] for line in lines]
        elif lines:
            yield "p", " ".join(lines)


def article(path, folded=False):
    """A privacy or support text. Questions with their answers become the rows of a list, which open with a tap if folded."""
    out, in_list, in_row = [], False, False

    def close(whole_list):
        nonlocal in_list, in_row
        if in_row:
            out.append("</details>" if folded else "</div>")
            in_row = False
        if in_list and whole_list:
            out.append("</div>")
            in_list = False

    for kind, text in blocks(path):
        if kind in ("h1", "h2"):
            close(True)
        if kind == "h3":
            close(False)
            if not in_list:
                out.append('<div class="list">')
                in_list = True
            in_row = True
            if folded:
                out.append(f'<details class="row"><summary><h3>{inline(text)}</h3>{icon("next")}</summary>')
                continue
            out.append('<div class="row">')
        if kind == "ul":
            out.append("<ul>" + "".join(f"<li>{inline(item)}</li>" for item in text) + "</ul>")
        else:
            out.append(f"<{kind}>{inline(text)}</{kind}>")
    close(True)
    return "\n".join(out)


def sections(path):
    """details.md as a list of sections. {screen: …}, {plan: …} or {compare: …} after a heading chooses the layout."""
    result = []
    for kind, text in blocks(path):
        if kind == "h2":
            found = re.fullmatch(r"(.+?)(?: \{(\w+): (.+)\})?", text)
            result.append({"title": found[1], "kind": found[2], "value": found[3], "items": [], "text": ""})
        elif kind == "ul":
            result[-1]["items"] += text
        else:
            result[-1]["text"] += text
    return result


# ---- Parts of a page ------------------------------------------------------------------------------

def segmented(name, label, options, checked, icons=False):
    items = "".join(
        f'<label{f" title={chr(34)}{text}{chr(34)}" if icons else ""}>'
        f'<input type="radio" name="{name}" value="{value}" autocomplete="off"{" checked" if value == checked else ""}>'
        + (f'{icon(value)}<span class="hidden">{text}</span>' if icons else f"<span>{text}</span>") + "</label>"
        for value, text in options)
    return f'<fieldset class="segmented n{len(options)}"><legend class="hidden">{label}</legend>{items}</fieldset>'


def describe(app, screen):
    """What a picture of a screen shows, for people who can't see it: the words of the same picture in the gallery."""
    device, number = screen.split("-")
    return dict(app.get("heroScreens", [])).get(screen) or app["screenshots"][device][int(number) - 1]


SRGB = "/System/Library/ColorSync/Profiles/sRGB Profile.icc"
small = {}  # The small copy of every picture that's on a page: its place in docs/, and the picture it's made from.


def picture(app, root, file, alt, width, height, rest=""):
    """A picture of an app, as a small AVIF copy, and as the original for a browser that doesn't know AVIF. The copy's name
    has the picture's fingerprint in it, so a new picture gets a new copy. smaller() makes the copies."""
    source = folders[app["slug"]] / file
    copy = f'{app["slug"]}/{file.rsplit(".", 1)[0]}.{hashlib.sha256(source.read_bytes()).hexdigest()[:8]}.avif'
    small[copy] = source
    return (f'<picture><source srcset="{root}{copy}" type="image/avif">'
            f'<img src="{root}{app["slug"]}/{file}" alt="{esc(alt)}" width="{width}" height="{height}"{rest}></picture>')


def app_icon(app, root):
    return picture(app, root, "icon-180.png", "", 180, 180)


def smaller(before):
    """Makes the small copies with sips, which every Mac has, and keeps the ones from the last build that still fit."""
    def sips(*words):
        subprocess.run(["sips", *map(str, words)], check=True, stdout=subprocess.DEVNULL)

    def make(copy):
        target = OUT / copy
        if copy in before:
            return target.write_bytes(before[copy])
        source = small[copy]
        sizes = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(source)], check=True, capture_output=True, text=True).stdout
        width, height = (int(n) for n in re.findall(r"pixel\w+: (\d+)", sizes))
        with tempfile.TemporaryDirectory() as folder:
            if source.suffix == ".png":  # sips makes a blank copy of 16-bit colors with clear corners, so they become 8-bit first.
                sips("-m", SRGB, source, "--out", source := Path(folder) / "plain.png")
            # Chrome shows nothing for a copy with an odd width or height, so it loses that one row.
            even = ["-c", height // 2 * 2, width // 2 * 2, "--cropOffset", 0, 0] if width % 2 or height % 2 else []
            sips(*even, "-s", "format", "avif", "-s", "formatOptions", 60, source, "--out", target)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(make, small))


def phone(app, root, screen, alt, lazy=True):
    return f'<div class="phone">{picture(app, root, f"screens/{screen}.jpg", alt, *SCREEN, " loading=lazy" if lazy else " fetchpriority=high")}</div>'


def art(app):
    file = folders[app["slug"]] / "art.html"
    return f'<div class="art" aria-hidden="true">{file.read_text("utf-8") if file.exists() else ""}</div>'


def panel(app, root, home):
    """The large panel of an app: a card on the home page that grows into the top of the app's page. Every app's has the
    same size and the same parts."""
    # The first app's pictures load right away. site.js fetches those of the others as soon as the page stands.
    phones = "".join(phone(app, root, screen, "" if home else alt, lazy=home and app is not apps[0]) for screen, alt in app.get("heroScreens", []))
    title = "h2" if home else "h1"
    if home:
        action = f'<span class="button">See {esc(app["name"])}</span>'
    elif app.get("appStore"):
        action = f'<a class="button" href="{esc(app["appStore"])}">View on the App Store</a>'
        if app.get("download"):  # Which devices it's out for, while one of them is still waiting for Apple.
            action += '<p class="download">' + " ".join(f"<span>{esc(line)}</span>" for line in app["download"]) + "</p>"
    else:
        action = ""
    if phones:
        phones = f'<div class="phones">{phones}</div>'
    inner = f"""{art(app)}
<div class="words">
{picture(app, root, "icon.png", "", 512, 512, ' class="app-icon"')}
<{title} class="app-name{" long" if len(app["name"]) > 12 else ""}">{esc(app['name'])}</{title}>
<p class="tagline">{esc(app['tagline'])}</p>
<p class="summary">{esc(app['short'] if home and app.get('short') else app['summary'])}</p>
{action}
</div>
{phones}"""
    if home:
        return f'<li class="holder" id="{app["slug"]}"><a class="panel tile app-{app["slug"]}" href="{app["slug"]}/">{inner}</a></li>'
    return f'<div class="holder"><div class="panel app-{app["slug"]}">{inner}</div></div>'


def films(app):
    """The App Store previews, on the app's page. Nothing of a film loads before someone presses play, only its first picture."""
    if not app.get("films") or not (folders[app["slug"]] / "films").exists():
        return ""
    items = "".join(
        f'<li><video controls playsinline preload="none" width="886" height="1920" poster="films/{n}.jpg" aria-label="{esc(title)}"><source src="films/{n}.mp4" type="video/mp4"></video></li>'
        for n, title in enumerate(app["films"], 1))
    return f'''<section class="films" aria-labelledby="films"><div class="section-head"><h2 id="films">Videos</h2></div><ul>{items}</ul></section>'''


def gallery(app):
    shots = app.get("screenshots", {})
    if not shots:
        return ""
    first = next(iter(shots))
    rows = []
    for device, captions in shots.items():
        _, width, height = DEVICES[device]
        items = "".join(
            f'<li><a href="screenshots/{device}/{n}.jpg">{picture(app, "../", f"screenshots/{device}/{n}.jpg", text, width, height, " loading=lazy")}</a></li>'
            for n, text in enumerate(captions, 1))
        rows.append(f'<ul class="shots" data-device="{device}" tabindex="0" aria-label="{DEVICES[device][0]} screenshots">{items}</ul>')
    picker = segmented("device", "Device", [(d, DEVICES[d][0]) for d in shots], first) if len(shots) > 1 else ""
    return f"""<section class="gallery" aria-labelledby="screenshots">
<div class="section-head"><h2 id="screenshots">Screenshots</h2>{picker}</div>
{"".join(rows)}
</section>"""


def compare(app, part):
    """What's free and what Pro adds, side by side. Each line of the text is "what | free | Pro": words, yes, or nothing."""
    def cell(value):
        if value == "yes":
            return f'<td>{icon("yes")}<span class="hidden">Included</span></td>'
        return f"<td>{inline(value)}</td>" if value else '<td><span aria-hidden="true">–</span><span class="hidden">Not included</span></td>'

    rows = []
    for line in part["items"]:
        what, free, pro = (text.strip() for text in line.split("|"))
        rows.append(f'<tr><th scope="row">{inline(what)}</th>{cell(free)}{cell(pro)}</tr>')
    return (f'<section class="card compare"><h2>{inline(part["title"])}</h2><p class="price">Pro is {esc(part["value"])}</p><table><thead><tr><td></td><th scope="col">Free</th>'
            f'<th scope="col">Pro</th></tr></thead><tbody>{"".join(rows)}</tbody></table>'
            f'<p>{inline(part["text"])}</p></section>')


def details(app):
    spotlights, cards, plans, tables = [], [], [], []
    for part in sections(folders[app["slug"]] / "details.md"):
        items = "<ul>" + "".join(f"<li>{inline(item)}</li>" for item in part["items"]) + "</ul>"
        heading = inline(part["title"])
        if part["kind"] == "screen":
            spotlights.append(f'<section class="spotlight"><div class="stage">{phone(app, "../", part["value"], describe(app, part["value"]))}</div><div class="words"><h2>{heading}</h2>{items}</div></section>')
        elif part["kind"] == "plan":
            plans.append(f'<section class="card plan"><h2>{heading}</h2><p class="price">{esc(part["value"])}</p>{items}</section>')
        elif part["kind"] == "compare":
            tables.append(compare(app, part))
        else:
            text = items if part["items"] else f'<p>{inline(part["text"])}</p>'
            cards.append(f'<section class="card"><h2>{heading}</h2>{text}</section>')
    both = f'<div class="plans">{"".join(plans)}</div>' if plans else ""
    return f'<div class="spotlights">{"".join(spotlights)}</div><div class="cards">{"".join(cards)}</div>{both}{"".join(tables)}'


def facts(app):
    return '<dl class="facts">' + "".join(f"<div><dt>{esc(k)}</dt><dd>{esc(v)}</dd></div>" for k, v in app.get("facts", [])) + "</dl>"


def showcase():
    """All apps on one stage, one at a time. It's a row that scrolls sideways, so a finger, a trackpad and the links in the
    glass bar all move it, also without JavaScript. site.js adds the rest: it plays by itself until someone takes over."""
    picks = "".join(f'<a class="pick app-{a["slug"]}" href="#{a["slug"]}" data-name="{esc(a["name"])}" aria-label="{esc(a["name"])}"><i class="run"></i>{app_icon(a, "")}'
                    f'<span><b>{esc(a["name"])}</b></span></a>' for a in apps)
    return f"""<section class="show" aria-label="The apps">
<ul class="apps">{"".join(panel(a, "", True) for a in apps)}</ul>
<nav class="picks glass" aria-label="Choose an app"><div class="strip">{picks}</div></nav>
</section>"""


PAPERS = [  # The pages every app has besides its own: folder, name, and what's in it.
    ("support", "Support", "Answers, and my email address"),
    ("privacy", "Privacy Policy", "What’s stored, and where"),
    ("terms", "Terms of Use", "The rules, in plain English"),
]


def directory():
    """Help, privacy and terms, like Settings on a Mac: the apps on the side, and the pages of the chosen one next to them.
    Radio buttons again, so it needs no JavaScript."""
    side = "".join(
        f'<label><input type="radio" name="help" value="{a["slug"]}" autocomplete="off"{"" if n else " checked"}>'
        f'{app_icon(a, "")}<span>{esc(a["name"])}</span></label>' for n, a in enumerate(apps))
    sheets = "".join(
        f'<div class="sheet app-{a["slug"]}">{art(a)}<h3>{esc(a["name"])}</h3><ul>'
        + "".join(f'<li><a href="{a["slug"]}/{folder}/">{icon(folder)}<span><b>{name}</b> <small>{about}</small></span>{icon("next")}</a></li>' for folder, name, about in PAPERS)
        + "</ul></div>" for a in apps)
    return f"""<section class="help" aria-labelledby="help"><div class="lead"><h2 id="help">Help, privacy and terms</h2></div>
<div class="split"><fieldset class="side"><legend class="hidden">App</legend><div class="strip">{side}</div></fieldset><div class="sheets">{sheets}</div></div></section>"""


def others(app, tab=""):
    """The way to the same page of the other apps, at the end of every page of an app."""
    title = {"": "More apps", "support": "Support for the other apps", "privacy": "Privacy in the other apps", "terms": "Terms of the other apps"}[tab]
    up, folder = ("../../", f"{tab}/") if tab else ("../", "")
    links = "".join(f'<a href="{up}{a["slug"]}/{folder}">{app_icon(a, up)}<span>{esc(a["name"])}</span></a>' for a in apps if a is not app)
    return f'<nav class="others" aria-label="{title}"><h2>{title}</h2><div class="strip">{links}</div></nav>'


# ---- Pages ----------------------------------------------------------------------------------------

def site_icons(root):
    return (f'<link rel="icon" href="{root}favicon.ico?v={versions["favicon.ico"]}" sizes="32x32"><link rel="icon" href="{root}assets/icon.svg?v={versions["icon.svg"]}" type="image/svg+xml">'
            f'<link rel="apple-touch-icon" href="{root}assets/touch-icon.png?v={versions["touch-icon.png"]}">')


def page(path, title, description, body, app=None, tab=None, bar_title=""):
    """Writes docs/<path>/index.html. An app's pages show the app's own email address. All links are relative, so the site also works in a folder of a domain."""
    root = "../" * len(Path(path).parts)
    left = f'<a class="back glass" href="{root}" aria-label="{esc(site["title"])}">{icon("back")}<span>{esc(site["title"])}</span></a>' if path else ""
    address = f'{site["address"].rstrip("/")}/{path + "/" if path else ""}'
    look = f"app-{app['slug']}" if app else "home" if not path else "plain"
    if app:
        here = "../" * (len(Path(path).parts) - 1)
        tabs = "".join(
            f'<a href="{here + target or "./"}"{" aria-current=page" if key == tab else ""}>{icon(key)}<span>{text}</span></a>'
            for key, text, target in (("overview", "Overview", ""), ("support", "Support", "support/"), ("privacy", "Privacy", "privacy/"), ("terms", "Terms", "terms/")))
        tab_bar = f'<nav class="tabs glass" aria-label="{esc(app["name"])}">{tabs}</nav>'
        icon_links = f'<link rel="icon" href="{root}{app["slug"]}/icon-180.png"><link rel="apple-touch-icon" href="{root}{app["slug"]}/icon-180.png">'
        image = f'<meta property="og:image" content="{site["address"].rstrip("/")}/{app["slug"]}/icon.png">'
    else:
        tab_bar = ""
        image = (f'<meta property="og:image" content="{site["address"].rstrip("/")}/assets/preview.png"><meta property="og:image:width" content="1200">'
                 f'<meta property="og:image:height" content="630"><meta property="og:image:alt" content="{esc(" and ".join([", ".join(a["name"] for a in apps[:-1]), apps[-1]["name"]]))}">'
                 f'<meta name="twitter:card" content="summary_large_image">')
        icon_links = site_icons(root)
    legal = [("About This Website", "website/")]
    if app:
        legal = [("Privacy Policy", f"{app['slug']}/privacy/"), ("Terms of Use", f"{app['slug']}/terms/")] + legal
    legal = "".join(f'<a href="{root}{target}"{" aria-current=page" if target == path + "/" else ""}>{text}</a>' for text, target in legal)
    theme = segmented("theme", "Appearance", [("auto", "Same as your device"), ("light", "Light"), ("dark", "Dark")], "auto", icons=True)
    text = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, viewport-fit=cover">
<meta name="referrer" content="same-origin">
<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#F3F4F6">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0B0C0E">
<link rel="canonical" href="{esc(address)}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{esc(address)}">
{image}{icon_links}
<link rel="stylesheet" href="{root}assets/site.css?v={versions['site.css']}">
<script src="{root}assets/theme.js?v={versions['theme.js']}"></script>
<script src="{root}assets/site.js?v={versions['site.js']}" defer></script>
</head>
<body class="{look}">
<a class="skip" href="#main">Skip to content</a>
<header class="bar">{left}<span class="bar-title" aria-hidden="true">{esc(bar_title or title)}</span>{tab_bar}<div class="theme glass">{theme}</div></header>
<div class="page">
<main id="main" tabindex="-1">
{body}
</main>
<footer><div class="line"><p>Copyright © {YEAR} {personal("[YOUR NAME]")}. All rights reserved.</p><nav aria-label="Legal">{legal}</nav><p class="mail">{personal("[SUPPORT EMAIL]")}</p></div></footer>
</div>
</body>
</html>
"""
    if app and app.get("email"):
        text = text.replace(esc(site["email"]), esc(app["email"]))
    target = OUT / path / "index.html"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text, "utf-8")


def desktop():
    """A Mac's desktop with the apps' windows. The Dock is made of radio buttons, so arrow keys work, and it needs no
    JavaScript. colors() writes the rules that show the window of the chosen app."""
    shown = [a for a in apps if a.get("macScreen")]
    if not shown:
        return ""
    walls = "".join(f'<div class="wall app-{a["slug"]}">{art(a)}</div>' for a in shown)
    names = "".join(f'<b class="app-{a["slug"]}">{esc(a["name"])}</b>' for a in shown)
    windows = "".join(picture(a, "", f'screens/{a["macScreen"][0]}.jpg', a["macScreen"][1], *WINDOW, f' class="window app-{a["slug"]}" loading="lazy"') for a in shown)
    dock = "".join(
        f'<label><input type="radio" name="dock" value="{a["slug"]}" autocomplete="off"{"" if n else " checked"}>'
        f'{app_icon(a, "")}<span class="tip">{esc(a["name"])}</span></label>' for n, a in enumerate(shown))
    menus = "".join(f"<span>{menu}</span>" for menu in ("File", "Edit", "View", "Window", "Help"))
    return f"""<section class="mac" aria-labelledby="mac">
<div class="lead"><h2 id="mac">At home on your Mac</h2><p>Real Mac apps, with menus and keyboard shortcuts. Cozy Meadow Farms is out, and the others shown here are coming soon.</p></div>
<div class="desktop">{walls}<div class="menus" aria-hidden="true"><span class="names">{names}</span>{menus}<span class="clock"><span class="date"></span> <span class="time">9:41</span></span></div>
<div class="windows">{windows}</div>
<fieldset class="dock glass{" many" if len(shown) > 6 else ""}"><legend class="hidden">The app on the desktop</legend>{dock}</fieldset></div>
</section>"""


PROMISES = [  # True for every app here. Check them when an app is added or changed.
    ("once", "Pay once, or not at all", "Every app is free to use. The upgrade is one payment and works with Family Sharing. No subscriptions."),
    ("privacy", "Yours alone", "No account, no ads and no tracking. I can’t see what’s in your apps."),
    ("devices", "On all your devices", "Every app is made for iPhone and iPad, and most for Mac and Apple Watch too. Buy the upgrade on one, and it’s unlocked on the rest."),
]


def home():
    promises = "".join(f'<li class="card">{icon(shape)}<h3>{title}</h3><p>{text}</p></li>' for shape, title, text in PROMISES)
    body = f"""<div class="large-title"><h1>{esc(site['title'])}</h1><p>{esc(site['intro'])}</p></div>
{showcase()}
{desktop()}
<section class="promises" aria-labelledby="promises"><h2 id="promises">The same in every app</h2><ul>{promises}</ul></section>
{directory()}"""
    page("", site["title"], site["intro"], body)


def app_pages(app):
    slug, name = app["slug"], app["name"]
    full = f"{name}: {app['tagline']}"
    page(slug, full, app["summary"], panel(app, "../", False) + facts(app) + films(app) + gallery(app) + details(app) + others(app), app, "overview", name)
    for tab, title in (("privacy", "Privacy Policy"), ("support", "Support"), ("terms", "Terms of Use")):
        text = article(folders[slug] / f"{tab}.md", folded=tab == "support")
        # The title and the date stand on the app's colors, like the top of its main page.
        found = re.match(r"<h1>(.*?)</h1>\n?(?:<p><em>(Last updated.*?)</em></p>\n?)?", text)
        date = f'<p class="when">{found[2]}</p>' if found[2] else ""
        large_icon = picture(app, "../../", "icon.png", "", 512, 512, ' class="app-icon"')
        top = (f'<div class="holder"><div class="panel head app-{slug}">{art(app)}<div class="words">{large_icon}'
               f'<div><h1>{found[1].replace(esc(name), f"<span>{esc(name)}</span>", 1)}</h1>{date}</div></div></div></div>')
        page(f"{slug}/{tab}", f"{name} {title}", f"{title} for {full}.", f'{top}<article class="text {tab}">{text[found.end():]}</article>{others(app, tab)}', app, tab, tab.capitalize())


def website():
    """The page about the site itself: who makes it, what it stores, and how to say that something doesn't work."""
    page("website", "About This Website", "Who makes this website, what it stores, and how to get help with it.",
         f'<article class="text website">{article(ROOT / "website.md")}</article>', bar_title="Website")


def colors():
    """Each app's colors and transition names, from apps.json."""
    css = []
    for app in apps:
        c, slug = app["colors"], app["slug"]
        css.append(f""".app-{slug} {{
  --accent: light-dark({c['accent']}, {c['accentDark']}); --fill: {c['accent']};
  --panel: light-dark({c['panel']}, {c['panelDark']}); --ink: light-dark({c['ink']}, {c['inkDark']});
}}
.panel.app-{slug} {{ view-transition-name: {slug}-panel; }}
.app-{slug} .app-icon {{ view-transition-name: {slug}-icon; }}
.desktop:has([value={slug}]:checked) :is(.wall, .window, b).app-{slug} {{ --on: 1; }}
.desktop:has([value={slug}]:checked) .window.app-{slug} {{ visibility: visible; transform: none; transition: transform .62s var(--snappy), opacity .14s; }}
.split:has([value={slug}]:checked) .sheet.app-{slug} {{ --on: 1; --off: 0; --play: running; visibility: visible; }}
""")
        own = folders[slug] / "style.css"
        if own.exists():
            css.append(own.read_text("utf-8"))
    return "\n".join(css)


# ---- Checks ---------------------------------------------------------------------------------------

class Links(HTMLParser):
    """Collects the links, and what a screen reader would stumble over."""

    def __init__(self):
        super().__init__()
        self.links, self.ids, self.faults, self.headings, self.open = [], set(), [], [], []

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        self.ids.add(attributes.get("id"))
        if tag == "img":
            if "alt" not in attributes:
                self.faults.append(f"a picture without alt text: {attributes.get('src')}")
            self.named(attributes.get("alt"))
        if tag == "video" and not ("controls" in attributes and "autoplay" not in attributes and attributes.get("aria-label")):
            self.faults.append("<video> needs controls and a name, and never starts by itself")
        if tag in ("form", "iframe", "audio", "embed", "object"):
            self.faults.append(f"<{tag}>: forms and things from elsewhere need words in the privacy policy first (website.md)")
        if re.fullmatch("h[1-6]", tag):
            level = int(tag[1])
            if level > (self.headings[-1] if self.headings else 0) + 1:
                self.faults.append(f"<{tag}> skips a level")
            self.headings.append(level)
        if tag in ("a", "button", "label", "legend", "h1", "h2", "h3"):
            self.open.append([tag, bool(attributes.get("aria-label")), attributes.get("href", "")])
        for key in ("href", "src", "srcset", "poster"):
            if key in attributes and attributes.get("rel") != "canonical":
                self.links.append((tag, attributes[key]))

    def named(self, text):
        if text and text.strip():
            for item in self.open:
                item[1] = True

    def handle_data(self, text):
        self.named(text)

    def handle_endtag(self, tag):
        if self.open and self.open[-1][0] == tag:
            _, name, link = self.open.pop()
            if not name:
                self.faults.append(f"<{tag}> {link} has no words")


def contrast(one, other):
    """WCAG's contrast between two #RRGGBB colors, from 1 to 21. Text needs 4.5."""
    def light(color):
        parts = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        parts = [part / 12.92 if part <= .04045 else ((part + .055) / 1.055) ** 2.4 for part in parts]
        return .2126 * parts[0] + .7152 * parts[1] + .0722 * parts[2]
    low, high = sorted((light(one), light(other)))
    return (high + .05) / (low + .05)


def check_colors():
    """Every app's colors have to be readable wherever site.css puts them."""
    for app in apps:
        c = app["colors"]
        for what, text, behind in (
                ("links on the page", c["accent"], "#F3F4F6"), ("links on a card", c["accent"], "#FFFFFF"),
                ("links on the dark page", c["accentDark"], "#0B0C0E"), ("links on a dark card", c["accentDark"], "#1A1C1F"),
                ("white on a button", "#FFFFFF", c["accent"]), ("the panel", c["ink"], c["panel"]), ("the dark panel", c["inkDark"], c["panelDark"])):
            if (ratio := contrast(text, behind)) < 4.5:
                yield f"{app['name']}: {what} has a contrast of {ratio:.2f}, and text needs 4.5"


def check():
    """Every link must lead somewhere, no page may load anything from another server, and everyone must be able to use it."""
    problems, missing = list(check_colors()), set()
    for file in sorted(OUT.rglob("*.html")):
        text, parser = file.read_text("utf-8"), Links()
        parser.feed(text)
        missing |= set(PLACEHOLDER.findall(text))
        problems += [f"{file.relative_to(OUT)}: {fault}" for fault in parser.faults]
        if file.name == "index.html" and parser.headings.count(1) != 1:
            problems.append(f"{file.relative_to(OUT)} has {parser.headings.count(1)} <h1>, and needs one")
        for tag, link in parser.links:
            parts = urlsplit(link)
            if parts.scheme or parts.netloc:
                if tag != "a":
                    problems.append(f"{file.relative_to(OUT)} loads {link}")
                continue
            if not parts.path:
                if parts.fragment not in parser.ids:
                    problems.append(f"{file.relative_to(OUT)}: no #{parts.fragment}")
                continue
            target = OUT / parts.path[len(prefix):] if parts.path.startswith("/") else file.parent / parts.path
            if target.is_dir():
                target = target / "index.html"
            if not target.exists():
                problems.append(f"{file.relative_to(OUT)}: {link} doesn't exist")
    return problems, missing


# ---- Build ----------------------------------------------------------------------------------------

before = {str(file.relative_to(OUT)): file.read_bytes() for file in OUT.rglob("*.avif")}
if OUT.exists():
    shutil.rmtree(OUT)
(OUT / "assets").mkdir(parents=True)
files = {name: (ROOT / "assets" / name).read_text("utf-8") for name in ("site.css", "theme.js", "site.js", "icon.svg")}
files["site.css"] += "\n" + colors()
versions = {name: hashlib.sha256(text.encode()).hexdigest()[:8] for name, text in files.items()}
for name, text in files.items():
    (OUT / "assets" / name).write_text(text, "utf-8")
shutil.copy(ROOT / "assets" / "preview.png", OUT / "assets" / "preview.png")  # made by tools/preview.swift
for name, place in (("favicon.ico", OUT), ("touch-icon.png", OUT / "assets")):  # icon.svg for browsers and home screens that need it so
    versions[name] = hashlib.sha256((ROOT / "assets" / name).read_bytes()).hexdigest()[:8]
    shutil.copy(ROOT / "assets" / name, place / name)

home()
website()
for app in apps:
    source = folders[app["slug"]]
    for folder in ("screens", "screenshots", "films"):
        if (source / folder).exists():
            shutil.copytree(source / folder, OUT / app["slug"] / folder)
    for name in ("icon.png", "icon-180.png"):
        (OUT / app["slug"]).mkdir(exist_ok=True)
        shutil.copy(source / name, OUT / app["slug"] / name)
    app_pages(app)
smaller(before)

base = site["address"].rstrip("/")
pages = sorted(str(f.parent.relative_to(OUT)) for f in OUT.rglob("index.html"))
urls = "".join(f"<url><loc>{base}/{'' if p == '.' else p + '/'}</loc></url>" for p in pages)
(OUT / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n')
(OUT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {base}/sitemap.xml\n")
prefix = urlsplit(base).path + "/"
(OUT / "404.html").write_text(
    f'<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src \'self\' data:; style-src \'self\'; script-src \'self\'; base-uri \'none\'; form-action \'none\'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page not found</title>'
    f'<meta name="theme-color" media="(prefers-color-scheme: light)" content="#F3F4F6"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0B0C0E">'
    f'{site_icons(prefix)}'
    f'<link rel="stylesheet" href="{prefix}assets/site.css?v={versions["site.css"]}"><script src="{prefix}assets/theme.js?v={versions["theme.js"]}"></script><body class="home"><main id="main"><div class="large-title"><h1>Page not found</h1>'
    f'<p><a href="{prefix}">See all apps</a></p></div></main></body></html>\n')
# For GitHub Pages: serve the files as they are, under this domain.
(OUT / ".nojekyll").write_text("")
if not urlsplit(base).path:
    (OUT / "CNAME").write_text(urlsplit(base).netloc + "\n")

problems, missing = check()
for problem in problems:
    print("Problem:", problem)
if missing:
    print("Still to fill in, in site.json:", ", ".join(sorted(missing)))
print(f"{len(pages)} pages in {OUT}")
if problems or (missing and "--release" in sys.argv):
    sys.exit(1)

if "--serve" in sys.argv:
    print("http://localhost:8123 (Control-C stops it)")
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(OUT))
    http.server.ThreadingHTTPServer(("127.0.0.1", 8123), handler).serve_forever()
