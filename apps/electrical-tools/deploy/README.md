# Deploying this site

It is not deployed yet, and it cannot be deployed on its own without taking
the freight site down. Here is why, and what to do about it.

## The constraint

A GitHub repository has **one** Pages site, and every deploy replaces all of
it. `zazzyguy8-ai.github.io/automation-studio-/` is currently the freight
site, published by `.github/workflows/deploy-freight-tools.yml` on branch
`claude/dreamy-curie-q7zorj`.

If a second workflow uploaded only this app, the next push would delete the
freight site. That is why this app ships no workflow of its own.

## The fix

Build both apps in one workflow and nest this one inside the other's output.
`deploy/pages-both-sites.yml.example` does exactly that, and this app's
`src/site.js` is already configured for where it lands:

```js
base: '/automation-studio-/electrical'
```

Steps, all on the deploy branch `claude/dreamy-curie-q7zorj`:

1. Bring `apps/electrical-tools/` onto that branch.
2. Copy `deploy/pages-both-sites.yml.example` to
   `.github/workflows/deploy-pages.yml`.
3. Delete `.github/workflows/deploy-freight-tools.yml`, so the two cannot
   race each other for the one Pages site.
4. Push. The freight site keeps its current URLs; this one appears at
   `/automation-studio-/electrical/`.

The combined workflow runs both test suites and both link checks before it
combines anything, so a failure in either app leaves the live site alone.

## Moving to its own domain later

Set `SITE.url` to the new origin and `SITE.base` to `''` in `src/site.js`.
Every internal link goes through the `href()` helper and the link checker
reads the base from the same config, so nothing else needs touching.

## What is not automated

Creating the Pages site itself and relaxing the `github-pages` environment's
branch restriction were both done by hand in GitHub's settings for the first
site. They do not need doing again — this rides on the same deployment.
