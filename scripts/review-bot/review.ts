/**
 * Read the pull-request diff, build one standing-rules comment, and post or
 * update it. Always exits 0. This bot flags notes and never blocks.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  COMMENT_MARKER,
  MARKER_NAMES,
  extractMarked,
  parseUnifiedDiff,
  renderComment,
  reviewDiff,
  type IosSource,
} from './heuristics.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

type GhComment = { id: number; body: string };

export async function run(env: NodeJS.ProcessEnv = process.env): Promise<void> {
  try {
    const rulesPath = join(root, 'docs/review-bot/REVIEW_RULES.md');
    const rules = readFileSync(rulesPath, 'utf8');
    const diff = loadDiff(env);
    const findings = reviewDiff(parseUnifiedDiff(diff), { iosIndex: loadIosIndex() });
    const body = renderComment({
      findings,
      checklist: extractMarked(rules, MARKER_NAMES.checklist),
      releaseChecklist: extractMarked(rules, MARKER_NAMES.releaseChecklist),
      releaseReason: extractMarked(rules, MARKER_NAMES.releaseReason),
      base: shortSha(env.BASE_SHA || env.BASE_REF || 'main'),
      head: shortSha(env.HEAD_SHA || env.HEAD_REF || 'HEAD'),
    });
    console.log(body);
    appendSummary(body, env);
    await upsertComment(body, env);
  } catch (err) {
    console.error('Standing rules review hit an error and will not fail the check.');
    console.error(err);
    const fallback = [
      COMMENT_MARKER,
      '',
      '## Standing rules review',
      '',
      'The bot hit an error while writing notes. This check stays green. Details are in the job log.',
      '',
    ].join('\n');
    try {
      appendSummary(fallback, env);
    } catch {
      /* the comment is best-effort */
    }
    try {
      await upsertComment(fallback, env);
    } catch (postErr) {
      console.error('Could not post the fallback note.', postErr);
    }
  }
}

function loadDiff(env: NodeJS.ProcessEnv): string {
  if (env.REVIEW_DIFF_FILE) return readFileSync(resolve(env.REVIEW_DIFF_FILE), 'utf8');
  const baseSha = (env.BASE_SHA || '').trim();
  const headSha = (env.HEAD_SHA || '').trim();
  if (baseSha && headSha && !isBlankSha(baseSha) && !isBlankSha(headSha)) {
    const diff = tryGitDiff(`${baseSha}...${headSha}`);
    if (diff !== null) return diff;
  }
  const baseRef = (env.BASE_REF || 'main').replace(/[^A-Za-z0-9._/-]/g, '') || 'main';
  try {
    execFileSync('git', ['fetch', '--no-tags', 'origin', baseRef], { cwd: root, stdio: 'pipe' });
  } catch (err) {
    console.error('Could not fetch the base ref. Trying the diff anyway.');
    console.error(err instanceof Error ? err.message : err);
  }
  return tryGitDiff(`origin/${baseRef}...HEAD`) ?? '';
}

function tryGitDiff(range: string): string | null {
  try {
    return execFileSync('git', ['diff', '--unified=3', '--find-renames', range], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024,
    });
  } catch (err) {
    console.error(`git diff ${range} failed.`);
    console.error(err instanceof Error ? err.message : err);
    return null;
  }
}

function loadIosIndex(): IosSource[] {
  const dir = join(root, 'ios-native');
  if (!existsSync(dir)) return [];
  const out: IosSource[] = [];
  const walk = (current: string) => {
    for (const name of readdirSync(current)) {
      if (name === 'node_modules' || name === '.git') continue;
      const full = join(current, name);
      let info;
      try {
        info = statSync(full);
      } catch {
        continue;
      }
      if (info.isDirectory()) {
        walk(full);
        continue;
      }
      if (!name.endsWith('.swift') || info.size > 400_000) continue;
      const path = relative(root, full).split('\\').join('/');
      try {
        out.push({ path, text: readFileSync(full, 'utf8') });
      } catch {
        /* unreadable source is skipped; the note then says nothing is mapped */
      }
    }
  };
  try {
    walk(dir);
  } catch (err) {
    console.error('Could not read ios-native. Website notes will not list counterparts.');
    console.error(err instanceof Error ? err.message : err);
  }
  return out;
}

function appendSummary(body: string, env: NodeJS.ProcessEnv): void {
  const path = env.GITHUB_STEP_SUMMARY;
  if (!path) return;
  writeFileSync(path, `${body}\n`, { flag: 'a' });
}

async function upsertComment(body: string, env: NodeJS.ProcessEnv): Promise<void> {
  const token = env.GITHUB_TOKEN || env.GH_TOKEN || '';
  const repo = env.GITHUB_REPOSITORY || '';
  if (!token || !repo) {
    console.log('No GitHub token or repository. The note is in the log only.');
    return;
  }
  let pr = cleanPr(env.PR_NUMBER || '');
  if (!pr) pr = await findOpenPr(repo, env.HEAD_REF || '', token);
  if (!pr) {
    console.log('No pull request for this ref. The note is in the log and the job summary.');
    return;
  }
  const comments = await listComments(repo, pr, token);
  const sticky = comments.find((comment) => comment.body.includes(COMMENT_MARKER));
  if (sticky) {
    await gh(token, `/repos/${repo}/issues/comments/${sticky.id}`, 'PATCH', { body });
    console.log(`Updated sticky comment ${sticky.id} on pull request ${pr}.`);
    return;
  }
  await gh(token, `/repos/${repo}/issues/${pr}/comments`, 'POST', { body });
  console.log(`Posted sticky comment on pull request ${pr}.`);
}

async function findOpenPr(repo: string, branch: string, token: string): Promise<string> {
  const head = branch.trim();
  if (!head) return '';
  const owner = repo.split('/')[0];
  if (!owner) return '';
  try {
    const data = await gh(
      token,
      `/repos/${repo}/pulls?state=open&per_page=5&head=${encodeURIComponent(`${owner}:${head}`)}`,
      'GET',
    );
    if (!Array.isArray(data) || data.length === 0) return '';
    const number = (data[0] as { number?: number }).number;
    return number ? String(number) : '';
  } catch (err) {
    console.error('Could not look up an open pull request.');
    console.error(err instanceof Error ? err.message : err);
    return '';
  }
}

async function listComments(repo: string, pr: string, token: string): Promise<GhComment[]> {
  const all: GhComment[] = [];
  let url = `https://api.github.com/repos/${repo}/issues/${pr}/comments?per_page=100`;
  for (let page = 0; page < 10 && url; page += 1) {
    const response = await fetch(url, { headers: ghHeaders(token) });
    if (!response.ok) {
      console.error(`Listing comments failed: ${response.status} ${await response.text()}`);
      return all;
    }
    const data = (await response.json()) as { id?: number; body?: string }[];
    if (Array.isArray(data)) {
      for (const comment of data) {
        if (comment.id) all.push({ id: comment.id, body: comment.body || '' });
      }
    }
    url = nextLink(response.headers.get('link'));
  }
  return all;
}

async function gh(token: string, apiPath: string, method: 'GET' | 'POST' | 'PATCH', body?: unknown): Promise<unknown> {
  const url = apiPath.startsWith('http') ? apiPath : `https://api.github.com${apiPath}`;
  const response = await fetch(url, {
    method,
    headers: {
      ...ghHeaders(token),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`GitHub ${method} ${apiPath} returned ${response.status}: ${await response.text()}`);
  }
  if (response.status === 204) return null;
  return response.json();
}

function ghHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'User-Agent': 'matboard-standing-rules-review',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

function nextLink(header: string | null): string {
  if (!header) return '';
  for (const part of header.split(',')) {
    const match = /<([^>]+)>;\s*rel="next"/.exec(part);
    if (match) return match[1];
  }
  return '';
}

function cleanPr(value: string): string {
  const trimmed = value.trim();
  if (!/^[1-9][0-9]*$/.test(trimmed)) return '';
  return trimmed;
}

function isBlankSha(value: string): boolean {
  return value === 'null' || value === 'undefined';
}

function shortSha(value: string): string {
  const trimmed = value.trim();
  if (/^[0-9a-f]{7,}$/i.test(trimmed)) return trimmed.slice(0, 7);
  return trimmed || 'unknown';
}

function invokedDirectly(): boolean {
  const arg = process.argv[1];
  if (!arg) return false;
  return import.meta.url === pathToFileURL(arg).href;
}

if (invokedDirectly()) {
  run()
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error('Standing rules review hit an error and will not fail the check.');
      console.error(err);
      process.exit(0);
    });
}
