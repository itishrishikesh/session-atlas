#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'session-atlas-demo'));
const projects = [
  { folder: '/demo/projects/nebula-dashboard', repo: 'example/nebula-dashboard', branch: 'feature/activity-map', titles: ['Design the activity map', 'Improve keyboard navigation', 'Review dashboard colors', 'Add export controls', 'Fix chart labels', 'Plan the next release'] },
  { folder: '/demo/projects/orbit-api', repo: 'example/orbit-api', branch: 'main', titles: ['Trace request latency', 'Add API pagination', 'Review authentication flow', 'Write endpoint examples', 'Refactor error handling'] },
  { folder: '/demo/projects/field-notes', repo: 'example/field-notes', branch: 'docs/guide', titles: ['Outline the quick start', 'Organize research notes', 'Draft the project guide', 'Check installation steps'] }
];

let index = 0;
for (const project of projects) {
  for (const title of project.titles) {
    const provider = index % 4 === 3 ? 'claude' : 'codex';
    const id = `demo-${String(++index).padStart(2, '0')}`;
    const timestamp = new Date(Date.UTC(2026, 10, 28, 10 + Math.floor(index / 6), index % 60)).toISOString();
    const records = provider === 'codex' ? [
      { type: 'session_meta', timestamp, payload: { id, cwd: project.folder, git: { branch: project.branch, repository_url: `https://github.com/${project.repo}.git`, commit_hash: 'a1b2c3d4e5f67890' } } },
      { type: 'response_item', timestamp, payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: title }] } },
      { type: 'response_item', timestamp, payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: `Here is a small plan for ${title.toLowerCase()}.` }] } }
    ] : [
      { type: 'user', timestamp, cwd: project.folder, sessionId: id, gitBranch: project.branch, message: { content: title } },
      { type: 'assistant', timestamp, cwd: project.folder, sessionId: id, gitBranch: project.branch, message: { content: [{ type: 'text', text: `Here is a small plan for ${title.toLowerCase()}.` }] } }
    ];
    const directory = provider === 'codex' ? path.join(root, 'codex', '2026', '11', '28') : path.join(root, 'claude', 'demo');
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, `${id}.jsonl`), `${records.map(record => JSON.stringify(record)).join('\n')}\n`);
  }
}
console.log(`Created ${index} fictional sessions in ${root}`);
