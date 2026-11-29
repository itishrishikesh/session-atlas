import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { SessionStore } from '../src/sessions.js';
import { startServer } from '../src/server.js';

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'session-atlas-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const codex = path.join(root, 'codex', '2026', '11', '29');
  const claude = path.join(root, 'claude', 'project');
  await fs.mkdir(codex, { recursive: true });
  await fs.mkdir(claude, { recursive: true });
  await fs.writeFile(path.join(codex, 'rollout.jsonl'), [
    { type: 'session_meta', timestamp: '2026-11-29T10:00:00Z', payload: { id: 'codex-1', cwd: '/work/one', git: { branch: 'main', repository_url: 'git@github.com:example/atlas.git', commit_hash: 'abcdef1234567890' } } },
    { type: 'response_item', timestamp: '2026-11-29T10:00:30Z', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context><cwd>/work/one</cwd></environment_context>' }] } },
    { type: 'response_item', timestamp: '2026-11-29T10:01:00Z', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Fix the login bug' }] } },
    { type: 'response_item', timestamp: '2026-11-29T10:02:00Z', payload: { type: 'custom_tool_call', name: 'exec_command', input: '{"cmd":"ls"}' } },
    { type: 'response_item', timestamp: '2026-11-29T10:02:30Z', payload: { type: 'custom_tool_call_output', output: 'file.txt' } },
    { type: 'response_item', timestamp: '2026-11-29T10:03:00Z', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Fixed it.' }] } }
  ].map(x => JSON.stringify(x)).join('\n') + '\n{partial');
  await fs.writeFile(path.join(claude, 'claude-1.jsonl'), [
    { type: 'file-history-snapshot' },
    { type: 'user', timestamp: '2026-11-29T09:00:00Z', cwd: '/work/one', sessionId: 'claude-1', message: { content: 'Review this code' } },
    { type: 'assistant', timestamp: '2026-11-29T09:01:00Z', cwd: '/work/one', sessionId: 'claude-1', message: { content: [{ type: 'text', text: 'Looks good.' }] } },
    { type: 'assistant', timestamp: '2026-11-29T09:02:00Z', cwd: '/work/one', sessionId: 'claude-1', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'src/a.js' } }] } }
  ].map(x => JSON.stringify(x)).join('\n'));
  return { codex: path.join(root, 'codex'), claude: path.join(root, 'claude') };
}

test('discovers and groups Codex and Claude sessions, including incomplete logs', async t => {
  const store = new SessionStore(await fixture(t));
  const graph = await store.refresh();
  assert.equal(graph.projects.length, 1);
  assert.equal(graph.projects[0].sessions, 2);
  assert.deepEqual(new Set(graph.sessions.map(s => s.title)), new Set(['Fix the login bug', 'Review this code']));
  const codexSummary = graph.sessions.find(s => s.provider === 'codex');
  const claudeSummary = graph.sessions.find(s => s.provider === 'claude');
  assert.equal(codexSummary.githubUrl, 'https://github.com/example/atlas');
  assert.equal(codexSummary.repositoryName, 'example/atlas');
  assert.equal(codexSummary.commitHash, 'abcdef1234567890');
  assert.equal(graph.projects[0].githubUrl, 'https://github.com/example/atlas');
  const detail = await store.detail(codexSummary.id);
  assert.deepEqual(detail.events.map(e => e.role), ['user', 'user', 'tool', 'tool', 'assistant']);
  assert.equal(detail.events[2].detail, '{"cmd":"ls"}');
  const claude = await store.detail(claudeSummary.id);
  assert.equal(claude.events.at(-1).role, 'tool');
  assert.match(claude.events.at(-1).text, /Tool call: Read/);
  assert.equal((await store.refresh()).sessions.length, 2);
});

test('local server serves the graph and hides source file paths', async t => {
  const roots = await fixture(t);
  const server = await startServer({ port: 0, open: false, codexDir: roots.codex, claudeDir: roots.claude });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const graphResponse = await fetch(`${base}/api/graph`);
  const graph = await graphResponse.json();
  assert.equal(graph.sessions.length, 2);
  assert.ok(graph.sessions.every(s => !('file' in s)));
  const detail = await (await fetch(`${base}/api/session/${graph.sessions.find(s => s.provider === 'codex').id}`)).json();
  assert.equal(detail.events[1].text, 'Fix the login bug');
  assert.equal((await fetch(`${base}/`)).status, 200);
  assert.equal((await fetch(`${base}/does-not-exist`)).status, 404);
});
