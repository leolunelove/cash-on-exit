# Preparing the GitHub playtest

This folder is the standalone **CASH ON EXIT** game project.

- Repository: https://github.com/leolunelove/cash-on-exit
- Pages playtest: https://leolunelove.github.io/cash-on-exit/
- Release workflow: https://github.com/leolunelove/cash-on-exit/actions/workflows/playtest.yml

GitHub Pages uses the existing manual GitHub Actions workflow. Keep the original
project and asset attributions when changing the game's visible branding.

## Local verification

Use Node.js 24 LTS (`.nvmrc`) and npm. From the folder containing `package.json`:

```sh
npm ci
npm test
npm run build
npm run check:release
npm run preview
```

Open the localhost address printed by the preview server. `npm run dev` starts
the development build, where explicitly requested QA controls are available.
Production builds strip those controls. `npm test` discovers the actual geometry,
gameplay, progression, sound, menu and release-tool checks in `tools/`; it does
not require a browser or build assets from external research files.

Run the production build in a browser before sharing it. Exercise the first
launch, mouse capture and fallback look, a contract arrival and extraction, every
training mode, Classic Zombies, pause/restart, audio mute and saved progression.
Automated checks verify their covered behavior; they do not replace that playtest.

## Reproducible packages

```sh
npm run release
```

This runs the checks, builds the game, verifies the build and writes:

- `release/cash-on-exit-web.zip`: built game, localhost server, macOS launcher and all
  runtime notices. The macOS launcher uses Python3, as the existing local demo
  does; the included Node server is an alternative. The hosted Pages playtest
  needs only a browser. This archive is not a native executable.
- `release/cash-on-exit-source.zip`: standalone project with source, runtime assets,
  locked dependencies, tests, workflow and attribution. Run `npm ci` after
  extracting it. `node_modules`, build output, raw research, work folders and
  caches are excluded.
- `release/SHA256SUMS`: archive checksums. Each archive also contains a
  `RELEASE-MANIFEST.json` with the size and SHA-256 of every included file.

The slug, display title and launcher filename come from `package.json`'s
`playtest` object. `PLAYTEST_NAME` and `PLAYTEST_TITLE` override the slug and title
for one packaging run. ZIP entries use stable ordering, fixed permissions and a
fixed 1980 timestamp; `SOURCE_DATE_EPOCH` can set an explicit release timestamp.
Identical input files and the same Node/zlib version produce identical archives.
No machine path or current-time metadata is added.

`npm run package:playtest` rebuilds and packages without repeating the full test
suite. `node tools/package-playtest.mjs` packages an already-built and verified
`dist/` tree. The release check rejects QA controls, missing imports or model
buffers, changed credited asset hashes, missing notices, files at or over 100 MiB
and a Pages build at or over 1 GB.

## Repository layout

This repository uses the contents of the standalone source project as its root; do not
commit the surrounding workspace, `node_modules`, generated archives or `dist`.
The game folder has its own Git history. Do not initialize or commit the parent
Documents/Codex workspace. The GitHub CLI is optional; GitHub Desktop or ordinary
Git works too.

The large binary runtime assets belong in this repository: the release checker
currently finds no file requiring Git LFS. GitHub blocks normal Git files larger
than 100 MiB, while the published Pages site must stay below 1 GB. See
[GitHub's large-file guidance](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github)
and [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
The source archive itself is a release attachment, not a file to commit.

## Manual GitHub Pages release

To publish an updated playtest from this repository:

1. Open **Settings → Pages → Build and deployment → Source**, and select
   **GitHub Actions**.
2. Open **Actions → Playtest build and optional Pages publish → Run workflow**.
   Leave **Publish** unchecked for a build/test/package run only. Download its
   `verified-playtest-packages` artifact and review it.
3. When the branded build is ready to share, run that same workflow on the
   repository's default branch with **Publish** checked. The deploy job publishes
   the exact `dist/` artifact produced by the tested build.
4. Use the Pages URL reported by the deployment, and verify the real site loads
   its models, fonts and audio before sending the link to playtesters.

The workflow has only a manual trigger. Pushes and pull requests do not publish.
The build job has read-only repository permission; only the explicitly selected
deploy job has Pages and identity-token write permissions. No personal access
token or custom domain is required. GitHub's setup instructions are available in
[Configuring a Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

Vite already uses `base: './'`. Game navigation uses query parameters and runtime
assets use relative URLs, so a project URL such as
`https://OWNER.github.io/REPOSITORY/` keeps the repository prefix. No hard-coded
owner, repository slug or root-absolute `/assets/` path is needed. Do not replace
this with `/` when configuring a project Pages site.

## Notices and save data

The build copies `LICENSE`, `LICENSE-ART`, `CREDITS.md`, `README.md`, `BRAND.md` and this guide
into `dist/`, alongside Vite's dependency notices and the asset-specific credits.
Models and textures have their own licenses; the code's MIT license does not
replace their attribution requirements. The credited human and weapon files are
checked against their packaged provenance hashes before release.

Progression stays in the player's browser under the site's origin. Moving from
localhost to GitHub Pages, or to a different domain, does not transfer that
browser save automatically. Existing save-key names remain unchanged by the
release tooling.
