# Working on xxl-scorer (for Claude sessions)

Read the private decision log first (the maintainer's setup says where); it wins over this file.
docs/HOW-IT-WORKS.md has the core (score, IVs, reading, merging), written for a Pokémon GO
player who codes.

- Changes: one task, one branch `claude/<topic>` from an up-to-date main, one pull request;
  never push to main, force-push (`--force-with-lease`) only that branch. Merging: as the
  maintainer's setup says; without it, the pull request stays open for the maintainer.
  User-visible changes get a line under "## Unreleased" in CHANGELOG.md, in the same pull
  request. No `Claude-Session:` line and no session links in commits.
- Before each commit: `bash tools/public-check.sh` (nothing private goes public; with a file
  for a pull request's body or release notes: `bash tools/public-check.sh FILE`). Once a pull
  request is up or a release is out: `bash tools/public-check.sh --github`, as tools may add to
  a text after it was checked. A hit: rewrite, never push past it. An edited text keeps its old
  version in GitHub's edit history, where --github reads it too: delete that revision on the
  website. Before
  pushing also `bash tools/test.sh` (CI's suite and coverage gate, quiet output) and `bash
  tools/vendor.sh --check`. For changes to reading or merging screenshots, say in the pull
  request that the maintainer's real-screenshot tests run before the merge.
- Releases: docs/RELEASING.md.
- No decision records in this repository. Code comments give the reason where it matters,
  without decision numbers. docs/HOW-IT-WORKS.md changes only when the core changes, and stays
  at about 100 lines.
- Never add game data, game art or screenshots of the game. Screenshots show where Pokémon
  were caught; the maintainer's are private and not in this repository.
- The page loads nothing from other sites. Every GitHub Pages project of alanceil42 shares one
  origin (alanceil42.github.io) and with it the browser's storage: IndexedDB names, keys and
  caches stay under the prefix "xxl-scorer" (`DB` in src/ui/db.js, `modelCacheKey` in
  src/ui/ocr.js). The one exception is tesseract.js's own database "keyval-store", which only
  `dropOldModel` touches, to delete the old unprefixed model. A service worker, if ever, only
  with the scope /xxl-scorer/; the page refuses to run inside another site's frame. There is
  never a repository named alanceil42.github.io: its site would sit at / and its service
  worker could take over every project's pages.
- Docs: lines at most 101 columns, tables padded for reading in vi. Bash: indent with tabs.
- Plain JavaScript modules, no build step, no dependencies.
