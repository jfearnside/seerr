# Custom Seerr build

This branch builds the latest official [Seerr](https://github.com/seerr-team/seerr)
release with a few local changes, and publishes it as a Docker image:

```
ghcr.io/jfearnside/seerr:latest           # always the newest build
ghcr.io/jfearnside/seerr:<version>-custom # e.g. 3.5.2-custom, to pin or roll back
```

It is a personal build for one home server, not a project fork.
Please report Seerr issues upstream, not here.

## What is changed

| Patch | What it does |
|---|---|
| `0001-…exclusionary-discover-filters…` | Port of upstream PR [#3166](https://github.com/seerr-team/seerr/pull/3166) (author: TheReaperJay) to this release: Included/Excluded toggles on Discover filters, plus Production Country and exclude-by-language. |
| `0002-…vote-count-filter-ceiling…` | Raises the TMDB User Vote Count slider from 1,000 to 10,000, so obscure barely-rated titles can be filtered out. |
| `0003-…show-type-filter…` | Adds a Show Type filter to Series (Scripted, Miniseries, Documentary, Reality, Talk Show, News, Video), with include/exclude. |
| `0004-…language-exclusion…` | Fixes in the ported PR: excluding a language no longer also applies the default language (and never excludes it by accident), and post-filtered pages no longer overlap or end the list early. |

The source for these is the [`feat/discover-filters`](../../tree/feat/discover-filters) branch
(one commit per patch). If PR #3166 is merged upstream, drop patches 0001 and 0004 and
regenerate 0002/0003 against the new release.

## How updates work

1. Every day at 09:00 UTC, the **Build custom Seerr image** workflow checks for the
   latest Seerr release.
2. If that release has not been built yet, it downloads it, applies the patches,
   builds the image, and pushes `:latest` and `:<version>-custom`.
3. On the NAS, Watchtower pulls the new `:latest` on its normal schedule.

If a new Seerr release changes the same code and a patch no longer applies,
the workflow fails and GitHub sends an email. The server keeps running
the previous build until the patch is updated.

To build by hand: **Actions → Build custom Seerr image → Run workflow**
(tick *force* to rebuild a release that was already built).

## Going back to official Seerr

When Seerr ships an origin country filter of its own, change the container's
image back to `ghcr.io/seerr-team/seerr:latest`. Settings and the database live
in the config folder, so nothing else changes.
