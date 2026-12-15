# Working on the Reference Model Explorer

It lives at **resources.mismo.org/reference-model/**, behind the shared resources.mismo.org sign-in (People & Access key
`reference-model`). Owner: Jonna Critchley. Read this file first, then the **Help** page in the tool (`HELP` and
`renderHelp` in `rm.js`), which must be updated with every change people would notice.

## What Is Where

| File | What it is |
| --- | --- |
| `index.src.html` | The shell (sign-in gate, masthead, left menu) and every page's markup. **Edit this, not `index.html`.** |
| `rm.js` | Everything the pages do: reading the model, the Explorer map, Find, How It Reads, Releases, What 3.6.4 Adds, the package, Built on It, Proposals (saving), System Health, Help. |
| `rm.css` | The Explorer's styles, all under `#app`. |
| `shell.css` | The masthead, left menu and theme tokens, copied from Huddle (the Scheduler's / Team HQ's / Summit HQ's) so it reads as a sibling. |
| `rail.js` | The left menu, its search and the theme button (Huddle's, with this tool's page list and search). |
| `preview-model.json` | A small **made-up** slice of the model's structure with every definition replaced, for the preview and the checks. Never the real model. |
| `build.py` | Builds `index.html` (version stamp and `?v=`). Run after every change. |
| `tests/run.js` | The checks (`npm test`). |
| `.github/workflows/checks.yml` | Runs the checks on every upload and publishes the site only if they pass. |
| `DATA-INVENTORY.md` | The personal data it holds. |
| `CHANGELOG.md` | One line per change people would notice. |

This repository is public: no model data, keys or records ever go in it.

## Where the Data Lives

All in the **private** repository `GitMISMO/reference-model-data`, through the save relay, project key
`reference-model` (entry in `GitMISMO.github.io/_internal/projects.json`: `readable` `model/`, `writable` `data/`).

| File | Written by | Shape |
| --- | --- | --- |
| `model/model-index.json` `{built, parts}` and `model/model-<n>.json` `{built, part, of, text}` (each under 800 KB; the texts joined are the model's JSON; read with `GET /reference-model/file/...`, base64; split Dec 15, 2026, when the one 2.5 MB `model.json` was over the 1 MB storage line. `model/model.json` is read only when there is no index) | Only that repository's **Rebuild Model** job (never the page; it isn't writable through the relay) | The model: `v` (release names), `names`, `nc` (how many are containers), `mask` (a bit per release), `kids` (links in schema order, each with its release bits), `alias`, `def`, `dt`, `enums`, `att`, `xc` (places it appears), `chc` (either/or choices), `dv` (older releases' own wording: release → {item: text}, only where it differs from the newest; `lastWording` shows it for retired items), `ldd` (dictionary tab counts), `check` (the schema check results shown on What's in the Package, with `olderReleases`: each earlier release's source file, counts and how it compares with its own schema), `built` |
| `data/proposals.json` | This page (`PUT /reference-model/data/proposals`) | `{docs:{<id>:{kind:'new'|'rev', target, name, container, dtype, definition, values:[{v, gone, orig}], workgroup, forWhom, reason, status, archived, createdBy, createdByName, createdAt, updatedAt, updatedBy, updatedByName, checksPassed, checksToReview, log}}}` |
| `data/errors.json` | This page (`noteError`) | `{errors:{<key>:{message, where, count, first, last}}}`: no names; 7 days, 40 kinds |

**Saving never loses work.** A proposal being saved is kept in the browser (`tools:reference-model:unsaved:<email>`)
until the relay has it, and sent again on the next visit. Each save reads the file as it is now and lays this one
proposal over it, so someone else's proposal saved meanwhile is kept. **Withdraw** sets a proposal aside
(`archived:true`) and **Bring It Back** restores it; nothing is deleted. The author and the people in `ADMINS` (Jonna and
Vanessa) can edit or withdraw a proposal; everyone with Edit access can propose.

**How often it reads:** the model once when the page opens; proposals when Proposals opens and every 15 minutes while
it's showing. A rate-limit answer from the relay pauses every call for 5 minutes (or its reset time); a save waits and
goes again by itself, with a calm "Kept here; saves at …" line.

## Releases and the Model

The model is built from MISMO's own files by `tools/build_model.py` in reference-model-data: the data dictionary
(definitions, data types), the version comparison report (which of every release from 3.0 each item and link is in)
and the XML schema (order, either/or choices). It then checks the model against the schema (every link, definition,
data type and allowed value) and validates every data point's XML example; a mismatch fails the job, so the Failure
Watcher sees it and the old model stays. **To add a release** (an older one for its own wording, or a new one),
put its files in `sources/<version>/` of reference-model-data. The Rebuild Model job runs by itself on that upload.

## New Releases

Nothing in the page names a release. `sources/releases.json` in reference-model-data says where each release stands
(`published` with its date, or `comment` with its comment end date; a release not listed counts as published), the
Rebuild Model job copies it into model.json as `rel`, and `relSetup()` works out the newest release (`DRF`, `NL`), the
current published one (`CUR`, `CL`), what "new" is compared with (`PREV`), and fills every label, the menu's
"What <release> Adds", the version row, the dates and the comment-period warning. **When a draft goes final:** change its
status to published with the date. **When a new draft comes:** add its folder of files (dictionary, comparison report,
schema zip) and a `comment` line. System Health says when a comment period has ended and the status hasn't changed.
The release notes on Releases (`RN`) and the package description on What's in the Package (`LAY`) are hand-written per
release; a release without notes shows its counts only.

## How It Connects

Every connection is in the **MISMO Connections Map**. This tool's rows: it reads the model (`model/model-index.json` and its parts) and reads and saves
`data/proposals.json` through the relay; the Rebuild Model job turns MISMO's release files into the model; Team HQ reads
`/reference-model/`'s title, description, theme color, figure boxes for its tile. It sends nothing: no emails. Access:
**Reference Model Explorer** in People & Access. **Staff only** (Jonna, Dec 12, 2026): administrators have it automatically, staff are added by name, and the page itself refuses anyone without a @mismo.org or @mba.org address (`isStaff`), even if they're given access by mistake.

## Building, Checking, Publishing

1. Change the sources. 2. `python3 build.py`. 3. `npm test` (eighteen checks). 4. Add a line to `CHANGELOG.md`.
5. Upload to `main`: **Reference Model Checks and Publish** publishes the site only if every check passes.

**Before uploading, download the current copy from GitHub and change that.** Opened anywhere other than
resources.mismo.org, or with `?preview=1`, it runs as a preview on `preview-model.json` and saves nothing.

## Design Rules (Jonna's)

MISMO brand, light and dark checked; IBM Plex Sans, never monospace; squared-off buttons, tags and chips (the checks
allow at most 12px); no big empty areas; pages lead with figure boxes; each section is its own page in the left menu;
a proposal opens in the wide right-hand panel with an Expand control; explicit Save; Chicago title case; plain
language. Browser tab icon: the one shared mismo.org icon line. Back button: the shared `/assets/back.js`; the proposal
panel and the Withdraw dialog are registered with `MismoBack.layer`. Background problems show only on System Health,
never as a pop-up.

## Decisions

- Dec 12, 2026: staff only while Jonna checks it (Jonna: "make sure only staff has access to it, i'm not sure this is done or accurate yet"; no "still being checked" band on the page).

- Dec 12, 2026: Jonna asked for a visual of the Reference Model "easy for someone with little knowledge", built from
  the 3.6.4 package (data dictionary, schema, comparison report), fully verified, with a version picker for every
  release and a Proposals space ("let me think about the work request thing, for now, let's just add a proposed space").
- Dec 12, 2026: 3.6.4 is a draft in comment until Jan 4, 2027 and its schema is for MISMO members and workgroup
  participants only, so the model stays in the private repository behind the sign-in.
- Dec 12, 2026: moved from the claude.ai preview to resources.mismo.org with its own repositories (Jonna: "let's get
  this on the repos private data, etc how we setup, put it behind the sign in access").
