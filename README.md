# igeoph.com: Fan's Photography World

This is a static photo gallery hosted for free on GitHub Pages. GitHub rebuilds the site automatically about a minute after every push.

## Add photos to an album (the usual job)

```bash
cd ~/RESEARCH/websites/igeoph-site
python tools/add_photos.py ~/Pictures/Paris  paris-france   # folder of JPG/PNG/HEIC, then album slug
cd site && git add -A && git commit -m "Paris photos" && git push
```

The tool does the following for each photo:
- Rotates it correctly.
- Saves a 2048 px web copy and a 960 px thumbnail as WebP.
- **Strips all metadata, including GPS**, from the published files.
- Records the camera, lens, exposure and date.
- Reuses the caption from the old WordPress site when the file name matches (for example `IMG_1719.jpg`).

Running it again on the same folder only adds new files. Add `--replace` to re-process photos that are already there, for example to swap the 1024 px archive copies for your full-size originals. Edited captions are kept.

You can find album slugs in `_data/albums.yml`; it's the `slug:` field, which is also the last part of the URL.

Requirements: `pip install pillow pyyaml`. For iPhone HEIC files, also run `pip install pillow-heif`.

## Edit captions, the cover, or the slideshow

All of these are plain-text YAML edits:

| What | Where |
|---|---|
| Caption of a photo | `_data/photos/<album>.yml` → `cap:` |
| Hide a photo | delete its entry in that file (and optionally its `.webp` files in `photos/<album>/`) |
| Put a photo in the home-page slideshow | add `feat: true` to its entry. If no photo has this, the first two landscape photos of each album are used |
| Album cover | `_data/albums.yml` → `cover:` (the photo's `f:` value) |
| Album title or description | `_data/albums.yml` → `title:` / add `blurb: "..."` |

## New album (a new place)

```bash
python tools/add_photos.py ~/Pictures/Kyoto kyoto-japan --new \
    --title "Kyoto, Japan" --region asia --lat 35.01 --lon 135.77
```

The available regions are `europe`, `north-america`, `south-america`, `middle-east`, `africa`, `asia`, `oceania` and `national-parks`. The new album appears on the map, on the home page and on its region page automatically.

## Journal post

Add a file to `_posts/` named `YYYY-MM-DD-some-title.md`:

```markdown
---
title: My trip
albums: [paris-france]      # albums shown under the post
---
Text in Markdown…
```

## Preview locally (optional)

```bash
jekyll serve   # → http://127.0.0.1:4000
```

Add `?shot` to a URL to give the hero a fixed height when taking screenshots.

## Size limit

A GitHub Pages site can be at most 1 GB. At about 300 KB per photo, that's roughly 3,000 photos. `add_photos.py` prints the running total.

## Layout

```
_config.yml          site title, regions
_data/albums.yml     all albums (title, region, URL, lat/lon, cover)
_data/photos/*.yml   one file per album, written by tools/add_photos.py
_albums/*.md         one stub per album (gives it its URL)
_posts/              journal
photos/<album>/      web images (+ t/ thumbnails)
assets/              css, js, Leaflet map library, world.json (Natural Earth basemap)
```
