# Writing a new episode

An episode is one JSON file in `stories/`. Nothing else is needed — the
renderer, the voice, the music and the captions are all derived from it.

```jsonc
{
  "slug": "my-episode",              // file name, also the output folder
  "title": "Short human title",
  "cfg": {                           // set dressing
    "productColor": "#2E6BE6",       // the hoodie/product colour used everywhere
    "shopPrice": "€ 890",            // what the shop price tag reads
    "ctaText": "LINK IN BIO"         // the final sign
  },
  "post": {                          // used for the TikTok / Instagram caption
    "caption": "one or two sentences",
    "hashtags": ["reselling","kakobuy"],
    "hilite": ["890","32"]           // words the captions colour yellow
  },
  "beats": [                         // the shots, in order
    { "id": "shop_browse",
      "dur": 5.6,                    // optional, defaults per beat
      "capY": 0.765,                 // optional caption height (0 = top, 1 = bottom)
      "p": {},                       // beat parameters, see below
      "lines": [ "one spoken line", "another" ] }
  ]
}
```

Spoken lines are spread across their beat automatically, the voice is
time-fitted to the slot, and the captions follow the voice word by word.
Keep a line under about 12 words or it gets squeezed.

## Beats

| id | set | default | parameters |
|---|---|---|---|
| `shop_browse`  | shop   | 5.6 | `face` |
| `price_shock`  | shop   | 6.8 | `face` |
| `walk_away`    | shop   | 2.6 | `face` |
| `phone_search` | street | 4.0 | `brand`, `face` |
| `phone_price`  | street | 7.0 | `name`, `price`, `color`, `brand`, `cta`, `face` |
| `phone_listing`| street | 4.6 | `name`, `price`, `color`, `brand`, `face` |
| `friend_doubt` | street | 5.0 | `heroFace`, `friendFace` |
| `warehouse`    | wh     | 6.0 | — |
| `delivery`     | door   | 5.6 | — |
| `unbox_sell`   | door   | 4.6 | `items` (1-4), `sold` (0-3), `face` |
| `profit`       | door   | 3.4 | `face` |
| `cta`          | cta    | 3.8 | `face` |

Faces: `neutral`, `happy`, `shocked`, `smug`, `angry`, `money`, `tired`.

**Use `"capY": 0.155` on `phone_price` and `phone_listing`** — the phone
fills the lower frame there, so captions belong above it.

## Build it

```bash
bash bin/make-episode.sh stories/my-episode.json
```

Output lands in `out/my-episode/`: the `.mp4`, `post.txt` (the caption
with the affiliate link from `$KAKOBUY_LINK`), and `plan.json`.
