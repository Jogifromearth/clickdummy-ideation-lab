/**
 * Customer Problem Validation — tests for the method's logic.
 *
 *   node --test tests/cpv.test.mjs
 *
 * This project is a single-file clickdummy, so there is nothing to import.
 * The module under test is the block between the `cpv:module` sentinels in
 * index.html, which is deliberately free of DOM access; the test lifts that
 * block out and evaluates it. If the sentinels ever go missing, the first
 * test fails loudly rather than the suite silently passing on nothing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

const START = '/* == cpv:module:start';
const END = '/* == cpv:module:end';
const a = html.indexOf(START);
const b = html.indexOf(END);
assert.ok(a > -1 && b > a, 'cpv:module sentinels not found in index.html');

const CPV = new Function(html.slice(a, b) + '; return CPV;')();

const CURRENT = CPV.PROJECT.problemStatement;
const REWRITTEN = CPV.REWRITTEN_STATEMENT;

/* ── ranking ─────────────────────────────────────────────────────────── */

test('pains rank by frequency × severity, heaviest first', () => {
  const ranked = CPV.rankPains(CPV.PAINS);
  assert.equal(ranked.length, CPV.PAINS.length);
  assert.deepEqual(ranked.map(p => p.rank), [1, 2, 3, 4, 5]);
  for (let i = 1; i < ranked.length; i++) {
    assert.ok(ranked[i - 1].weight >= ranked[i].weight,
      `rank ${i} (${ranked[i - 1].weight}) should outweigh rank ${i + 1} (${ranked[i].weight})`);
  }
  assert.equal(ranked[0].id, 'p-order-before-menu');
  assert.equal(ranked[0].weight, 27.6);   // 6 interviews × severity 4.6
});

test('a pain raised less often can still outrank one raised more, on severity', () => {
  const ranked = CPV.rankPains([
    { id: 'rare-but-brutal', frequency: 2, severity: 5, actor: [], moment: [], consequence: [] },
    { id: 'common-but-mild', frequency: 4, severity: 2, actor: [], moment: [], consequence: [] }
  ]);
  assert.equal(ranked[0].id, 'rare-but-brutal');   // 10 beats 8
});

test('ranking does not mutate the seeded pains', () => {
  const before = JSON.stringify(CPV.PAINS);
  CPV.rankPains(CPV.PAINS);
  assert.equal(JSON.stringify(CPV.PAINS), before);
});

test('frequency is derived from the quotes, never asserted on its own', () => {
  CPV.PAINS.forEach(p => {
    assert.equal(p.frequency, p.quotes.length, p.id);
    assert.deepEqual(p.interviewRefs, p.quotes.map(q => q.externalId), p.id);
  });
});

test('every quote is verbatim from the interview it cites', () => {
  const byId = new Map(CPV.Icanpreneur.interviews('farmlink').map(i => [i.externalId, i.transcript]));
  CPV.PAINS.forEach(p => p.quotes.forEach(q => {
    const transcript = byId.get(q.externalId);
    assert.ok(transcript, `${q.externalId} is not an interview in the project`);
    assert.ok(transcript.includes(q.quote),
      `${p.id}: “${q.quote}” is not in ${q.externalId}`);
  }));
});

/* ── match scoring ───────────────────────────────────────────────────── */

test('the founder’s statement matches the price pain, and fails', () => {
  const m = CPV.matchProblem(CURRENT, CPV.PAINS);
  assert.equal(m.painId, 'p-price-on-invoice');
  assert.equal(m.score, 4);
  assert.equal(m.passed, false);
  assert.ok(m.score < CPV.THRESHOLD);
});

test('rewriting it to the heaviest pain passes', () => {
  const m = CPV.matchProblem(REWRITTEN, CPV.PAINS);
  assert.equal(m.painId, 'p-order-before-menu');
  assert.equal(m.score, 8);
  assert.equal(m.passed, true);
});

test('the match score is the whole method score — no other component', () => {
  const m = CPV.matchProblem(CURRENT, CPV.PAINS);
  const best = m.candidates.reduce((a, c) => (c.score > a.score ? c : a), m.candidates[0]);
  assert.equal(m.score, best.score);
});

test('ties go to the heavier pain', () => {
  const m = CPV.matchProblem(REWRITTEN, CPV.PAINS);
  const top = m.candidates.filter(c => c.score === m.score);
  assert.ok(top.length > 1, 'this statement is expected to describe two pains equally well');
  assert.equal(m.rank, Math.min(...top.map(c => c.rank)));
});

test('naming a pain’s moment and consequence scores higher than naming neither', () => {
  const pain = CPV.rankPains(CPV.PAINS)[0];
  const vague = CPV.scoreAgainst('Restaurants have a produce problem.', pain);
  const exact = CPV.scoreAgainst(
    'Restaurant owners order before the menu is fixed, so they over-order and bin the difference.', pain);
  assert.ok(exact > vague, `${exact} should beat ${vague}`);
});

test('a statement that folds several pains together loses precision', () => {
  const pain = CPV.rankPains(CPV.PAINS)[0];
  const focused = CPV.scoreAgainst(
    'Restaurant owners order before the menu is fixed, so they over-order and bin the difference.', pain);
  const scattered = CPV.scoreAgainst(
    'Restaurant owners order before the menu is fixed, so they over-order and bin the difference, ' +
    'and they only find out what it cost when the invoice arrives, and the crate arrives mid-prep unusable.', pain);
  assert.ok(scattered < focused, `${scattered} should be under ${focused}`);
});

test('scores stay inside 1–10', () => {
  ['', 'Nothing to do with food at all.', CURRENT, REWRITTEN].forEach(s =>
    CPV.PAINS.forEach(p => {
      const v = CPV.scoreAgainst(s, p);
      assert.ok(v >= 1 && v <= 10, `${v} out of range for “${s.slice(0, 24)}”`);
    }));
});

/* ── the five-interview gate ─────────────────────────────────────────── */

test('results need five interviews', () => {
  assert.equal(CPV.MIN_INTERVIEWS, 5);
  [0, 1, 4].forEach(n => assert.equal(CPV.canProduceResults(n), false, `${n} should not pass the gate`));
  [5, 6, 9].forEach(n => assert.equal(CPV.canProduceResults(n), true, `${n} should pass the gate`));
});

test('the interview count comes from the integration, and the dev override is bounded', () => {
  const all = CPV.Icanpreneur.interviews('farmlink');
  assert.equal(all.length, CPV.Icanpreneur.__max);
  CPV.Icanpreneur.__setInterviewCount(3);
  assert.equal(CPV.Icanpreneur.interviews('farmlink').length, 3);
  CPV.Icanpreneur.__setInterviewCount(999);
  assert.equal(CPV.Icanpreneur.interviews('farmlink').length, CPV.Icanpreneur.__max);
  CPV.Icanpreneur.__setInterviewCount(-4);
  assert.equal(CPV.Icanpreneur.interviews('farmlink').length, 0);
  CPV.Icanpreneur.__setInterviewCount(null);
  assert.equal(CPV.Icanpreneur.interviews('farmlink').length, CPV.Icanpreneur.__max);
});

test('another project gets no interviews', () => {
  assert.deepEqual(CPV.Icanpreneur.interviews('shift-handover'), []);
});

test('fetchInterviews resolves to the same records', async () => {
  const fetched = await CPV.Icanpreneur.fetchInterviews('farmlink');
  assert.equal(fetched.length, CPV.Icanpreneur.__max);
  fetched.forEach(i => {
    assert.equal(i.source, 'icanpreneur');
    assert.equal(i.projectId, 'farmlink');
    assert.ok(i.externalId && i.participantLabel && i.transcript);
    assert.ok(!Number.isNaN(Date.parse(i.conductedAt)), i.conductedAt);
  });
});

/* ── availability ────────────────────────────────────────────────────── */

const steps = (...statuses) => statuses.map((status, i) =>
  ({ id: 'S' + (i + 1), title: 'Step ' + (i + 1), status, score: 7 }));
const SIX_DONE = steps('complete', 'complete', 'complete', 'complete', 'complete', 'complete');

test('the method is startable only when all six steps are complete', () => {
  assert.equal(CPV.canStart(SIX_DONE), true);
  assert.equal(CPV.canStart(steps('complete', 'complete', 'complete', 'complete', 'complete', 'in_progress')), false);
  assert.equal(CPV.canStart(steps('complete', 'complete', 'complete', 'complete', 'complete', 'locked')), false);
  assert.equal(CPV.canStart([]), false);
  assert.equal(CPV.canStart(undefined), false);
});

test('the four tile states', () => {
  const half = steps('complete', 'complete', 'complete', 'locked', 'locked', 'locked');
  assert.equal(CPV.tileState({ steps: half, interviewCount: 0 }), 'locked');
  assert.equal(CPV.tileState({ steps: half, interviewCount: 9 }), 'locked',
    'interviews must never unlock a method the Lab has not finished');
  assert.equal(CPV.tileState({ steps: SIX_DONE, interviewCount: 0 }), 'available');
  assert.equal(CPV.tileState({ steps: SIX_DONE, interviewCount: 3 }), 'in_progress');
  assert.equal(CPV.tileState({ steps: SIX_DONE, interviewCount: 9, methodRun: { status: 'complete', score: 4 } }),
    'complete', 'a failed run is still a complete run');
});

/* ── the write-back and its cascade ──────────────────────────────────── */

test('saving a new statement bumps the idea version and staleness cascades', () => {
  const project = { ...CPV.PROJECT, steps: CPV.PROJECT.steps.map(s => ({ ...s })) };
  const out = CPV.writeBackProblemStatement(project, REWRITTEN);
  assert.equal(out.changed, true);
  assert.equal(out.ideaVersion, project.ideaVersion + 1);
  assert.equal(out.problemStatement, REWRITTEN);
  assert.deepEqual(out.stale.map(s => s.id), ['S1', 'S2', 'S3', 'S4', 'S5']);
  assert.deepEqual(out.unaffected, ['S6'], 'step 6 scores the team, not the problem');
  assert.equal(out.packageOutOfDate, true);
});

test('the stale list carries the scores it invalidates', () => {
  const out = CPV.writeBackProblemStatement(CPV.PROJECT, REWRITTEN);
  const fit = out.stale.find(s => s.id === 'S1');
  assert.equal(fit.score, 8);
  assert.equal(fit.title, 'Problem–Solution Fit');
});

test('an unchanged statement invalidates nothing', () => {
  const out = CPV.writeBackProblemStatement(CPV.PROJECT, CURRENT);
  assert.equal(out.changed, false);
  assert.equal(out.ideaVersion, CPV.PROJECT.ideaVersion);
  assert.deepEqual(out.stale, []);
  assert.equal(out.packageOutOfDate, false);
});

test('whitespace alone is not a change', () => {
  const padded = '  ' + CURRENT.replace(/ /g, '  ') + '\n';
  assert.equal(CPV.writeBackProblemStatement(CPV.PROJECT, padded).changed, false);
});

test('steps that never completed are not marked stale', () => {
  const project = { ideaVersion: 1, problemStatement: 'old', steps: steps('complete', 'locked', 'locked', 'locked', 'locked', 'locked') };
  const out = CPV.writeBackProblemStatement(project, 'new');
  assert.deepEqual(out.stale.map(s => s.id), ['S1']);
});

test('re-scoring after the write-back uses the same interviews', () => {
  const before = CPV.Icanpreneur.interviews('farmlink').map(i => i.externalId);
  CPV.writeBackProblemStatement(CPV.PROJECT, REWRITTEN);
  const after = CPV.Icanpreneur.interviews('farmlink').map(i => i.externalId);
  assert.deepEqual(after, before, 'the write-back must not fetch or drop interviews');
  assert.equal(CPV.matchProblem(REWRITTEN, CPV.PAINS).score, 8);
});

/* ── evidence ────────────────────────────────────────────────────────── */

test('a pain carried by interviews is the strongest evidence tier', () => {
  CPV.PAINS.forEach(p => assert.equal(CPV.evidenceTier(p), 'said-by-a-real-person', p.id));
  assert.equal(CPV.evidenceTier({ interviewRefs: [] }), 'assumption');
  assert.equal(CPV.EVIDENCE_TIERS.indexOf('said-by-a-real-person'), CPV.EVIDENCE_TIERS.length - 1);
});

test('real interviews lift a score that assumptions had capped', () => {
  const lifted = CPV.evidenceUplift(8, CPV.PAINS, true);
  assert.equal(lifted.score, 9);
  assert.equal(lifted.uplift, 1);
  assert.equal(CPV.evidenceUplift(8, CPV.PAINS, false).score, 8, 'nothing to lift if the score was not capped');
  assert.equal(CPV.evidenceUplift(8, [], true).score, 8, 'no interviews, no uplift');
  assert.equal(CPV.evidenceUplift(10, CPV.PAINS, true).score, 10, 'never past 10');
});
