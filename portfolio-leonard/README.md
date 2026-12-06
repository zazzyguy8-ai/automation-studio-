# friedmann-media.com

Leonard Friedmann's portfolio. Slovak by default, Czech and English behind
the switcher in the header; the choice is remembered per browser.

## What goes on the server

Everything in this folder, in `/www_root_friedmann-media_com`, flat:

- `index.html` — the page; images are inlined so it paints in one request
- `w01…w06-kissuca.mp4` — the reels, 1920/1080 wide, streamed on demand
- `ogfortnite.jpg` — the link preview image (already on the server)

`index.html` is the filename on purpose: Apache serves it for the bare
domain, which is why `friedmann-media.com` works without an `.htaccess`.

## Two builds

`inline_build.py` writes two outputs from the same source:

- default → `dist/` — every byte inlined as data URIs, ~11 MB. Needed only
  for the Claude artifact preview, whose CSP blocks relative media.
- `--external` → `dist_hq/` — videos stay separate files. This is the one
  that goes on the server: the page is 2.4 MB and the videos keep their
  full resolution instead of being squeezed to fit a single file.

## Source

Page source and media live in the session scratchpad, not here. This
folder holds the built output only.
