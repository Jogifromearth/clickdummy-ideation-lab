# Customer Problem Validation — build notes

Rebuild of the Start-up profile method previously called **Real customer opinion**.

---

## Read this first: the medium conflict

The brief is written for an application codebase — `lib/integrations/icanpreneur.ts`, a
route segment, seed data, `ScoreMeter` / `ActionBar` / `Overlay` / `StatusPill` /
`CategoryRow` components, a `MethodRun` record on the project, an export.

**This repository is not that application.** It is a single self-contained clickdummy,
`index.html` (~15.6k lines): 72 static frames authored as `<template data-screen="…">`
blocks of inline-styled HTML, plus one `DATA` object that drives a viewer shell
(frame order, per-frame metadata, sections, click hotspots and notes). There are no
routes, no components, no `/public`, no seed files, no test runner.

So every instruction was honoured **in the medium that exists**:

| Brief asks for | Built here as |
| --- | --- |
| Route segment `customer-problem-validation` | Frame ids `P2.1`–`P2.8` + section `CPV`, addressable as `#P2.4` |
| `lib/integrations/icanpreneur.ts` + typed interface | `Icanpreneur` module in the script block, one seam, marked with `cpv:module` sentinels |
| Local mock + seeded interviews | `Icanpreneur.fetchInterviews('farmlink')` — 9 seeded transcripts with participant metadata and timestamps |
| Dev-only control for interview count | `?dev=1` adds an interview-count control to the viewer bar; it drives the tile state and jumps to the matching frame |
| Components (`ScoreMeter`, `ActionBar`, …) | The same markup, copied from the frames that already establish each pattern (see *Reuse* below) |
| `MethodRun` / `Interview` / `Pain` / `ProblemMatch` | Real typed-by-JSDoc records in the `CPV` module, not just rendered strings |
| Tests | `tests/cpv.test.mjs`, run with `node --test tests/cpv.test.mjs` — it lifts the `cpv:module` block out of `index.html` and exercises it. 26 tests, all passing |
| Export includes the validated pains | Venture-Formation Package card on the profile lists them |

Nothing was scaffolded into a framework the repo does not use. If this method is later
ported to the real app, the `CPV` module is the piece that transfers unchanged; the
frames are the spec for it.

The method's frames are not hand-written state. Interview counts, the ranked pains, the
match arithmetic, the reasoning line and the transcripts are all filled in from `CPV` at
render time through `data-cpv` slots, so the numbers on screen are the numbers the module
computes — change the seed or the scorer and the screens follow. That is also what makes
the dev interview-count control real rather than decorative.

---

## Scope kept

- **Step 3 · Customer Opinion is untouched.** No frame under `S3.*`, no `S3` flow rule
  and no `S3` metadata was edited. The two AI personas, usefulness, willingness to pay
  and the persona chat are exactly as they were.
- What changed is the profile asset only: its tile, its detail, its entry in the method
  library, its package/export line, and the frames the method itself runs in.

---

## Rename

`Real customer opinion` → **`Customer Problem Validation`**

Searched for `real-customer-opinion`, `realCustomerOpinion` and `Real customer opinion`.
Only the display string existed — a single-file clickdummy carries no slugs or
identifiers, so there was no kebab-case or camelCase occurrence to change. Every
occurrence of the display string was replaced (profile tile in `P1.1` and `P1.3`, method
library in `P1.2`, the viewer note on the profile's *Continue* hotspot).

The **human-based badge stays** and is now visually distinct from the AI-based badge:
AI-based keeps the neutral grey pill (`#F4F4F1` / `#C8C8C1`), human-based gets the blue
pill (`#F1F6FE` / `#C8DAF7` / `#2B4A85`) with a person glyph. No new colours — both are
palette tokens already in use elsewhere in the file.

---

## The state machine

One method run per project (`MethodRun`, not `StepRun` — it sits outside the six-step
sequence, and carries `score`, `threshold` and `ideaVersion` the way a `StepRun` does).

```
                    ┌──────────┐
                    │  locked  │  six steps not all complete
                    └────┬─────┘
       all six steps complete │
                    ┌────▼─────┐
                    │available │  no run yet, 0 interviews
                    └────┬─────┘
                   Start │
                    ┌────▼──────────┐
                    │ briefing      │ ── Continue to Icanpreneur ──► (new tab)
                    │ (in_progress) │ ◄─ founder returns, count refetched
                    └────┬──────────┘
        interviews ≥ 5, Continue │            Continue is disabled below 5
                    ┌────▼─────┐
                    │ scoring  │  rank pains → match against problem statement
                    └────┬─────┘
                    ┌────▼─────┐        Re-run (same interviews)
                    │ results  │◄──────────────────────┐
                    └────┬─────┘                       │
             edit statement │                          │
                    ┌────▼──────────┐                  │
                    │ impact review │ ← shows what the edit invalidates
                    └────┬──────────┘                  │
              confirm save │                           │
                    ┌────▼──────────────────────┐      │
                    │ write-back: step 1 gets   │──────┘
                    │ the new statement,        │  re-scored against the
                    │ idea version +1,          │  same interview data
                    │ downstream results stale  │
                    └───────────────────────────┘
```

`complete` is `results` with a run present; it is `passed` at `score ≥ 7` and `failed`
below. A failed run is still complete — it is not a blocked state, it is a finding.

### Availability rule

```
canStart = ideationLabSteps.every(s => s.status === 'complete')
```

The tile renders in the Assets grid from the very start; it is not startable until all
six steps are complete. Three reasons, all live at once, and the locked copy says all
three: it needs the step 1 problem statement as the thing to match against, it costs
the founder real hours, and its findings can invalidate everything upstream.

### Tile states

| State | Tile shows |
| --- | --- |
| `locked` | Title, human-based badge, one line on what it does, why it is locked. No action. |
| `available` | The same, plus **Start** — the `+ Start` pattern the other unstarted methods already use |
| `in_progress` | `n of 5 interviews conducted` with the progress element, plus **Continue** |
| `complete` | Score out of 10 with the pass/fail treatment used on every step result, opens the results |

### The five-interview gate

`MIN_INTERVIEWS = 5`, stored once in the `CPV` module and read everywhere (gate, tile
copy, progress element, tooltip). Below five, *Continue* is disabled and carries a
tooltip explaining why. In the product that tooltip opens on **hover and on focus**; in
`P2.2` it is drawn open, because a static frame has no hover state and the point of the
frame is to show what it says. The count comes from `Icanpreneur.fetchInterviews`, never
from user input — there is no field anywhere that lets a founder type it.

---

## Scoring

The method score has exactly one component. There is no weighted blend.

1. Rank every pain from the interviews by `frequency × severity`.
2. Find the pain that most closely matches the founder's current problem statement.
3. Score that match 1–10. **That match score is the method score.**
4. Threshold is 7.

The arithmetic is shown on screen the way the step results show theirs: which pain was
matched, what the match scored, what is required, and why the score is what it is.

**The method is passed by editing the problem statement, not by arguing with the pains.**
Every other result screen in this product offers a chat to push back on the analysis;
this one does not, and the failed-state copy says so in as many words. The interviews
are evidence. If the closest pain scores below 7, the founder rewrites the statement to
describe what customers actually said, and the match is scored again against the same
interviews.

Re-scoring never requires new interviews. New interviews happen only if the founder
chooses to conduct them.

---

## The write-back and the staleness cascade

Editing the problem statement here writes back to the **step 1** problem statement and
creates a new idea version. There is deliberately no second, divergent statement — the
method edits the one the Lab already owns.

Built to be loud rather than silent:

1. **Before the edit is saved** an impact review (`P2.6`) lists exactly what it
   invalidates: which assets, which scores, and that the Venture-Formation Package no
   longer matches. Save is the confirming action in that dialog, not in the editor.
2. **After saving**, the profile (`P1.4`) shows every stale asset with its old score
   struck through and a **Re-run** on each, plus a re-run-all.
3. The package and the generated pitch deck are marked **out of date** until the
   affected steps have been re-run.

For the FarmLink demo the cascade is steps 1–5 plus package and deck. Step 6 · Expert
Opinion is deliberately **not** stale: it scores the founding team, not the problem.
That distinction is in the module (`STALE_ON_PROBLEM_CHANGE`), not hardcoded in copy.

---

## Evidence weighting

Pains carried by a real interview are the strongest evidence tier — `said by a real
person`, above `public source`, above `assumption`. `CPV.evidenceUplift()` lifts a
score that was capped by assumptions, which is why re-running Problem–Solution Fit
after the write-back lands at **9/10** where the assumption-only run was capped at 8.
The profile says why, on the re-run row.

---

## Icanpreneur integration

There is no API yet. The whole integration sits behind one seam:

```js
Icanpreneur.fetchInterviews(projectId) -> Promise<Interview[]>
// Interview: { projectId, externalId, conductedAt, participantLabel, transcript, source }
```

A local mock with nine seeded FarmLink interviews sits behind that interface, plus
`Icanpreneur.__setInterviewCount(n)` — the dev-only control, reachable in the UI with
`?dev=1`, which drives all four tile states and both result states.

### What the real integration still needs

- **Authentication.** OAuth or an API key per founder — Icanpreneur is a separate
  product with its own accounts. The mock has no concept of a signed-in Icanpreneur user.
- **Project mapping.** A Venture Launchpad project has to resolve to an Icanpreneur
  project id. Nothing today establishes that link; the mock assumes `projectId` maps
  one-to-one, which will not survive first contact.
- **Interviews conducted for a different project.** The real failure mode. If a founder
  runs interviews under another Icanpreneur project — an earlier idea, a different
  segment — the fetch will happily return them and the method will score a problem
  statement against the wrong customers. Needs an explicit reconciliation step: show
  which Icanpreneur project the interviews came from, and make the founder confirm the
  mapping before any pain is extracted.
- **Freshness and re-fetch.** Interviews conducted after a run should invalidate the
  ranking, not silently sit unused.
- **Partial and unusable transcripts.** No transcript, wrong language, two-minute
  conversation. The mock has none; the gate counts interviews, not usable ones.

---

## Reuse — what was copied, not restyled

| Pattern | Taken from |
| --- | --- |
| Overlay (dimmed profile behind, ✕ top right, centred white panel) | `P1.2` |
| ScoreMeter (big score, `/ 10`, threshold bar with the marker at 70%) | `S1.10` |
| StatusPill (`✕ Failed`, `✓ Passed`) | `S1.10` / `S1.11` |
| ActionBar (sticky 72px bar, tertiary / secondary / primary, dashed disabled) | `S1.10` |
| Expandable CategoryRow | `S1.10a` |
| Score arithmetic block | `S1.10` "How this score is calculated" |
| Tile, badge, `+ Start` | the existing Assets grid in `P1.1` |

No new colours, type sizes, radii or spacing steps were introduced.

---

## The one viewer change

`applyRule` previously treated `to` and `scrollTo` as alternatives. A rule may now carry
both: it navigates, then scrolls the named section into view. That is what lets ✕ and
*Save and exit* return the founder to the profile **at the Assets grid** — the brief's
"same scroll position" — instead of the top of the page. No existing rule sets both, so
nothing else changes behaviour.

## Frames

| Id | Frame |
| --- | --- |
| `P1.1` | Profile — tile now reads *Customer Problem Validation*, complete at 4/10 with the fail treatment |
| `P1.2` | Method library — renamed entry, description rewritten to the new job |
| `P1.3` | Pitch-deck menu — same renamed tile |
| `P1.4` | **new** Profile after the write-back — stale assets, package and deck out of date |
| `P2.1` | **new** The four tile states, side by side |
| `P2.2` | **new** Briefing, before enough interviews (0 conducted, Continue disabled, tooltip shown) |
| `P2.3` | **new** Briefing, after returning with enough (9 of 5, Continue primary) |
| `P2.4` | **new** Results, failed at 4/10 — statement, ranked pains, one row expanded |
| `P2.5` | **new** Results with the problem statement in edit |
| `P2.6` | **new** Impact review — what this edit invalidates |
| `P2.7` | **new** Results, re-scored 8/10 passed against the same interviews |
| `P2.8` | **new** View the data — raw transcripts with each extracted pain marked in place |

`P2.1` is a state-inventory frame rather than a product screen. A clickdummy shows one
state per frame, and the brief specifies four tile states that cannot otherwise all be
seen; it is labelled as such in the frame index.

---

## Wireframes — conflicts, and how they were resolved

The brief wins where they disagree, as instructed. What differed:

1. **Frame 1 is a full page, not an overlay.** It has the app sidebar and a `‹ back`
   control. Frames 2 and 3 are overlays with a ✕. The brief says overlay, profile
   dimmed behind, ✕ top right, returns to the same scroll position. **Built as an
   overlay throughout**, and `‹ back` is gone — with a ✕ and *Save and exit* there is
   nothing for it to do.
2. **Frame 1's action bar has one primary *Continue*.** The brief specifies three
   controls: *Save and exit* (tertiary), *Continue to Icanpreneur* (primary),
   *Continue* (disabled, with the five-interview tooltip). The blue annotation arrow
   under frame 1 relabels that button *Continue to Icanpreneur*, which agrees with the
   brief. **Built to the brief.**
3. **Frame 2's progress element is drawn part-filled, with ticks at 1 and 5** — which
   reads as *fewer* than five conducted, though the brief calls frame 2 the state after
   returning with enough. Treated as indicative. **Rule adopted:** the progress element
   renders whenever `count > 0`; at zero the briefing has no progress element, which is
   what frame 1 shows. `P2.2` is the zero state, `P2.3` is 9 of 5.
4. **Frame 3 shows no pass/fail pill, no threshold, no *Save and exit*, no *Re-run*** —
   only the score, the statement, Top pains and *View the Data*. The brief specifies all
   of them and says to reuse the flow steps' outcome skeleton. **Built to the brief**;
   the wireframe's layout (score left, statement right of a divider, pains below,
   data at the bottom) is kept exactly.
5. **Nothing in the wireframes covers** the four tile states, the impact review before
   saving, the stale profile afterwards, or the *View the data* screen's contents. Taken
   from the brief and from existing patterns in the file.

### Unresolved

- Frame 3's small dark mark to the right of the divider, above the statement lines,
  is illegible. Read as the *Current problem statement* label and built that way.
- Frame 1's two lines under the heading are a description; whether the second line was
  meant as a separate caption cannot be told from the drawing. Built as one paragraph.
- The screenshot of the Icanpreneur tool is a `.heic` in the brief and a crossed box in
  the wireframes. The clickdummy embeds no binaries — built as an inline-SVG placeholder
  frame captioned as the tool screenshot, which is the `/public` placeholder equivalent
  here.

---

## What was deleted

- The old tile copy `Four of nine interviews done — usefulness is holding, pricing is
  not.` Usefulness and pricing are step 3's job, and willingness to pay cannot be
  established by asking; that sentence was the duplication this rebuild removes.
- The method library description `Interview guide, transcripts and a synthesis from
  real people.` — a synthesis of opinions, not a problem check.
- The viewer note `Real customer opinion is at 4/10 — continuing opens the method where
  it stopped.`, replaced by one that opens the rebuilt method.
- The `rebuilt` note's claim that *nothing asks the user to recruit real customers*,
  which stopped being true with this method.
- In `P1.4` only: the duplicated *Financial plan* placeholder tile that appears twice in
  `P1.1`'s Assets grid. The "after" profile carries *Financial plan*, *Problem analysis*
  and *Competitor teardown* instead. `P1.1` was left exactly as it was — that duplicate
  is not this brief's to fix.

Nothing else was removed. No step frame, flow rule or hotspot outside the profile
method was touched.

---

## Verification

- `node --test tests/cpv.test.mjs` — 26 tests, all passing: ranking, match scoring, the
  five-interview gate, the availability rule and the four tile states, the write-back and
  its cascade, evidence weighting, and that every seeded quote is verbatim in the
  transcript it cites.
- Every frame rendered in Chromium at 1728×1117: no page errors, no layout overflow.
- The whole path click-walked through the viewer's own hotspots:
  `P1.1 → P2.4 → P2.5 → P2.6 → P2.7 → P2.8 → P2.4`, plus
  `P1.2 → P2.2 → P2.3 → P2.4`, and both exits (`P2.4 → P1.1`, `P2.7 → P1.4`).
- The dev control (`index.html?dev=1`) moves the briefing between its two states across
  the gate (0, 2 → `P2.2`; 6, 9 → `P2.3`) and is absent without the flag.
- Diffed against the previous file: the only frames touched are `P1.1`, `P1.2` and `P1.3`
  — and within those, only the tile. Nine frames added, none removed, no `S3.*` frame,
  flow rule or metadata changed.
