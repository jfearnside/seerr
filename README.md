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
| `patches/0001-origin-country.patch` | Adds a **Country of Origin** filter to Discover → TV and Movies (e.g. United Kingdom), using TMDB's `with_origin_country`. The source is on the [`feat/origin-country-filter`](../../tree/feat/origin-country-filter) branch. |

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
