# Release Process

Git tags are the source of truth for releases.  
Tag format: `mobile/vX.Y.Z` for the mobile app, `api/vX.Y.Z` for the API.

---

## Table of Contents

- [Versioning rules](#versioning-rules-semver)
- [Mobile app release](#mobile-app-release)
- [API release](#api-release)
- [Checking existing tags](#checking-existing-tags)

---

## Versioning rules (SemVer)

| Change type                             | Example                                 | Bump                        |
| --------------------------------------- | --------------------------------------- | --------------------------- |
| Backwards-compatible bug fix            | Fix a crash, correct a calculation      | **PATCH** — `0.3.0 → 0.3.1` |
| New feature, still backwards-compatible | New endpoint, new field in response     | **MINOR** — `0.3.0 → 0.4.0` |
| Breaking change                         | Remove an endpoint, change a field name | **MAJOR** — `0.3.0 → 1.0.0` |

---

## Mobile app release

### How versioning works

There are **two independent version numbers** for the mobile app:

| Number                        | Where                  | Who controls it             | Purpose                                             |
| ----------------------------- | ---------------------- | --------------------------- | --------------------------------------------------- |
| `version` in `app.json`       | `apps/mobile/app.json` | You (bump manually)         | SemVer shown in stores ("0.4.0")                    |
| `versionCode` / `buildNumber` | EAS remote             | EAS (`autoIncrement: true`) | Monotonically increasing integer required by stores |

You never need to touch `versionCode` or `buildNumber` — EAS increments them
automatically on every production build.

### EAS build profiles

| Profile          | Output                    | Use                                          |
| ---------------- | ------------------------- | -------------------------------------------- |
| `production`     | AAB (Android) + IPA (iOS) | Submit to Play Store / App Store             |
| `github-release` | APK (Android)             | Attach to GitHub Release for direct download |
| `preview`        | APK (Android)             | Share internally for testing                 |

### Before you tag

1. **Bump `version`** in `apps/mobile/app.json`:

   ```json
   "version": "0.4.0"
   ```

2. **Write the changelog** in `CHANGELOG.md` — add a new section at the top of **Mobile App**:

   ```markdown
   ### [0.4.0] - 2026-06-01

   #### Added

   - ...
   ```

   It becomes the text of the GitHub release, so write it for the people who use the app, in about ten lines. The heading has to look exactly like this for the workflow to find it.

3. **Commit both files together:**
   ```bash
   git add CHANGELOG.md apps/mobile/app.json
   git commit -m "chore(mobile): release v0.4.0"
   ```

### Tagging (triggers the release workflow)

```bash
git tag -a mobile/v0.4.0 -m "mobile: release v0.4.0"
git push && git push origin mobile/v0.4.0
```

**Wait while Google Play is reviewing something.** The workflow uploads to Google Play, and by default an upload through its API cancels the review in progress and sends everything again. Look at **Publishing overview** in Play Console first.

Pushing the tag triggers `.github/workflows/mobile-release.yml`, which:

1. **Builds a signed APK** via EAS (`github-release` profile) and publishes a
   **GitHub Release** at `github.com/kaosi-anikwe/monimata/releases` with the APK
   attached and the changelog section as the release body.

2. **Builds AAB + IPA** via EAS (`production` profile) and submits them to
   Google Play (internal track) and App Store Connect automatically.

### One-time setup (do once per repo)

#### GitHub secrets

In GitHub: **Settings → Secrets and variables → Actions**.

| Secret                  | Value                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `EXPO_TOKEN`            | An access token from [expo.dev](https://expo.dev) → Account settings → Access tokens. Without it, nothing is built |
| `SENTRY_AUTH_TOKEN`     | Used by Mobile Update                                                                                              |
| `PLAY_STORE_CONFIGURED` | `configured`, once EAS can submit to Google Play. Until then nothing is sent there                                 |
| `APP_STORE_CONFIGURED`  | `configured`, once EAS can sign for iOS and submit to the App Store. Until then iOS isn't built                    |

`EAS_BUILD_DISABLE_MAVEN_CACHE` in `apps/mobile/eas.json` makes release builds download Android libraries from where they're published, not from EAS's own copy: that copy timed out and failed four builds of 0.9.0.

The keys for the stores aren't kept in GitHub. EAS has them: run `eas credentials` in `apps/mobile`.

- **Google Play:** upload a service account's JSON key for submissions. In Play Console, that account needs permission to release to testing tracks. The first build ever has to be uploaded to Play Console by hand.
- **App Store:** let EAS create the signing certificate and the App Store Connect API key. The app's IDs are already in `eas.json`.

A release goes to Play's **internal testing** track, which only testers see. Move it to production in Play Console.

#### Disable auto-submit if you prefer to submit manually

Remove or comment out the two `eas submit` steps in
`.github/workflows/mobile-release.yml`. You can then submit when ready:

```bash
cd apps/mobile
eas submit --platform android --profile production --latest
eas submit --platform ios    --profile production --latest
```

### Checking the release page

```
https://github.com/kaosi-anikwe/monimata/releases
```

Each release shows the changelog notes and has the APK attached as a downloadable
asset. Share the APK link directly with users who want to sideload.

---

## API release

### Before you tag

1. **Update the version** in `apps/api/pyproject.toml`, then run `uv lock` there. The API reads its own version from this file:

   ```toml
   version = "0.3.1"   # ← new version
   ```

2. **Write the changelog** in `CHANGELOG.md`.  
   Add a new section above the previous one — do **not** edit old entries:

   ```markdown
   ### [0.3.1] - YYYY-MM-DD

   #### Fixed

   - Brief description of what changed and why.
   ```

   Use these section headers as needed: `Added`, `Changed`, `Fixed`, `Removed`, `Security`.

3. **Commit** both files together:
   ```bash
   git add CHANGELOG.md apps/api/pyproject.toml apps/api/uv.lock
   git commit -m "chore(api): release v0.3.1"
   ```

---

## Tagging and pushing

Git does **not** push tags automatically — you have to push them explicitly.
The simplest way to do both in one go:

```bash
git push --follow-tags
```

`--follow-tags` pushes the current branch **and** any annotated tags that point to
commits being pushed. It is safe to use every time; it won't push unrelated tags.

If you only need to push a specific tag after the fact:

```bash
git push origin api/v0.3.1
```

### Creating the tag

```bash
git tag -a api/v0.3.1 -m "api: release v0.3.1"
git push --follow-tags
```

> **Annotated vs lightweight tags** — always use `-a` (annotated). Annotated tags
> store the tagger name, date, and message; lightweight tags are just a pointer.
> GitHub shows annotated tags as Releases.

---

## Hotfix (patch release off `main`)

**Now** (everything ships from `main`):

1. Fix the bug directly on `main`
2. Follow the steps above with a PATCH bump (e.g. `0.3.0 → 0.3.1`)

**Later** (once you introduce long-lived feature branches or a `release` branch):

The hotfix workflow changes because `main` may contain unreleased work you don't
want to ship yet.

1. Create a hotfix branch off the last release tag:
   ```bash
   git checkout -b hotfix/api-v0.3.1 api/v0.3.0
   ```
2. Apply the fix and commit
3. Tag and push from the hotfix branch:
   ```bash
   git tag -a api/v0.3.1 -m "api: release v0.3.1"
   git push origin hotfix/api-v0.3.1 --follow-tags
   ```
4. Merge the fix back into `main` so it isn't lost:
   ```bash
   git checkout main && git merge hotfix/api-v0.3.1
   ```

---

## Docker — tying builds to releases

Build the image with the version baked in as a label and tag:

```bash
VERSION=$(grep '^version' apps/api/pyproject.toml | head -1 | cut -d'"' -f2)

docker build \
  --label "org.opencontainers.image.version=$VERSION" \
  --label "org.opencontainers.image.revision=$(git rev-parse HEAD)" \
  -t monimata-api:$VERSION \
  -t monimata-api:latest \
  apps/api/
```

Push both tags to your registry (e.g. GHCR or Docker Hub):

```bash
docker push monimata-api:$VERSION
docker push monimata-api:latest
```

**Why this matters:**

- **Traceability** — every running container has a version label; `docker inspect`
  tells you exactly which commit it was built from.
- **Rollback** — if `v0.3.2` is broken, redeploy `v0.3.1` by pulling that exact
  image. No rebuilding, no guessing.
- **Immutability** — the `latest` tag always points to the newest release; versioned
  tags (`v0.3.1`) never change. The same image can be promoted from staging to
  production without rebuilding.
- **Audit trail** — your registry becomes a full history of every deployed version,
  matching your git tags one-to-one.

Once you have CI/CD (e.g. GitHub Actions), the build-and-push step runs
automatically when an `api/v*` tag is pushed — you just tag, and the pipeline does
the rest.

---

## Old versions of the app

Phones don't all update at once, so the API gets requests from old versions of the app for a long time.

- **Deploy the API first**, then release the app that needs it.
- **Keep old versions working.** Add routes and fields; don't remove, rename or newly require them.
- **When an old version can't work any more**, set `MIN_APP_VERSION` in the API's environment to the oldest one that does, once that version is in the stores. Older ones get a 426 and show a page over the whole app that leads to the store. Transactions waiting on the phone are kept, and sent after the update. Use it only when it's needed, not to hurry people.

The app sends its version with every request (`X-App-Version`). A request without one isn't the app's own, and goes through.

## Fixing the app without a store release

EAS Update sends new JavaScript and images straight to phones. In GitHub, open **Actions → Mobile Update → Run workflow**, choose the branch or tag that has the fix, and say who gets it:

| Channel          | Who                                       |
| ---------------- | ----------------------------------------- |
| `preview`        | Preview builds. Try the fix here first.   |
| `github-release` | Testers with the APK from GitHub Releases |
| `production`     | Everyone who has the app from a store     |

- The app downloads the update while it's open and uses it the next time it's opened from closed. So a tester closes and opens it twice.
- **Start from the released version's tag**, with only the fix added. An update reaches only builds with the same native code. `app.json` counts as native code too, its version number included, so don't raise the version for an update.
- A change to anything native needs a store release.
- To undo an update, run `eas update:rollback` in `apps/mobile`.
- It's free up to 1,000 phones a month that download an update, and 100 GiB. [Prices](https://expo.dev/pricing).

---

## Checking existing tags

```bash
git tag --list "api/*"    --sort=-version:refname   # all API tags, newest first
git tag --list "mobile/*" --sort=-version:refname   # all mobile tags, newest first
git show api/v0.3.0                                  # show tag details + commit
```
