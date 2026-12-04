/**
 * Every control on Make a file for my coach / Import from coach still does its job.
 * A coach plan still imports. The student's own progress file is explained, then merges only after confirm.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Window } from 'happy-dom';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { buildGymBrandFile } from '../../lib/coachGymFile.ts';
import { exportProgressPacket } from '../../lib/progress/format.ts';
import type { CoachFeedbackPacket } from '../../lib/progress/types.ts';
import { addJournalEntry, blankStudentReport, loadStudentReport, saveStudentReport } from '../../lib/studentEdition.ts';
import { readStudentGymLogo } from '../../lib/studentGymMark.ts';
import { COACH_FEEDBACK_STORAGE_KEY, COACH_PLAN_STORAGE_KEY, progressReportFiles } from '../../lib/studentTools.ts';
import { SharePage } from './SharePage.tsx';
import { STUDENT_COACH_UPDATE_KIND } from '../../lib/coachProgressFile.ts';

const dom = new Window({ url: 'http://localhost/student/share?student=1' });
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
installGlobal('navigator', view.navigator);
installGlobal('IS_REACT_ACT_ENVIRONMENT', true);
installGlobal('File', view.File);

const saved: { name: string; blob: Blob }[] = [];
let lastBlob: Blob | null = null;
const urlApi = globalThis.URL as unknown as {
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
};
urlApi.createObjectURL = (blob: Blob) => {
  lastBlob = blob;
  return 'blob:student-share';
};
urlApi.revokeObjectURL = () => undefined;
view.URL.createObjectURL = urlApi.createObjectURL;
view.URL.revokeObjectURL = urlApi.revokeObjectURL;
view.HTMLAnchorElement.prototype.click = function click() {
  const anchor = this as HTMLAnchorElement;
  if (anchor.download && lastBlob) saved.push({ name: anchor.download, blob: lastBlob });
};

function mount(entry = '/student/share?student=1'): { root: Root; host: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <SharePage />
      </MemoryRouter>,
    );
  });
  return { root, host };
}

function unmount(mounted: { root: Root; host: HTMLElement }) {
  act(() => mounted.root.unmount());
  mounted.host.remove();
}

function button(host: ParentNode, name: string): HTMLButtonElement {
  const found = [...host.querySelectorAll('button')].find((node) => node.textContent?.trim() === name);
  assert.equal(found?.tagName, 'BUTTON', name);
  return found as HTMLButtonElement;
}

function reactProps(node: Element): Record<string, (event: unknown) => void> | null {
  const key = Object.keys(node).find((name) => name.startsWith('__reactProps'));
  return key ? (node as unknown as Record<string, Record<string, (event: unknown) => void>>)[key] : null;
}

function click(node: HTMLElement) {
  const props = reactProps(node);
  act(() => {
    props?.onClick?.({ preventDefault() {} });
  });
}

async function chooseFile(input: HTMLInputElement, name: string, contents: string, type = 'application/json') {
  const file = new File([contents], name, { type });
  const target = { files: [file], value: name };
  const props = reactProps(input);
  await act(async () => {
    props?.onChange?.({ target, currentTarget: target });
    await file.text();
  });
}

function textOf(blob: Blob): Promise<string> {
  return blob.text();
}

test('share page controls still make a file, explain a coach file, and import one', async () => {
  localStorage.clear();
  const phone = addJournalEntry(
    blankStudentReport(4),
    {
      date: '2026-10-23',
      className: 'Fundamentals',
      gameTag: '',
      techniques: [],
      partners: '',
      drills: '',
      rolls: '',
      notes: 'only on this device',
    },
    4,
  );
  saveStudentReport(localStorage, phone);
  const page = mount('/student/share?from=coach&student=1#import');

  const back = page.host.querySelector('a[aria-label="Back. Hold for Home."]') as HTMLAnchorElement;
  assert.ok(back);
  assert.equal(back.getAttribute('href'), '/student/coach?student=1');
  const home = page.host.querySelector('a[aria-label="Home"]') as HTMLAnchorElement;
  assert.ok(home);
  assert.match(home.getAttribute('href') ?? '', /student=1/);

  assert.match(page.host.textContent ?? '', /Share my card with my coach and your photos go to your coach through Advantage Cloud/);
  assert.match(page.host.textContent ?? '', /New student cards on the coach's Student Roster/);
  assert.match(page.host.textContent ?? '', /Belt and stripes wait for your coach to approve/);
  assert.match(page.host.textContent ?? '', /This file is optional\. It stays on this device until you send it/);
  assert.match(page.host.textContent ?? '', /Import a student file, after accepting your card/);
  assert.match(page.host.textContent ?? '', /What's in the file/);
  // Coach update file (changes since the last file) never carries photos or the journal.
  assert.match(page.host.textContent ?? '', /what changed since your last file/);
  assert.match(page.host.textContent ?? '', /The file never includes photos, your journal/);
  assert.doesNotMatch(page.host.textContent ?? '', /This makes a file\. You send it yourself/);
  assert.doesNotMatch(page.host.textContent ?? '', /Advantage does not host it/);
  assert.doesNotMatch(page.host.textContent ?? '', /Your coach adds it to your card/);
  const contents = page.host.querySelector('details.student-share-contents');
  assert.ok(contents);
  assert.equal(contents?.querySelector('summary')?.textContent, "What's in the file");
  assert.equal((contents as HTMLDetailsElement).open, false);
  assert.match(page.host.textContent ?? '', /This takes a coach plan or coach feedback file/);
  assert.match(page.host.textContent ?? '', /It is not the progress file from Make a file for my coach/);
  assert.equal(page.host.querySelector('#import')?.tagName, 'SECTION');

  const email = page.host.querySelector('a[href^="mailto:"]') as HTMLAnchorElement;
  assert.equal(email.textContent?.trim(), 'Open email (attach the file yourself)');
  assert.match(email.getAttribute('href') ?? '', /Import%20a%20student%20file/);
  assert.match(email.getAttribute('href') ?? '', /subject=Advantage%20progress%20report/);
  assert.equal(email.closest('[aria-label="Different action"]')?.getAttribute('aria-label'), 'Different action');
  assert.match(email.parentElement?.textContent ?? '', /Different action/);
  assert.match(email.parentElement?.textContent ?? '', /does not attach it/);
  assert.match(email.parentElement?.textContent ?? '', /Make the file first, then attach it in your mail app/);
  const send = button(page.host, 'Make a file for my coach');
  assert.equal(send.closest('[aria-label="Different action"]'), null);
  assert.equal(send.classList.contains('ink-btn--save'), true);

  // The coach update file replaced the full progress file; the spreadsheet stays in Connections.
  // Opponent cards are on unless the student turns them off. Weight stays off until they opt in.
  const boxes = [...page.host.querySelectorAll('input[type="checkbox"]')] as HTMLInputElement[];
  assert.equal(boxes.length, 2);
  assert.match(boxes[0].closest('label')?.textContent ?? '', /Opponent cards/);
  assert.equal(boxes[0].checked, true);
  assert.match(boxes[1].closest('label')?.textContent ?? '', /Share my weight updates with my coach/);
  assert.equal(boxes[1].checked, false);
  assert.doesNotMatch(page.host.textContent ?? '', /Include the spreadsheet/i);
  assert.match(page.host.textContent ?? '', /tournaments you entered \(not ones you are considering\)/);
  saved.length = 0;
  click(send);
  assert.equal(saved.length, 1);
  assert.match(saved[0].name, /\.json$/);
  const updateText = await textOf(saved[0].blob);
  const update = JSON.parse(updateText) as Record<string, unknown>;
  assert.equal(update.kind, STUDENT_COACH_UPDATE_KIND);
  assert.equal('journal' in update, false);
  assert.doesNotMatch(updateText, /only on this device/);
  assert.match(page.host.textContent ?? '', /Downloaded the file on this device/);
  assert.match(page.host.textContent ?? '', /Your coach imports it on Student Roster with Import a student file/);

  const nav = view.navigator as Navigator & {
    share?: (data: ShareData) => Promise<void>;
    canShare?: (data?: ShareData) => boolean;
  };
  let shared: ShareData | null = null;
  nav.canShare = () => true;
  nav.share = (data) => {
    shared = data;
    return Promise.resolve();
  };
  await act(async () => {
    reactProps(button(page.host, 'Make a file for my coach'))?.onClick?.({ preventDefault() {} });
    await Promise.resolve();
  });
  assert.equal(shared?.title, 'Advantage progress report');
  assert.equal(shared?.files?.length, 1);
  assert.match(page.host.textContent ?? '', /Shared from this device/);

  nav.share = () => Promise.reject(new DOMException('The user aborted a request.', 'AbortError'));
  const beforeAbort = page.host.textContent ?? '';
  await act(async () => {
    reactProps(button(page.host, 'Make a file for my coach'))?.onClick?.({ preventDefault() {} });
    await Promise.resolve();
  });
  assert.equal(page.host.textContent, beforeAbort);
  nav.canShare = () => false;

  saved.length = 0;
  click(button(page.host, 'Download a sample coach file'));
  assert.equal(saved.length, 1);
  assert.match(saved[0].name, /^advantage-handoff-coach-plan-sample-coach-plan-/);
  const sampleText = await textOf(saved[0].blob);
  const sample = JSON.parse(sampleText) as { kind: string; plan: { title: string }; studentId: string };
  assert.equal(sample.kind, 'coach-plan');
  assert.equal(sample.plan.title, 'Sample coach plan');
  assert.equal(sample.studentId, 'student-local');
  assert.match(page.host.textContent ?? '', /Downloaded a sample coach plan/);
  assert.equal(loadStudentReport(localStorage).journal.some((entry) => entry.body.includes('only on this device')), true);

  const picker = page.host.querySelector('input[type="file"]') as HTMLInputElement;
  assert.equal(picker.getAttribute('aria-label'), 'Import from coach');
  const beforePlan = loadStudentReport(localStorage);
  await chooseFile(picker, sample.name, sampleText);
  assert.match(page.host.textContent ?? '', /Sample coach plan is on this device/);
  assert.match(page.host.textContent ?? '', /were not changed/);
  assert.equal(loadStudentReport(localStorage).updatedAt, beforePlan.updatedAt);
  const storedPlan = JSON.parse(localStorage.getItem(COACH_PLAN_STORAGE_KEY) ?? '{}') as { plan?: { title?: string } };
  assert.equal(storedPlan.plan?.title, 'Sample coach plan');

  const feedback: CoachFeedbackPacket = {
    schemaVersion: 2,
    kind: 'coach-feedback',
    id: 'feedback-sample',
    studentId: 'student-local',
    updatedAt: 90,
    feedback: {
      planId: 'sample-coach-plan',
      issuedOn: '2026-01-16',
      synopsis: 'Sample coach feedback.',
      suggestions: [{ id: 'sample-note', targetId: '', note: 'Keep showing up.' }],
    },
  };
  await chooseFile(picker, 'coach-feedback.json', exportProgressPacket(feedback));
  assert.match(page.host.textContent ?? '', /Coach feedback is on this device/);
  const storedFeedback = JSON.parse(localStorage.getItem(COACH_FEEDBACK_STORAGE_KEY) ?? '{}') as {
    feedback?: { synopsis?: string };
  };
  assert.equal(storedFeedback.feedback?.synopsis, 'Sample coach feedback.');
  assert.equal(loadStudentReport(localStorage).journal.some((entry) => entry.body.includes('only on this device')), true);
  assert.equal(loadStudentReport(localStorage).goals.length, beforePlan.goals.length);

  // An older full progress file from this phone still merges after confirm.
  const progressText = progressReportFiles(phone).json;
  await chooseFile(picker, 'own-progress.json', progressText);
  assert.match(page.host.textContent ?? '', /This file is the one for your coach/);
  assert.match(page.host.textContent ?? '', /not the file to import/);
  assert.match(page.host.textContent ?? '', /You can still merge this progress file/);
  assert.equal(page.host.querySelector('[role="alert"]'), null);
  assert.equal(loadStudentReport(localStorage).journal.length, beforePlan.journal.length);

  const connections = [...page.host.querySelectorAll('a')].find((node) => node.textContent?.trim() === 'Open: Connections');
  assert.match(connections?.getAttribute('href') ?? '', /\/student\/connections\?student=1/);
  click(button(page.host, 'Cancel merge'));
  assert.equal(page.host.textContent?.includes('This file is the one for your coach'), false);
  assert.equal(loadStudentReport(localStorage).journal.length, beforePlan.journal.length);

  await chooseFile(picker, 'own-progress.json', progressText);
  click(button(page.host, 'Merge into my journal'));
  assert.match(page.host.textContent ?? '', /Merged this progress file into the journal on this device/);
  assert.equal(loadStudentReport(localStorage).journal.some((entry) => entry.body.includes('only on this device')), true);

  const other = structuredClone(loadStudentReport(localStorage));
  other.studentId = 'student-other';
  await chooseFile(picker, 'other.json', exportProgressPacket(other));
  click(button(page.host, 'Merge into my journal'));
  assert.match(page.host.querySelector('[role="alert"]')?.textContent ?? '', /different student/);
  assert.equal(loadStudentReport(localStorage).studentId, 'student-local');

  await chooseFile(picker, 'backup.json', JSON.stringify({ advantage: 'student-journal-backup', version: 1 }));
  assert.match(page.host.querySelector('[role="alert"]')?.textContent ?? '', /Student Edition backup from Back up my journal/);
  assert.match(page.host.querySelector('[role="alert"]')?.textContent ?? '', /not a coach plan or coach feedback file/);

  await chooseFile(picker, 'sheet.csv', progressReportFiles(phone).csv, 'text/csv');
  assert.match(page.host.querySelector('[role="alert"]')?.textContent ?? '', /This is a spreadsheet/);

  await chooseFile(picker, 'notes.txt', 'hello from class', 'text/plain');
  assert.match(page.host.querySelector('[role="alert"]')?.textContent ?? '', /This file is not JSON/);

  await chooseFile(picker, 'mystery.json', '{"hello":1}');
  assert.match(page.host.querySelector('[role="alert"]')?.textContent ?? '', /no coach-plan or coach-feedback kind/);
  assert.match(page.host.querySelector('[role="alert"]')?.textContent ?? '', /schemaVersion missing/);

  await chooseFile(picker, 'empty.json', '   ');
  assert.match(page.host.querySelector('[role="alert"]')?.textContent ?? '', /This file is empty/);

  const marked = {
    ...feedback,
    feedback: { ...feedback.feedback, suggestions: [{ ...feedback.feedback.suggestions[0], met: true }] },
  };
  await chooseFile(picker, 'marked.json', JSON.stringify(marked));
  assert.match(page.host.querySelector('[role="alert"]')?.textContent ?? '', /cannot do that, so it was not imported/);
  assert.equal(loadStudentReport(localStorage).journal.some((entry) => entry.body.includes('only on this device')), true);

  unmount(page);
});

test('a gym brand file still imports the name and logo on the share page', async () => {
  localStorage.clear();
  const phone = addJournalEntry(
    blankStudentReport(8),
    {
      date: '2026-10-23',
      className: 'Fundamentals',
      gameTag: '',
      techniques: [],
      partners: '',
      drills: '',
      rolls: '',
      notes: 'only on this device',
    },
    8,
  );
  saveStudentReport(localStorage, phone);
  const page = mount('/student/share?student=1');
  const picker = page.host.querySelector('input[type="file"]') as HTMLInputElement;
  saved.length = 0;
  click(button(page.host, 'Download a sample coach file'));
  assert.equal(saved.length, 1);
  const sampleText = await textOf(saved[0].blob);
  await chooseFile(picker, saved[0].name, sampleText);
  const storedPlan = JSON.parse(localStorage.getItem(COACH_PLAN_STORAGE_KEY) ?? '{}') as { plan?: { title?: string } };
  assert.equal(storedPlan.plan?.title, 'Sample coach plan');

  const logo = 'data:image/png;base64,BBBB';
  const file = buildGymBrandFile({ name: 'Summit Jiu-Jitsu', logo, issuedOn: '2026-10-26', now: 30 });
  await chooseFile(picker, 'advantage-gym-file.json', file);
  assert.match(page.host.textContent ?? '', /Gym name and logo are stored on this device/);
  assert.match(page.host.textContent ?? '', /journal was not changed/);
  assert.equal(readStudentGymLogo(localStorage), logo);
  const savedReport = loadStudentReport(localStorage);
  assert.equal(savedReport.profile.gymName, 'Summit Jiu-Jitsu');
  assert.ok(savedReport.journal.some((entry) => entry.body.includes('only on this device')));
  assert.equal(JSON.parse(localStorage.getItem(COACH_PLAN_STORAGE_KEY) ?? '{}').plan?.title, 'Sample coach plan');

  await chooseFile(picker, 'notes.txt', 'hello from class', 'text/plain');
  assert.match(page.host.querySelector('[role="alert"]')?.textContent ?? '', /This file is not JSON/);
  assert.match(page.host.querySelector('[role="alert"]')?.textContent ?? '', /coach plan or coach feedback/);
  assert.equal(loadStudentReport(localStorage).profile.gymName, 'Summit Jiu-Jitsu');
  assert.equal(readStudentGymLogo(localStorage), logo);

  unmount(page);
});
