# friedmann-media.com

Leonard Friedmann's portfolio. Slovak by default, Czech and English behind
the switcher in the header; the choice is remembered per browser.

## What to upload

**`index.html` in this folder, and nothing else.** One file, ~18 MB,
everything inlined. Drop it in `/www_root_friedmann-media_com`, keeping
the name, and the site is current. `ogfortnite.jpg` is already there and
does not change.

The name matters: Apache serves `index.html` for the bare domain, which
is why `friedmann-media.com` works without an `.htaccess`.

## full-quality/

The same page with the videos kept as separate files at 1920/1080 instead
of inlined at 1440/810. It looks better and the page is 2.4 MB instead of
18 MB, because the reels stream only when scrolled to.

It needs all seven files uploaded together, which is awkward through the
WebFTP browser client — a desktop FTP app (Cyberduck, FileZilla) pointed
at ftp.friedmann-media.com would make it a drag and drop. Until then the
single file above is what runs.

## Two builds

`inline_build.py` writes both from the same source:

- default → `dist/` — every byte inlined as data URIs. This is the one
  that ships, because it uploads as a single file.
- `--external` → `dist_hq/` — videos stay separate. Better quality and a
  far smaller page; needs the mp4s uploaded alongside.

## Source

Page source and media live in the session scratchpad, not here. This
folder holds built output only.
