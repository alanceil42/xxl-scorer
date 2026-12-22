# Changelog

What changed from one release to the next, newest first. Versions are MAJOR.MINOR (1.0, 1.1,
2.0), with a third number only for a release that just fixes something (1.0.1); what counts as
which, and how a release is made: docs/RELEASING.md. Changes on main that are not released yet
collect under "Unreleased".


## Unreleased


## 2.1 - 2026-12-22

Ready for a new card design in the game, and Minior keeps its weight.

- Ready for a card design some players see since December 2026: the catch date is also read from
  the card's new row with the catch place, when the screenshot has no "was caught" line.
- A weight one of the species' forms can have is no longer "corrected" to fit another form: a
  Minior of 0.2 kg stays 0.2 kg instead of becoming 30.2 kg.


## 2.0 - 2026-12-20

Game data from a current source, read as data only; a newer copy that lost data is held back.
Self-hosters with the policy as a header: see the first line.

- Self-hosting with the page's Content-Security-Policy as a header (contrib/nginx) and `"gm":
  "upstream"`: add `https://raw.githubusercontent.com/alexelgt/game_masters/` to its
  `connect-src`, as in contrib/nginx/xxl-scorer.conf, or the page can't fetch the game data.
- The game data comes from alexelgt's game master by default (PokeMiners' has not been updated
  since August 2026): current megas, mega moves and moves. `"gmSource"` in config.json and
  `tools/build-gm.sh -s` pick the source.
- Game data is read as data only, from any source: ids and numbers are checked before they are
  used, so a broken or hostile file can no longer write to the page's objects (a species named
  `__proto__` could), and a stored, imported or self-hosted file is checked the same way.
- A newer copy of the game data that lost species or moves, or moved a figure far more than the
  game's own updates do, is held back: Settings says why and offers "Take it anyway";
  `tools/build-gm.sh` keeps the last file unless `-f`.
- gm.json carries moves, the power-up table, battle multipliers and each species' mega move and
  second-move cost, for other tools.

## 1.16 - 2026-12-09

Evolved Pokémon merge and update more reliably, and the debug report says more.

- The debug report's error log says more: the element that failed, the first lines of the
  stack, what the page's content security policy blocked, and whether the page was hidden or
  offline and which version ran when the error came.
- A single-type Pokémon whose sprite hides the CP (16:9 screens: the sizes under the
  appraisal, no species line on the other screenshot) merges into one row again: its one type
  label counts like both labels of a two-type one. This now also holds when the sprite hides
  only part of the CP ("47" of 947).
- Typing the missing values of an evolved Pokémon into the editor finds its row from before
  evolving and replaces it, as a batch of screenshots does.
- The page's title and search-engine description say what it does: a size showcase calculator
  for Pokémon GO screenshots.


## 1.15 - 2026-12-05

Clearer labels, and the editor explains what only tooltips did.

- Labels: capitalised (chips, marks, evolve lines and tags, editor choices, Settings), types
  as "Water / Flying" everywhere, one name per thing ("Evolve: Gain" in the column too, "Lv"
  for the level). A score from the game reads "In game: 1063", the computed one under it
  "Computed: 1061 ±2". The "ok" chip on every clean row is gone.
- The editor says what only tooltips said, since phones have none: the row's rank, why it is
  a duplicate, and what "New best" and "Your best" mean.
- Desktop: where the table is wider than the window, the evolve, name and type cells break into
  lines, so the find and copy buttons are no longer cut off.


## 1.14 - 2026-11-26

Sync with the game: screenshots of the game's XXL list show which rows you no longer have.

- Sync with the game (the header's Backup menu, now called Sync): Copy the search, screenshot
  the game's list of it as you scroll (any order, overlap is fine), add the screenshots. Rows the
  game no longer lists are marked "not in the game", nothing is deleted: "Select them" selects
  them in select mode, Delete takes them with Undo. A row whose Pokémon evolved is marked
  "evolved, scan again", its Find in game searching for the evolved Pokémon with the list's
  CP; a tile that could be several rows leaves them "not sure". Pokémon the
  list doesn't have yet: "Found 3 new Pokémon. Please scan" with a Copy search string button.
  Nothing is marked gone unless the screenshots cover the whole list (the game's count).
- Search terms gone, evolved and unsure for the sync's marks.
- A level the HP leaves open shows both ("28.5 or 29") until the CP is typed; the editor's CP
  field shows the CPs they'd give, and "Name to copy" has the lower level with a ?.
- The find-in-game button works without a CP too, a little wider so it doesn't miss: a CP range
  and IV groups for each appraisal bar read one IV off ("cp1190-1312", "2-3defense"), with the
  HP; without an HP no CP term.
- A screenshot of the game's list for that search, added like any other, gives the row its CP
  (as if typed in), where its tile fits no other row.
- The sync's notice shows the rows to act on ("Show n": the evolved and not sure ones). A CP not
  read on a tile no longer stops every "not in the game" when the tile's name points to its
  rows (those are "not sure"); where it doesn't, the notice names the screenshot to take again.
- Help: the sync as steps with what the marks mean (the Sync menu's How it works opens it), and
  a tip for rows without a CP; the row's note says the same.
- The debug report says what a sync read and marked (counts, no names).


## 1.13 - 2026-11-24

Evolve: what an XXL Pokémon would score after evolving, and which ones to evolve first.

- Evolve gain: what an XXL Pokémon would score after evolving. A line under the score on a
  phone in the Evolve sorts ("+42 as Bewear → 1117 · 400 candy", "−84 if evolved", "about the
  same if evolved", "fully evolved already", "doesn't evolve"), a column on wider screens; the
  editor lists every species it can evolve into, with ±, candy and what else it takes. Tags:
  "new best Bewear" on the one row whose prediction beats every Bewear in the list by the most,
  "your best Stufful" where evolving gives up the best of its species.
- Sort by Evolve: Gain: gains first, then about the same, losses, and rows that can't evolve.
  Sort by Evolve: Score: the list by score as it would be with every gain evolved, the rank
  following it. In these two sorts the phone shows each row's evolve line and "n to evolve"
  (search term gain); in the others a chip "+73 if evolved" under the score of a gain of 50
  or more, which switches to Evolve: Score.
- The sort menu keeps to what a showcase score turns on: Score, Newest, Pokédex, Catch date,
  Evolve: Gain, Evolve: Score. CP, Name and IVs sort by their column headers on wider screens.
- A new screenshot of an evolved Pokémon replaces its row from before evolving (same catch
  date and IVs, a size inside the prediction), with a note on the new row. A backup remembers
  the rows replaced, so importing an older one doesn't bring them back.


## 1.12.1 - 2026-11-24

A fix for the scores of Super Pumpkaboo and Super Gourgeist.

- Super Pumpkaboo and Super Gourgeist get no XXL bonus: their cards show the XXL badge, but the
  showcase doesn't add the 178 points (a Super Gourgeist: 948 in game, 1128 here before). Their
  scores drop by 178; nicknames copied before carry the old number.


## 1.12 - 2026-11-16

Screenshots of mega evolved Pokémon are recognised, not scored.

- A screenshot of a mega evolved Pokémon gets a row that says so ("mega"), with the species and
  a note to screenshot it again once it's back to normal: its card shows the mega's CP, height
  and weight, but a showcase scores it as the normal Pokémon. Before, it got "Species not
  recognised" or a CP to check. It is told by the "was caught" line ("This Mega Glalie ...") or
  by a CP only the mega's stats give. gm.json's text table also lists the game's mega and primal
  names (temp)


## 1.11 - 2026-11-16

Deleting no longer asks first: Undo instead.

- Deleting (a row in the editor, the ticked rows, all rows) no longer asks in a dialog first: it
  acts at once, and the note at the bottom offers Undo for about 8 seconds
- gm.json also lists the candy each evolution costs (evoCandy, in evo's order; null where the
  game asks for an item instead), for other tools that read it; as with evo and mega, the page
  doesn't use it and nothing is fetched again
- gm.json also lists the gender an evolution needs (evoGender, in evo's order: "MALE", "FEMALE"
  or null for either; only for the families that have such an evolution, e.g. Kirlia to Gallade),
  the item it needs besides candy (evoItem, e.g. a Sinnoh Stone, or a lure module), and the forms
  a gender picks that differ in moves alone (movesApart, e.g. female Meowstic), for other tools
  that read it; the page doesn't use them
- gm.json also lists what else an evolution needs (evoCond, in evo's order: codes such as
  "BUDDY", "KM:10", "DAY", "NIGHT", "QUEST:BUDDY_EARN_AFFECTION_POINTS:70", or null for nothing),
  so other tools can tell an evolution left to chance (Eevee to Vaporeon, Jolteon or Flareon;
  Wurmple; Clamperl) from one you choose; the page doesn't use it
- gm.json also lists the species' class (cls: "LEGENDARY", "MYTHIC" or "ULTRA_BEAST", only for
  species that have one), for other tools that read it; the page doesn't use it
- gm.json also lists each mega and primal evolution's base stats (megaStats: [attack, defense,
  stamina] per mega, e.g. Glalie {"MEGA": [252, 168, 190]}), so other tools can tell the CP a
  mega evolved Pokémon shows; the page doesn't use them


## 1.10 - 2026-11-08

Save a debug report for bug reports.

- Settings → Save debug report: a file for bug reports with your settings, recent error
  messages (the last 50, kept over a reload), how your browser lays out the page, and the
  readings of the ticked Pokémon, or all of them when none is ticked. No screenshots or
  pictures; nothing is sent, you choose where the file goes. Delete all rows clears the errors
  too. A new issue template ("Something else is wrong") asks for it
- gm.json also lists each species' mega and primal evolutions (mega), for other tools that read
  it; as with evo, the page doesn't use it and nothing is fetched again
- The game data file (gm.json, from the page or tools/build-gm.sh) also lists what each
  species and form evolves into, for other tools that read it. The page itself doesn't use
  it, so nothing is fetched again and an older self-hosted gm.json keeps working

## 1.9.1 - 2026-11-01

The backup reminder no longer nags.

- A backup imported into a browser that never exported, e.g. after Safari deleted the site's
  data, no longer lights the Backup dot or asks to export changes "6+ days old": what came
  from a file is backed up. Changes made after the import still count
- The reminder to export ("Some changes are 6+ days old") has an OK button. Dismissed, it
  comes back only for changes made after that; the dot on Backup stays until you export


## 1.9 - 2026-11-01

The search knows the game's `+` for evolution families.

- The search finds evolution families as in the game: `+pumpkaboo` or `+pump` shows Pumpkaboo
  and Gourgeist. Game data stored by an older version is fetched again once for this. A
  self-hosted gm.json needs a new build (tools/build-gm.sh); until then `+` finds one species
- While typing a backup file name, the example below the field no longer jumps back to the
  saved name for a moment when an export or import finishes


## 1.8 - 2026-10-30

Backups can be saved under a name you choose.

- Settings → "Backup file name" sets the name of the exported file (`{date}` for the date), so
  "Save to Files" can save over the same file each time, e.g. one file per game account. Empty
  keeps the dated default; a backup brings the name back like the "Name to copy" pattern.


## 1.7 - 2026-10-27

A Pokémon seen only without the appraisal no longer pretends to know its IVs.

- A Pokémon without a screenshot of the appraisal shows "IV ?" and a score whose ± spans every
  IV set that fits its CP and HP, instead of the highest one as if it were known. Picking its IVs
  in the editor narrows it to one score.


## 1.6 - 2026-10-27

Each row shows its place by score, so the top ten need no counting.

- Each row starts with the Pokémon's place by score among the Pokémon shown (with a search,
  among those it finds), whatever the list is sorted by; on phones it stands before "ok". The
  top ten are tinted
- Select mode keeps the find and copy buttons (dimmed), so the list no longer jumps when it ends
- Closing a Pokémon's details with Cancel no longer leaves a green outline on its row; after
  the keyboard (Escape, Enter on Save), its row has the keyboard focus again, after Save too

## 1.5 - 2026-10-26

A backup brings back the "Name to copy" pattern too.

- A backup holds the "Name to copy" pattern too, and importing it brings the pattern back
  (unless the one in the browser was set more recently)


## 1.4 - 2026-10-26

A preview for links to the page.

- A link to the page shows a preview picture and title in chats and on Reddit


## 1.3.3 - 2026-10-24

Fixes: a score entered by hand counts, and nicknames with a half level fit the game.

- A score entered as "Score in game" counts instead of the computed one: the copied nickname
  uses it, the list is sorted by it, and a score search finds it; the row shows it, with the
  computed score below
- A half level in the copied nickname is its whole level circled plus ½ (XX990⁴⁰❽②½), no longer
  digits (XX990⁴⁰❽2.5), which made some nicknames longer than the game's 12 characters


## 1.3.2 - 2026-10-23

Fixes: CPs and HPs read better, more screenshots merge, two buttons look right.

- A CP whose first digit ran into the small "CP" in front of it is read whole, and an HP whose
  label was read as a digit ("60 / 60 HP" as 601) no longer keeps a Pokémon's two screenshots
  apart
- A CP read exactly as one the IVs and HP allow is taken, even when another possible CP looks
  like one of the reads too
- On 16:9 screens, a Pokémon whose CP is hidden behind it on both screenshots is merged when
  the screenshot without its species shows type labels and a size that fit it, and the same
  nickname
- The sort button is as tall as the search field in older Safari (iOS 16), where it was half
  as tall
- The settings button is tinted green while the settings are open, like the sort button while
  the list is not sorted by score


## 1.3.1 - 2026-10-23

Screenshots from other players' phones read better (tested on screenshots posted to Reddit).

- Screenshots cut off at the top (the status bar cropped away): the CP and the name are read
  again, found from where the card is
- Tags under the HP line: height and weight are read one row lower, where the tags pushed them;
  before, they stayed empty
- Phones that lay the card out a little lower (some Android phones), or the card scrolled up a
  little: name and catch-year pill are read where they are
- A lucky Pokémon is told by the "LUCKY POKÉMON" line, not by where the HP bar sits; and the
  appraisal no longer counts as covering height and weight on phones where it sits a little
  higher
- A height or weight read as a whole number on a screenshot with the appraisal ("1 m") is
  marked to check: most often the trainer hides the rest of it (2.01 m)
- Appraisal bars in recompressed screenshots: a bar with a broken row counted as two bars, and
  the IVs came from the wrong three (15/14/15 read as 14/14/15)


## 1.3 - 2026-10-22

- iPad screenshots are read: the game lays out the card there as on a 16:9 phone, centred on
  the wider screen, and the page now reads it in that column. Before, most iPad screenshots
  were skipped as if taken mid-swipe, and height and weight stayed empty. Other screens wider
  than a 16:9 phone (tablets, unfolded foldables) are read the same way; only the iPad is
  tested so far
- Screenshots taken mid-swipe, between two Pokémon, are no longer looked for and skipped: the
  check misjudged screenshots of other screen shapes, and such a screenshot is rare
- Fewer banners to dismiss after adding screenshots: none for screenshots merged into Pokémon
  already in the list, and the time it took moved to a line under the footer
- A Pokémon with forms of equal HP (Dialga and Origin Dialga) gets the form whose CP was read
  exactly, instead of one whose CP only looks like a misread; before, the page took the first
  form and asked to check it


## 1.2.1 - 2026-10-22

Nothing changes in how the page works: new pictures in the README and two tidy-ups in the code.

- The README opens with a picture of the list, light and dark, filled with made-up Pokémon;
  the drawing of which screenshots to take moved to docs/help.png (was docs/screenshot.png)
  and shows today's buttons. tools/readme-picture.mjs draws both from the page itself
- Code no longer used since 1.2 removed from the screenshot reader in its own worker


## 1.2 - 2026-10-22

Screenshots are read sooner, with the same readings, and the footer says which version is
running. Nothing to do for self-hosters; returning visitors download the text recognition's
language model (about 3 MB) once more.

- Screenshots are read sooner: the text recognition starts while the page is idle and while
  the file picker is open, each screenshot is decoded while the one before is being read, and
  the close-ups go to the engine as plain pixels rather than as PNG images. In Chrome, Edge and
  other Chromium browsers decoding and the work on the pixels leave the page's main thread
  altogether, so more of the computer's cores are put to use. After a batch, a note says how
  many screenshots were read and how long it took. Readings are the same as before
- Reading the whole screenshot no longer has the text recognition try each unsure line a
  second time inverted (for light text on dark), which the card doesn't have: about 5-10 %
  quicker per screenshot
- Long lists are quicker again: species names are looked up once per name rather than for
  every row each time screenshots come in, and in a window just too narrow for the table,
  sorting 1000 Pokémon takes about a third less time
- The text recognition's language model is stored under a name of the site's own, which
  includes the model's version: a newer model reaches returning visitors, and the copy stored
  under the old name is deleted
- The footer names what is running: the version when the files are exactly a release, otherwise
  the branch and the commit, linking to it. git fills these in when it packs the files
  (`git archive`, as the public copy and a tarball of a commit are made); a plain git checkout
  keeps showing the last release's number
- A picture of more than 40 megapixels is refused by the size in its PNG or JPEG header, before
  it is decoded, instead of after: it no longer takes the tab's memory first
- Importing a backup keeps a Pokémon's thumbnail only when it is a JPEG image, which is all the
  page has ever stored: an image of another kind labelled as JPEG is dropped
- Game data whose "was caught" line repeats a placeholder, has more of them than the line's
  own, or is over 200 characters long no longer freezes the page: that variant of the line is
  left out. The game's own texts are not affected


## 1.1 - 2026-10-22

Quicker with long lists, and harder to upset with an edited backup. Nothing stops working;
self-hosters with nginx or the weekly game data job should copy contrib/ again (see below).

- The list is quicker with hundreds of Pokémon, above all on phones: sorting, searching, a tap
  in select mode and saving in the editor draw again only the rows that changed, and cards
  off screen are left until scrolled to. Adding screenshots to a long list keeps the page
  more responsive while they are read. The nickname template in Settings is taken once typing
  pauses or the field is left, rather than at every keystroke
- All search terms are explained at the top of the help (the ? button), and the search field's
  placeholder names a few. The hint under the field is gone: shown while the field had focus,
  it pushed the list down, so on a computer the first click on a row after a search missed it
- A stored Pokémon the page can't score (from an edited backup or an older version) is marked
  to check and can be corrected or deleted; it used to stop the whole list from showing
- A backup with sizes a heavy species can't have no longer holds up the page: putting back
  hidden digits used to try every hundredth up to the species' heaviest, a third of a million
  tries per row, on every visit. The values it finds are the same
- Backups: a species that isn't one of the game data's is dropped when importing, and times in
  the future count as now. An import that fails says so instead of doing nothing
- The text recognition engine runs under the page's Content-Security-Policy too, so it can load
  nothing but the site's own files; no worker may start from a file of the site
- Copying in browsers without the newer clipboard interface no longer shows the hidden text
  field for a moment
- A nickname placeholder such as `{constructor}` stays as typed, like any other unknown one
- Self-hosted sites: when config.json's "gm" points to another gm.json, the page loads it at
  once; it used to keep the previous file's data for up to "gmCheckDays", shown under the new
  name
- Self-hosters with nginx: the example sends the page's whole policy as a header and refuses
  dot files in every folder, not only at the top; the weekly game data job may use 1 GB of
  memory at most. Copy contrib/nginx and contrib/systemd into your configuration again
- Self-hosters publishing with the Pages workflow: it publishes only a release's tag that is on
  main's own line of commits, never a pre-release; to publish a release again, pick its tag
  under "Use workflow from" (the field for a tag is gone). It refuses a site holding symbolic
  links and checks the vendored files itself
- Development: `npm run serve` answers only this computer; `tools/vendor.sh --check` refuses
  symbolic links


## 1.0.1 - 2026-10-21

A small fix to the footer; nothing to do for self-hosters.

- The legal notice link (on sites that set one) sits in the footer's text, after the version,
  instead of on a line of its own


## 1.0 - 2026-10-21

The first release.

- Showcase points for size showcases from Pokémon GO screenshots, with a ± range for the game's
  rounding; XXL from the height; an XXS mode for showcases of the smallest, should the game run
  them
- Reads species, CP, HP, height, weight, types and catch date, and the IVs from the appraisal
  bars; English game text, iPhone screenshots of 19.5:9 and 16:9 screens tested
- Several screenshots of one Pokémon merge into one row, so a quick swipe through the storage
  works; a screenshot taken mid-swipe is skipped
- A list to sort (score, newest, CP, Pokédex, name, IVs, catch date) and search with the game's
  own terms; every value can be edited
- One tap copies a nickname built from a template (XX1063¹⁸⓿㉚), another a search that finds the
  Pokémon in the game's storage
- Everything runs in the browser and nothing is uploaded; the list stays on the device, and a
  backup file moves it to another one
- Game data loaded by the browser from PokeMiners, or built on a server with tools/build-gm.sh
- Any static host: docs/INSTALL.md for nginx and systemd; each release is published to GitHub
  Pages; an optional legal notice link in the footer
