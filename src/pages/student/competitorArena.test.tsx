/**
 * Competitor tab controls that the arena restyle has to keep.
 * Rank and journal entry stay. The self-assessment form lives on its own page.
 * This page keeps a link to it. Nothing else is removed.
 *
 * Touched controls:
 * Back. Hold for Home. Home.
 * Belt rank, Open: My rank.
 * Jiu-Jitsu Journal, Today's page, Journal cards.
 * Self-assessment section, Open: self-assessment (the form is on /student/self-assessment).
 * Search competition. It matches division and weight class as separate fields.
 * Tournament name, date, location, Division, Weight class, deadline, link.
 * Division suggestions and Weight class suggestions. Free text still saves.
 * Considering, Entered, Pounds, Kilograms.
 * Target division weight, Add tournament, Save tournament, Cancel tournament edit.
 * Earlier tournaments, goal, goal note, add goal, mark met, remove goal,
 * Edit, Remove, Confirm remove, Keep tournament.
 * A/B/C game techniques, game plan, per-game Saved/Unsaved, Save game A/B/C.
 * Saving one game leaves the other games' unsaved text in place.
 * Leaving the page keeps those drafts. Tournament remove still asks first.
 * Weight: unit, chart, target, weigh-in date/weight/note, Add weigh-in, Remove weigh-in.
 * Results: tracked tournament, name, division, Add result, match, method, bracket, photo, remove.
 * Scouting: template, import, export, search, class, opponent fields, add/edit/remove.
 * Scouting-Opponent Research (same /student/scouting route and hub button):
 * page title, Scouting-Opponent Tracker, {name} area 1–5, strengths, weaknesses,
 * Save notes, Me versus overlay, Do your self-assessment when no check-in exists.
 * Competitor does not host the tracker. Unlock codes are untouched.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { ASSESSMENT_STORAGE_KEY, emptyAssessments, saveAssessment, writeAssessments, type AssessmentScores } from '../../lib/studentAssessment.ts';
import { addTournament, addWeighIn, setCompetitionGame } from '../../lib/studentCompetition.ts';
import { blankStudentReport, loadStudentReport, saveStudentReport } from '../../lib/studentEdition.ts';
import { SCOUTING_STORAGE_KEY, addScoutingCard, loadScouting, saveScouting } from '../../lib/studentScouting.ts';
import { CompetitorPage } from './CompetitorPage.tsx';
import { GAME_DRAFT_STORAGE_KEY, gameSaveState, reconcileGameDrafts } from './StandingGames.tsx';
import { ResultsPage } from './ResultsPage.tsx';
import { ScoutingPage } from './ScoutingPage.tsx';
import { WeightPage } from './WeightPage.tsx';

const dom = new Window({ url: 'http://localhost/student/competitor' });
const view = dom as unknown as Window & typeof globalThis;

function installGlobal(key: string, value: unknown) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, key);
  if (desc && desc.configurable === false && desc.writable !== true) return;
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

installGlobal('window', view);
installGlobal('document', view.document);
installGlobal('localStorage', view.localStorage);
installGlobal('sessionStorage', view.sessionStorage);
installGlobal('HTMLElement', view.HTMLElement);
installGlobal('HTMLInputElement', view.HTMLInputElement);
installGlobal('HTMLTextAreaElement', view.HTMLTextAreaElement);
installGlobal('HTMLButtonElement', view.HTMLButtonElement);
installGlobal('HTMLSelectElement', view.HTMLSelectElement);
installGlobal('Element', view.Element);
installGlobal('Node', view.Node);
installGlobal('DocumentFragment', view.DocumentFragment);
installGlobal('Event', view.Event);
installGlobal('MouseEvent', view.MouseEvent);
installGlobal('KeyboardEvent', view.KeyboardEvent);
installGlobal('InputEvent', view.InputEvent);
installGlobal('FocusEvent', view.FocusEvent);
installGlobal('getComputedStyle', view.getComputedStyle.bind(view));
installGlobal('requestAnimationFrame', view.requestAnimationFrame.bind(view));
installGlobal('cancelAnimationFrame', view.cancelAnimationFrame.bind(view));
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);

function mount(node: ReactNode, initialEntry = '/student/competitor'): { root: Root; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(<MemoryRouter initialEntries={[initialEntry]}>{node}</MemoryRouter>);
  });
  return { root, host };
}

function unmount(mounted: { root: Root; host: HTMLElement }) {
  act(() => mounted.root.unmount());
  mounted.host.remove();
}

function labeled(host: ParentNode, name: string): HTMLElement {
  const found = host.querySelector(`[aria-label="${name}"]`);
  assert.ok(found, name);
  return found as HTMLElement;
}

function control(host: ParentNode, tag: string, name: string): HTMLElement {
  const found = [...host.querySelectorAll(tag)].find((node) => node.textContent?.trim() === name);
  assert.ok(found, name);
  return found as HTMLElement;
}

function precedes(earlier: Element, later: Element) {
  const position = earlier.compareDocumentPosition(later);
  assert.ok(position & Node.DOCUMENT_POSITION_FOLLOWING);
}

test('competitor keeps every control, with rank then journal then a self-assessment link then the work', () => {
  localStorage.clear();
  sessionStorage.clear();
  const mounted = mount(<CompetitorPage />);
  const { host } = mounted;
  const main = host.querySelector('main');
  assert.ok(main?.classList.contains('student--arena'));
  assert.equal(labeled(host, 'Back. Hold for Home.').getAttribute('href'), '/student/compete');
  assert.equal(labeled(host, 'Home').getAttribute('href'), '/products');
  assert.equal(host.querySelector('h1')?.textContent, 'Competitor');
  assert.equal(host.textContent?.includes('Scouting-Opponent Tracker'), false);
  assert.equal(host.textContent?.includes('Scouting-Opponent Research'), false);

  const rank = labeled(host, 'Belt rank');
  const journal = labeled(host, 'Jiu-Jitsu Journal');
  const assess = labeled(host, 'Self-assessment');
  const tournaments = labeled(host, 'Tournaments');
  const games = labeled(host, 'Competition game');
  precedes(rank, journal);
  precedes(journal, assess);
  precedes(assess, tournaments);
  precedes(tournaments, games);
  assert.ok(journal.classList.contains('arena-journal'));
  assert.match(rank.textContent ?? '', /White/);
  assert.equal(control(host, 'a', 'Open: My rank').getAttribute('href'), '/student/rank');
  assert.equal(control(host, 'a', "Today's page").getAttribute('href'), '/student/journal');
  assert.equal(control(host, 'a', 'Journal cards').getAttribute('href'), '/student/cards');

  for (const name of [
    'Search competition',
    'Tournament name',
    'Tournament date',
    'Tournament location',
    'Division',
    'Weight class',
    'Registration deadline',
    'Tournament link',
    'Target division weight',
    'A game techniques',
    'A game plan',
    'B game techniques',
    'B game plan',
    'C game techniques',
    'C game plan',
  ]) {
    labeled(host, name);
  }
  const location = labeled(host, 'Tournament location');
  const division = labeled(host, 'Division');
  const weightClass = labeled(host, 'Weight class');
  const deadline = labeled(host, 'Registration deadline');
  precedes(location, division);
  precedes(division, weightClass);
  precedes(weightClass, deadline);
  assert.equal(host.querySelector('[aria-label="Division and weight class"]'), null);
  assert.equal(division.getAttribute('role'), 'combobox');
  assert.equal(weightClass.getAttribute('role'), 'combobox');
  for (const name of ['Considering', 'Entered', 'Pounds', 'Kilograms', 'Add tournament', 'Save game A', 'Save game B', 'Save game C']) {
    control(host, 'button', name);
  }
  // Nothing typed and nothing saved: no "Saved" badge.
  for (const name of ['A game not saved yet', 'B game not saved yet', 'C game not saved yet']) labeled(host, name);
  assert.equal(host.querySelector('[aria-label="A game saved"]'), null);
  assert.match(host.textContent ?? '', /Each game saves on its own/);
  assert.equal(control(assess, 'a', 'Open: self-assessment').getAttribute('href'), '/student/self-assessment?from=competitor');
  assert.equal(host.querySelector('[aria-label="Self-assessment date"]'), null);
  assert.equal(host.querySelector('[aria-label="Guard 1"]'), null);
  assert.equal(
    [...host.querySelectorAll('button')].some((node) => node.textContent?.trim() === 'Save self-assessment'),
    false,
  );
  unmount(mounted);
});

test('weight, results, and scouting keep their controls on the same skin', () => {
  localStorage.clear();
  let report = blankStudentReport();
  report = addTournament(report, {
    name: 'Spring Open',
    date: '2026-12-01',
    location: 'Atlanta',
    division: 'Middle',
    deadline: '',
    link: '',
    status: 'entered',
    targetWeight: '170',
    targetUnit: 'lb',
  });
  report = addWeighIn(report, { date: '2026-10-01', weight: '174', unit: 'lb', note: 'morning' });
  saveStudentReport(localStorage, report);

  const weight = mount(<WeightPage />, '/student/weight');
  assert.ok(weight.host.querySelector('main')?.classList.contains('student--arena'));
  assert.equal(weight.host.querySelector('h1')?.textContent, 'Weight');
  labeled(weight.host, 'Weigh-in date');
  labeled(weight.host, 'Weigh-in weight');
  labeled(weight.host, 'Weigh-in note');
  labeled(weight.host, 'Weight unit');
  labeled(weight.host, 'Competition weigh-in date');
  control(weight.host, 'button', 'Add weigh-in');
  control(weight.host, 'button', 'Save weigh-in date');
  control(weight.host, 'button', 'Save goal weight');
  assert.ok(weight.host.querySelector('svg.weight-chart'));
  assert.ok(weight.host.querySelector('.weight-chart__target'));
  assert.match(weight.host.textContent ?? '', /2026-10-01/);
  assert.match(weight.host.textContent ?? '', /Pounds to Target/);
  unmount(weight);

  const results = mount(<ResultsPage />, '/student/results');
  assert.ok(results.host.querySelector('main')?.classList.contains('student--arena'));
  assert.equal(results.host.querySelector('h1')?.textContent, 'Results');
  labeled(results.host, 'Tracked tournament');
  labeled(results.host, 'Result tournament name');
  labeled(results.host, 'Result age division');
  labeled(results.host, 'Result competition division');
  labeled(results.host, 'Result weight class');
  labeled(results.host, 'Result belt rank');
  labeled(results.host, 'Result date');
  control(results.host, 'button', 'Add result');
  control(results.host, 'button', 'Quick result');
  unmount(results);

  const scouting = mount(<ScoutingPage />, '/student/scouting');
  assert.ok(scouting.host.querySelector('main')?.classList.contains('student--arena'));
  assert.equal(scouting.host.querySelector('h1')?.textContent, 'Opponent card archive');
  assert.equal(
    [...scouting.host.querySelectorAll('h2')].some((node) => node.textContent?.trim() === 'Opponent card archive'),
    true,
  );
  for (const name of [
    'Search opponents',
    'Opponent class',
    'Opponent name',
    'Opponent gym',
    'Opponent belt',
    'Opponent weight class',
    'Opponent style',
    'Opponent notes',
    'Import opponent CSV',
  ]) {
    labeled(scouting.host, name);
  }
  for (const name of ['Download template', 'Import CSV', 'Export CSV', 'Add opponent', 'Weight class', 'Open class']) {
    assert.ok(
      [...scouting.host.querySelectorAll('button')].some((button) => button.textContent?.trim() === name),
      name,
    );
  }
  unmount(scouting);
});

function setControl(node: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = Object.getOwnPropertyDescriptor(node.constructor.prototype, 'value');
  proto?.set?.call(node, value);
  act(() => {
    node.dispatchEvent(new Event('input', { bubbles: true }));
    const key = Object.keys(node).find((name) => name.startsWith('__reactProps'));
    const props = key ? (node as unknown as Record<string, { onChange?: (event: unknown) => void }>)[key] : null;
    props?.onChange?.({ target: node, currentTarget: node });
  });
}

function allScores(value: AssessmentScores['guard']): AssessmentScores {
  return {
    guard: value,
    passing: value,
    takedowns: value,
    escapes: value,
    submissions: value,
    conditioning: value,
    mindset: value,
  };
}

test('opponent ratings persist, an old card still opens, and me versus them uses the latest self-assessment', () => {
  localStorage.clear();
  const mine: AssessmentScores = {
    guard: 5,
    passing: 1,
    takedowns: 3,
    escapes: 4,
    submissions: 2,
    conditioning: 5,
    mindset: 3,
  };
  // Both check-ins were stored before Sweeps existed, so they have seven faces.
  localStorage.setItem(
    ASSESSMENT_STORAGE_KEY,
    JSON.stringify({
      entries: [
        { id: 'assess.old', date: '2026-10-01', note: 'old', scores: allScores(1) },
        { id: 'assess.new', date: '2026-10-20', note: 'new', scores: mine },
      ],
    }),
  );
  const theirs = {
    guard: 2,
    passing: 4,
    takedowns: 3,
    escapes: 1,
    submissions: 5,
    conditioning: 5,
    mindset: 4,
  } as const;
  saveScouting(
    localStorage,
    addScoutingCard(
      [],
      {
        name: 'Sam',
        gym: 'Atos',
        belt: 'Blue',
        weightClass: 'Middle',
        group: 'weight',
        style: 'pressure',
        notes: 'long arms',
        ratings: theirs,
        strengths: '',
        weaknesses: '',
      },
      30,
    ),
  );

  const mounted = mount(<ScoutingPage />, '/student/scouting?student=1');
  const { host } = mounted;
  const lines = () => [...host.querySelectorAll('.scout-matchup li')].map((item) => item.textContent?.trim());
  assert.deepEqual(lines(), [
    'Favored: Guard/Control, Escapes/Defense',
    'Even: Takedowns, Conditioning',
    'At a disadvantage: Passing, Submissions, Mindset',
  ]);
  const overlay = labeled(host, 'Me versus Sam');
  const graphButtons = [...overlay.querySelectorAll('.archive-graph button')].map((button) => button.textContent?.trim());
  assert.deepEqual(graphButtons, ['Cage', 'Diamond']);
  assert.equal(overlay.getAttribute('data-graph'), 'cage');
  assert.equal(labeled(host, 'Cage for Sam').getAttribute('aria-pressed'), 'true');
  assert.equal(labeled(host, 'Diamond for Sam').getAttribute('aria-pressed'), 'false');
  assert.equal(labeled(host, 'Cage for Sam').textContent?.trim(), 'Cage');
  assert.match(overlay.textContent ?? '', /Eight areas inside the cage\. Me in blue, opponent in orange\./);
  assert.equal(overlay.querySelector('polygon.oct-cage')?.getAttribute('points')?.trim().split(/\s+/).length, 8);
  assert.equal(overlay.querySelectorAll('line.cage-spoke').length, 8);
  assert.equal(overlay.querySelectorAll('.cage-post').length, 8);
  assert.equal(overlay.querySelectorAll('.cage-series').length, 2);
  assert.equal(overlay.querySelectorAll('.cage-series--opponent').length, 1);
  assert.equal(overlay.querySelectorAll('.oct-dot').length, 14, 'Sweeps is unrated on both, so it is not a seventh side or a zero');
  assert.equal(overlay.querySelector('.oct-shape--filled'), null);
  assert.equal(overlay.querySelectorAll('.oct-label__score').length, 0);
  assert.deepEqual(
    [...overlay.querySelectorAll('.oct-label__name')].map((node) => node.textContent),
    ['Guard/Control', 'Passing', 'Sweeps', 'Takedowns', 'Escapes/Defense', 'Submissions', 'Conditioning', 'Mindset'],
  );
  assert.deepEqual(
    [...overlay.querySelectorAll('.cage-key li')].map((node) => node.textContent?.trim()),
    ['Me', 'Opponent'],
  );
  assert.match(overlay.querySelector('svg')?.getAttribute('aria-label') ?? '', /Me versus Sam/);
  assert.match(overlay.querySelector('svg')?.getAttribute('aria-label') ?? '', /Sweeps not rated/);
  assert.equal((overlay.querySelector('svg')?.getAttribute('aria-label') ?? '').includes('Sweeps 0'), false);
  assert.match(overlay.textContent ?? '', /Me/);
  assert.match(overlay.textContent ?? '', /Opponent/);
  act(() => {
    labeled(host, 'Diamond for Sam').click();
  });
  assert.equal(overlay.getAttribute('data-graph'), 'diamond');
  assert.equal(labeled(host, 'Diamond for Sam').getAttribute('aria-pressed'), 'true');
  assert.equal(labeled(host, 'Cage for Sam').getAttribute('aria-pressed'), 'false');
  assert.ok(overlay.querySelector('.archive-diamond canvas'));
  assert.equal(overlay.querySelector('[data-comparison]')?.getAttribute('data-comparison'), 'on');
  assert.equal(overlay.querySelector('[data-comparison]')?.getAttribute('data-self-passing'), '1');
  assert.equal(overlay.querySelectorAll('.cage-series').length, 0);
  assert.match(overlay.textContent ?? '', /Eight areas on one shape\. Peaks are stronger\. Dips need work\./);
  assert.equal(
    [...host.querySelectorAll('a')].some((link) => link.textContent?.includes('Do your self-assessment')),
    false,
  );
  assert.deepEqual(
    [...host.querySelectorAll('.scout-rates .assess-area > legend')].map((node) => node.textContent),
    ['Guard/Control', 'Passing', 'Sweeps', 'Takedowns', 'Escapes/Defense', 'Submissions', 'Conditioning', 'Mindset'],
  );
  assert.equal(host.querySelector('.scout-rates .assess-goal'), null);
  for (const area of ['Guard/Control', 'Passing', 'Sweeps', 'Takedowns', 'Escapes/Defense', 'Submissions', 'Conditioning', 'Mindset']) {
    for (const score of [1, 2, 3, 4, 5]) labeled(host, `Sam ${area} ${score}`);
  }
  labeled(host, 'Strengths for Sam');
  labeled(host, 'Weaknesses for Sam');
  control(host, 'button', 'Save notes for Sam');

  act(() => {
    labeled(host, 'Sam Guard/Control 5').click();
  });
  assert.equal(loadScouting(localStorage)[0].ratings.guard, 5);
  assert.deepEqual(lines(), [
    'Favored: Escapes/Defense',
    'Even: Guard/Control, Takedowns, Conditioning',
    'At a disadvantage: Passing, Submissions, Mindset',
  ]);

  setControl(labeled(host, 'Strengths for Sam') as HTMLTextAreaElement, 'frames');
  setControl(labeled(host, 'Weaknesses for Sam') as HTMLTextAreaElement, 'open guard');
  act(() => {
    control(host, 'button', 'Save notes for Sam').click();
  });
  assert.equal(loadScouting(localStorage)[0].strengths, 'frames');
  assert.equal(loadScouting(localStorage)[0].weaknesses, 'open guard');
  assert.equal(loadScouting(localStorage)[0].ratings.guard, 5);

  act(() => {
    control(host, 'button', 'Edit Sam').click();
  });
  setControl(labeled(host, 'Opponent weight class') as HTMLInputElement, 'Heavy');
  act(() => {
    control(host, 'button', 'Save opponent').click();
  });
  const kept = loadScouting(localStorage)[0];
  assert.equal(kept.weightClass, 'Heavy');
  assert.equal(kept.ratings.guard, 5);
  assert.equal(kept.ratings.passing, 4);
  assert.equal(kept.strengths, 'frames');
  unmount(mounted);

  localStorage.clear();
  localStorage.setItem(
    SCOUTING_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      cards: [{ id: 'scout.old', name: 'Riley', gym: 'Checkmat', belt: 'Purple', weightClass: 'Light', group: 'open', style: 'guard', notes: 'lefty' }],
    }),
  );
  const legacy = mount(<ScoutingPage />, '/student/scouting?student=1');
  assert.equal(labeled(legacy.host, 'Riley Guard/Control 1').getAttribute('aria-pressed'), 'false');
  assert.equal(labeled(legacy.host, 'Riley Sweeps 1').getAttribute('aria-pressed'), 'false');
  const legacyButtons = [...legacy.host.querySelectorAll('.archive-graph button')].map((button) => button.textContent?.trim());
  assert.deepEqual(legacyButtons, ['Cage', 'Diamond']);
  assert.equal(labeled(legacy.host, 'Cage for Riley').getAttribute('aria-pressed'), 'true');
  assert.equal(labeled(legacy.host, 'Diamond for Riley').getAttribute('aria-pressed'), 'false');
  assert.equal(legacy.host.querySelector('[data-graph]')?.getAttribute('data-graph'), 'cage');
  assert.match(legacy.host.textContent ?? '', /Eight areas inside the cage\./);
  assert.equal((legacy.host.textContent ?? '').includes('Me in blue, opponent in orange.'), false);
  assert.match(legacy.host.textContent ?? '', /Rate this opponent to see their shape/);
  assert.equal(legacy.host.querySelectorAll('.cage-series').length, 0);
  assert.equal(legacy.host.querySelectorAll('.oct-dot').length, 0);
  assert.equal(legacy.host.querySelector('polygon.oct-cage')?.getAttribute('points')?.trim().split(/\s+/).length, 8);
  assert.equal(legacy.host.querySelectorAll('polygon.assess-chart__shape').length, 0);
  assert.deepEqual(
    [...legacy.host.querySelectorAll('.oct-label__name')].map((node) => node.textContent),
    ['Guard/Control', 'Passing', 'Sweeps', 'Takedowns', 'Escapes/Defense', 'Submissions', 'Conditioning', 'Mindset'],
  );
  assert.equal(
    control(legacy.host, 'a', 'Do your self-assessment').getAttribute('href'),
    '/student/self-assessment?from=scouting&student=1',
  );
  act(() => {
    labeled(legacy.host, 'Diamond for Riley').click();
  });
  assert.equal(legacy.host.querySelector('[data-graph]')?.getAttribute('data-graph'), 'diamond');
  assert.ok(legacy.host.querySelector('.archive-diamond canvas'));
  assert.match(legacy.host.textContent ?? '', /Eight areas on one shape\. Peaks are stronger\. Dips need work\./);
  unmount(legacy);
});

test('Sweeps is a full face on opponent cards: it counts in Me vs Them and draws on both shapes', () => {
  localStorage.clear();
  writeAssessments(
    localStorage,
    saveAssessment(
      emptyAssessments(),
      { date: '2026-10-20', note: 'eight', scores: { ...allScores(3), sweeps: 5 } },
      1,
    ),
  );
  saveScouting(
    localStorage,
    addScoutingCard(
      [],
      {
        name: 'Kai',
        gym: '',
        belt: 'Blue',
        weightClass: '',
        group: 'weight',
        style: '',
        notes: '',
        ratings: { ...allScores(3), sweeps: 2 },
        strengths: '',
        weaknesses: '',
      },
      30,
    ),
  );
  const mounted = mount(<ScoutingPage />, '/student/scouting?student=1');
  const { host } = mounted;
  const lines = () => [...host.querySelectorAll('.scout-matchup li')].map((item) => item.textContent?.trim());
  assert.deepEqual(lines(), [
    'Favored: Sweeps',
    'Even: Guard/Control, Passing, Takedowns, Escapes/Defense, Submissions, Conditioning, Mindset',
    'At a disadvantage: None',
  ]);
  const overlay = labeled(host, 'Me versus Kai');
  assert.match(overlay.textContent ?? '', /Me vs them/);
  assert.equal(overlay.querySelectorAll('.cage-series').length, 2);
  assert.equal(overlay.querySelectorAll('.oct-dot').length, 16, 'eight faces on each side, Sweeps included');
  const label = overlay.querySelector('svg')?.getAttribute('aria-label') ?? '';
  assert.equal(label.includes('Sweeps not rated'), false);
  assert.match(label, /Sweeps 5/);
  assert.match(label, /Sweeps 2/);
  act(() => {
    labeled(host, 'Kai Sweeps 5').click();
  });
  assert.equal(loadScouting(localStorage)[0].ratings.sweeps, 5);
  assert.deepEqual(lines(), [
    'Favored: None',
    'Even: Guard/Control, Passing, Sweeps, Takedowns, Escapes/Defense, Submissions, Conditioning, Mindset',
    'At a disadvantage: None',
  ]);
  unmount(mounted);
});

function valueOf(host: ParentNode, name: string): string {
  return (labeled(host, name) as HTMLTextAreaElement).value;
}

function leaveCanceled(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  return window.dispatchEvent(event) === false;
}

test('saving one game keeps the other drafts, then each save and a tournament delete stay separate', () => {
  localStorage.clear();
  sessionStorage.clear();
  let report = blankStudentReport(20);
  report = setCompetitionGame(report, 'b', { techniques: 'Knee slice', notes: 'far hip' }, 21);
  saveStudentReport(localStorage, report);

  const hostEl = document.createElement('div');
  document.body.appendChild(hostEl);
  const root = createRoot(hostEl);
  const renderAt = (path: string) => {
    act(() => {
      root.render(
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/student/competitor" element={<CompetitorPage />} />
            <Route path="/student/compete" element={<Link to="/student/competitor">Return to competitor</Link>} />
          </Routes>
        </MemoryRouter>,
      );
    });
  };
  renderAt('/student/competitor');

  assert.equal(valueOf(hostEl, 'B game techniques'), 'Knee slice');
  assert.equal(valueOf(hostEl, 'B game plan'), 'far hip');
  labeled(hostEl, 'B game saved');

  setControl(labeled(hostEl, 'A game techniques') as HTMLTextAreaElement, ' Armbar from mount ');
  setControl(labeled(hostEl, 'A game plan') as HTMLTextAreaElement, 'Finish the grip');
  setControl(labeled(hostEl, 'B game techniques') as HTMLTextAreaElement, 'Knee slice pass');
  setControl(labeled(hostEl, 'B game plan') as HTMLTextAreaElement, 'near hip');
  setControl(labeled(hostEl, 'C game techniques') as HTMLTextAreaElement, 'Berimbolo');
  setControl(labeled(hostEl, 'C game plan') as HTMLTextAreaElement, 'Invert');
  labeled(hostEl, 'A game unsaved');
  labeled(hostEl, 'B game unsaved');
  labeled(hostEl, 'C game unsaved');
  assert.equal(leaveCanceled(), true);

  act(() => {
    control(hostEl, 'button', 'Save game A').click();
  });

  assert.equal(valueOf(hostEl, 'A game techniques'), 'Armbar from mount');
  assert.equal(valueOf(hostEl, 'A game plan'), 'Finish the grip');
  assert.equal(valueOf(hostEl, 'B game techniques'), 'Knee slice pass');
  assert.equal(valueOf(hostEl, 'B game plan'), 'near hip');
  assert.equal(valueOf(hostEl, 'C game techniques'), 'Berimbolo');
  assert.equal(valueOf(hostEl, 'C game plan'), 'Invert');
  labeled(hostEl, 'A game saved');
  labeled(hostEl, 'B game unsaved');
  labeled(hostEl, 'C game unsaved');
  assert.equal(leaveCanceled(), true);

  let stored = loadStudentReport(localStorage);
  assert.equal(stored.competition?.games.a.techniques, 'Armbar from mount');
  assert.equal(stored.competition?.games.a.notes, 'Finish the grip');
  assert.equal(stored.competition?.games.b.techniques, 'Knee slice');
  assert.equal(stored.competition?.games.b.notes, 'far hip');
  assert.equal(stored.competition?.games.c.techniques, '');
  assert.equal(stored.competition?.games.c.notes, '');

  act(() => {
    labeled(hostEl, 'Back. Hold for Home.').click();
  });
  assert.equal(control(hostEl, 'a', 'Return to competitor').getAttribute('href'), '/student/competitor');
  act(() => {
    control(hostEl, 'a', 'Return to competitor').click();
  });
  assert.equal(valueOf(hostEl, 'A game techniques'), 'Armbar from mount');
  assert.equal(valueOf(hostEl, 'B game techniques'), 'Knee slice pass');
  assert.equal(valueOf(hostEl, 'B game plan'), 'near hip');
  assert.equal(valueOf(hostEl, 'C game techniques'), 'Berimbolo');
  assert.equal(valueOf(hostEl, 'C game plan'), 'Invert');
  labeled(hostEl, 'A game saved');
  labeled(hostEl, 'B game unsaved');
  labeled(hostEl, 'C game unsaved');

  act(() => {
    control(hostEl, 'button', 'Save game B').click();
  });
  assert.equal(valueOf(hostEl, 'C game techniques'), 'Berimbolo');
  assert.equal(valueOf(hostEl, 'C game plan'), 'Invert');
  labeled(hostEl, 'B game saved');
  labeled(hostEl, 'C game unsaved');
  stored = loadStudentReport(localStorage);
  assert.equal(stored.competition?.games.a.techniques, 'Armbar from mount');
  assert.equal(stored.competition?.games.b.techniques, 'Knee slice pass');
  assert.equal(stored.competition?.games.b.notes, 'near hip');
  assert.equal(stored.competition?.games.c.techniques, '');

  act(() => {
    control(hostEl, 'button', 'Save game C').click();
  });
  assert.equal(valueOf(hostEl, 'A game techniques'), 'Armbar from mount');
  assert.equal(valueOf(hostEl, 'B game techniques'), 'Knee slice pass');
  assert.equal(valueOf(hostEl, 'C game techniques'), 'Berimbolo');
  assert.equal(valueOf(hostEl, 'C game plan'), 'Invert');
  labeled(hostEl, 'A game saved');
  labeled(hostEl, 'B game saved');
  labeled(hostEl, 'C game saved');
  assert.equal(leaveCanceled(), false);
  assert.equal(sessionStorage.getItem(GAME_DRAFT_STORAGE_KEY), null);
  stored = loadStudentReport(localStorage);
  assert.equal(stored.competition?.games.a.notes, 'Finish the grip');
  assert.equal(stored.competition?.games.b.notes, 'near hip');
  assert.equal(stored.competition?.games.c.techniques, 'Berimbolo');
  assert.equal(stored.competition?.games.c.notes, 'Invert');

  setControl(labeled(hostEl, 'Tournament name') as HTMLInputElement, 'Spring Open');
  setControl(labeled(hostEl, 'Tournament date') as HTMLInputElement, '2026-12-01');
  act(() => {
    control(hostEl, 'button', 'Entered').click();
  });
  act(() => {
    control(hostEl, 'button', 'Add tournament').click();
  });
  act(() => {
    control(hostEl, 'button', 'Remove Spring Open').click();
  });
  assert.equal(valueOf(hostEl, 'A game techniques'), 'Armbar from mount');
  assert.equal(valueOf(hostEl, 'B game plan'), 'near hip');
  assert.equal(valueOf(hostEl, 'C game techniques'), 'Berimbolo');
  act(() => {
    control(hostEl, 'button', 'Keep tournament').click();
  });
  assert.match(hostEl.textContent ?? '', /Entered · Spring Open/);
  act(() => {
    control(hostEl, 'button', 'Remove Spring Open').click();
  });
  act(() => {
    control(hostEl, 'button', 'Confirm remove Spring Open').click();
  });
  assert.equal(hostEl.textContent?.includes('Entered · Spring Open'), false);
  assert.equal(valueOf(hostEl, 'A game techniques'), 'Armbar from mount');
  assert.equal(valueOf(hostEl, 'A game plan'), 'Finish the grip');
  assert.equal(valueOf(hostEl, 'B game techniques'), 'Knee slice pass');
  assert.equal(valueOf(hostEl, 'B game plan'), 'near hip');
  assert.equal(valueOf(hostEl, 'C game techniques'), 'Berimbolo');
  assert.equal(valueOf(hostEl, 'C game plan'), 'Invert');
  stored = loadStudentReport(localStorage);
  assert.equal(stored.competition?.tournaments.length, 0);
  assert.equal(stored.competition?.games.a.techniques, 'Armbar from mount');
  assert.equal(stored.competition?.games.b.techniques, 'Knee slice pass');
  assert.equal(stored.competition?.games.c.notes, 'Invert');

  setControl(labeled(hostEl, 'A game techniques') as HTMLTextAreaElement, '');
  setControl(labeled(hostEl, 'A game plan') as HTMLTextAreaElement, '');
  labeled(hostEl, 'A game unsaved');
  act(() => {
    control(hostEl, 'button', 'Save game A').click();
  });
  labeled(hostEl, 'A game not saved yet');
  assert.equal(valueOf(hostEl, 'B game techniques'), 'Knee slice pass');
  assert.equal(valueOf(hostEl, 'C game plan'), 'Invert');
  stored = loadStudentReport(localStorage);
  assert.equal(stored.competition?.games.a.techniques, '');
  assert.equal(stored.competition?.games.a.notes, '');
  assert.equal(stored.competition?.games.b.techniques, 'Knee slice pass');
  assert.equal(stored.competition?.games.c.techniques, 'Berimbolo');
  assert.equal(stored.competition?.games.c.notes, 'Invert');

  act(() => root.unmount());
  hostEl.remove();
  sessionStorage.clear();
});

test('a saved game replaces only that draft when the file trims it', () => {
  const empty = { techniques: '', notes: '' };
  const kept = reconcileGameDrafts(
    {
      a: { techniques: ' Armbar ', notes: 'Finish the grip' },
      b: { techniques: 'Knee slice pass', notes: 'near hip' },
      c: { techniques: 'Berimbolo', notes: 'Invert' },
    },
    { a: empty, b: { techniques: 'Knee slice', notes: 'far hip' }, c: empty },
    { a: { techniques: 'Armbar', notes: 'Finish the grip' }, b: { techniques: 'Knee slice', notes: 'far hip' }, c: empty },
  );
  assert.deepEqual(kept.a, { techniques: 'Armbar', notes: 'Finish the grip' });
  assert.deepEqual(kept.b, { techniques: 'Knee slice pass', notes: 'near hip' });
  assert.deepEqual(kept.c, { techniques: 'Berimbolo', notes: 'Invert' });
});

test('adding an opponent focuses that card ratings', () => {
  localStorage.clear();
  const mounted = mount(<ScoutingPage />, '/student/scouting?student=1');
  const name = labeled(mounted.host, 'Opponent name') as HTMLInputElement;
  const belt = labeled(mounted.host, 'Opponent belt') as HTMLSelectElement;
  setControl(name, 'Sam');
  setControl(belt, 'Blue');
  act(() => {
    belt.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const form = mounted.host.querySelector('form');
  act(() => {
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  const ratings = labeled(mounted.host, 'Ratings for Sam');
  assert.equal(document.activeElement, ratings);
  assert.equal(loadScouting(localStorage)[0].name, 'Sam');
  assert.equal(loadScouting(localStorage)[0].ratings.sweeps, undefined);
  unmount(mounted);
});

test('Saved badge shows only for a game with real saved text', () => {
  const empty = { techniques: '', notes: '' };
  const text = { techniques: 'Armbar from mount', notes: '' };
  assert.equal(gameSaveState(empty, empty), 'empty');
  assert.equal(gameSaveState({ techniques: '  ', notes: '' }, { techniques: '  ', notes: '' }), 'empty');
  assert.equal(gameSaveState(text, empty), 'unsaved');
  assert.equal(gameSaveState(text, text), 'saved');
  assert.equal(gameSaveState({ techniques: '', notes: 'near hip' }, { techniques: '', notes: 'near hip' }), 'saved');
  assert.equal(gameSaveState(empty, text), 'unsaved');

  localStorage.clear();
  sessionStorage.clear();
  const mounted = mount(<CompetitorPage />, '/student/competitor');
  const host = mounted.host;
  labeled(host, 'A game not saved yet');
  assert.equal(labeled(host, 'A game not saved yet').textContent, 'Not saved yet');
  setControl(labeled(host, 'A game techniques') as HTMLTextAreaElement, 'Armbar from mount');
  assert.equal(labeled(host, 'A game unsaved').textContent, 'Unsaved');
  act(() => {
    control(host, 'button', 'Save game A').click();
  });
  assert.equal(labeled(host, 'A game saved').textContent, 'Saved');
  labeled(host, 'B game not saved yet');
  setControl(labeled(host, 'A game techniques') as HTMLTextAreaElement, '');
  act(() => {
    control(host, 'button', 'Save game A').click();
  });
  labeled(host, 'A game not saved yet');
  assert.equal(host.querySelector('[aria-label="A game saved"]'), null);
  unmount(mounted);
});
