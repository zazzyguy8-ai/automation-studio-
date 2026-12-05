# Posting to Instagram

The scheduler is built and runs today. It cannot post until three secrets
exist, and only you can create them — Meta ties them to your account, and
there is no way around that.

## What the API forces on us

Three constraints shape the whole pipeline. They are worth knowing before you
start, because each one looks like a bug the first time you hit it.

1. **Instagram never accepts image bytes.** Every slide must already be at a
   public HTTPS URL that Meta's own servers can fetch anonymously. That is why
   the workflow commits the PNGs *before* it posts: this repository is public,
   so `raw.githubusercontent.com` serves them, correctly, as `image/png`. No
   other hosting is needed. If you later want the images served from
   `friedmann-media.com` instead, change `IG_IMAGE_BASE_URL` and upload them
   there — nothing else changes.
2. **A carousel is four calls, not one.** One container per slide, one
   container for the carousel, a poll until Meta says `FINISHED`, then publish.
   Publishing early fails with a misleading "media is invalid".
3. **It must be a Business or Creator account linked to a Facebook Page.** A
   personal Instagram account cannot be posted to by any API, at any price.

## Getting the three values

### 1. Convert the account and link a Page

In the Instagram app: Settings → Account type and tools → Switch to
professional account → Business. Then link it to a Facebook Page (create an
empty one if you have none; it never has to be used).

### 2. Create a Meta app

At `developers.facebook.com/apps` → Create app → type **Business**. Add the
**Instagram Graph API** product.

Request these permissions: `instagram_basic`,
`instagram_content_publish`, `instagram_manage_insights`,
`pages_show_list`, `pages_read_engagement`.

While the app is in Development mode these work immediately for accounts with
a role on the app, which is all we need. Going Live and App Review are only
required to act on *other people's* accounts.

### 3. Get a long-lived token

In Graph API Explorer, pick the app, grant the permissions above, and generate
a user token. That one lasts about an hour. Exchange it:

```bash
curl -s "https://graph.facebook.com/v21.0/oauth/access_token?grant_type=fb_exchange_token&client_id=APP_ID&client_secret=APP_SECRET&fb_exchange_token=SHORT_TOKEN"
```

That returns a token good for **60 days**. There is no permanent token for
this API. Put a reminder in your calendar for day 50; the weekly insights job
will start failing loudly before it expires, which is the other warning.

### 4. Find the Instagram user id

This is **not** your handle and **not** the app id.

```bash
curl -s "https://graph.facebook.com/v21.0/me/accounts?access_token=LONG_TOKEN"
# take the Page id from that, then:
curl -s "https://graph.facebook.com/v21.0/PAGE_ID?fields=instagram_business_account&access_token=LONG_TOKEN"
```

## Where to put them

In the repository: Settings → Secrets and variables → Actions → New
repository secret.

| Secret | Value |
| --- | --- |
| `IG_USER_ID` | the `instagram_business_account.id` from above |
| `IG_ACCESS_TOKEN` | the 60-day token |

`IG_IMAGE_BASE_URL` is set by the workflow itself and is not a secret.

To run it locally instead, put the same names in `.env.local`.

## Trying it

```bash
npm run daily -- content/what-we-build.json              # render only
npm run daily -- content/what-we-build.json --publish    # render and post
npm run insights                                          # pull the numbers
```

Without the secrets, `--publish` renders the carousel, records it in
`content/ledger.json` and tells you what is missing. It does not fail. A
scheduled job that produces a finished post nobody sent is a much better
outcome than one that crashes and produces nothing.

Before any post is created, every slide URL is checked for a 200 and an
`image/*` content type. Meta's error for an unreachable image is a generic
"media upload failed", which is a bad way to spend an hour.

## Limits worth knowing

- 50 published posts per 24 hours. A daily carousel is nowhere near it.
- A carousel is 2–10 images. One image is a different endpoint, so the
  renderer refuses a single-slide "carousel" rather than quietly reshaping it.
- Metric names move. `impressions` was retired for media created after July
  2024 and `plays` became `views`, so each metric is requested separately and
  whatever the account can serve is kept.

## Repository size

Each post is about 570 KB of PNG, committed forever. That is roughly 200 MB a
year. Fine for now; worth pruning old `posts/` folders once a year, since the
images stay live on Instagram regardless.
