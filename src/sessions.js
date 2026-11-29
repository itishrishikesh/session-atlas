import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

function repositoryInfo(remote) {
  if (!remote) return { repositoryName: '', githubUrl: '' };
  const match = remote.match(/^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https?:\/\/github\.com\/)([^/?#\s]+\/[^/?#\s]+?)(?:\.git)?\/?$/i);
  if (match) return { repositoryName: match[1].replace(/\.git$/i, ''), githubUrl: `https://github.com/${match[1].replace(/\.git$/i, '')}` };
  const name = remote.replace(/\.git$/i, '').replace(/\/$/, '').split(/[/:]/).filter(Boolean).pop() || remote;
  return { repositoryName: name, githubUrl: '' };
}

async function currentRemote(directory) {
  if (!path.isAbsolute(directory)) return '';
  try {
    const { stdout } = await execFileAsync('git', ['-C', directory, 'remote', 'get-url', 'origin'], { timeout: 1500, windowsHide: true });
    return stdout.trim();
  } catch { return ''; }
}

export const defaultRoots = {
  codex: path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions'),
  claude: path.join(os.homedir(), '.claude', 'projects')
};

async function walk(root) {
  const files = [];
  async function visit(dir) {
    let entries;
    try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); }
    catch (error) { if (error.code === 'ENOENT' || error.code === 'EACCES') return; throw error; }
    for (const entry of entries) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) await visit(file);
      else if (entry.isFile() && entry.name.endsWith('.jsonl')) files.push(file);
    }
  }
  await visit(root);
  return files;
}

async function* records(file) {
  const stream = fs.createReadStream(file, { encoding: 'utf8' });
  const lines = readline.createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line) continue;
      try { yield JSON.parse(line); } catch { /* A session may still be writing its last line. */ }
    }
  } finally { lines.close(); stream.destroy(); }
}

function textFrom(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter(Boolean).map(part => {
    if (['text', 'input_text', 'output_text'].includes(part.type)) return part.text || '';
    if (part.type === 'tool_use') return `[Tool call: ${part.name || 'unknown'}]\n${JSON.stringify(part.input || {})}`;
    if (part.type === 'tool_result') return `[Tool result]\n${textFrom(part.content)}`;
    return '';
  }).filter(Boolean).join('\n');
}

function cleanTitle(text) {
  const result = text.replace(/<environment_context>[\s\S]*?<\/environment_context>/g, '')
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!result || /^# AGENTS\.md instructions\b/i.test(result) || /^Here is a list of plugins that are available/i.test(result)) return '';
  return result.slice(0, 140);
}

function eventFrom(record, provider) {
  if (provider === 'codex') {
    if (record.type !== 'response_item') return null;
    const item = record.payload || {};
    if (item.type === 'message' && ['user', 'assistant'].includes(item.role)) {
      return { role: item.role, text: textFrom(item.content), time: record.timestamp };
    }
    if (item.type === 'custom_tool_call' || item.type === 'function_call') {
      return { role: 'tool', text: item.name || 'Tool call', detail: String(item.input || ''), time: record.timestamp };
    }
    if (item.type === 'custom_tool_call_output' || item.type === 'function_call_output') {
      return { role: 'tool', text: `Tool result\n${typeof item.output === 'string' ? item.output : JSON.stringify(item.output || '')}`, time: record.timestamp };
    }
    return null;
  }
  if (!['user', 'assistant'].includes(record.type) || !record.message) return null;
  const content = record.message.content;
  const toolOnly = Array.isArray(content) && content.length > 0 && content.every(part => ['tool_use', 'tool_result'].includes(part.type));
  return { role: toolOnly ? 'tool' : record.type, text: textFrom(content), time: record.timestamp };
}

function idFor(provider, file) {
  return `${provider}-${crypto.createHash('sha256').update(file).digest('hex').slice(0, 20)}`;
}

async function summarize(file, provider, stat) {
  const summary = {
    id: idFor(provider, file), provider, file, sessionId: path.basename(file, '.jsonl'),
    project: '', title: '', startedAt: '', updatedAt: stat.mtime.toISOString(),
    messages: 0, tools: 0, branch: '', source: '', repositoryUrl: '', repositoryName: '', githubUrl: '', commitHash: '', repositorySource: ''
  };
  for await (const record of records(file)) {
    if (provider === 'codex' && record.type === 'session_meta') {
      const meta = record.payload || {};
      summary.sessionId = meta.id || meta.session_id || summary.sessionId;
      summary.project = meta.cwd || summary.project;
      summary.startedAt = meta.timestamp || record.timestamp || summary.startedAt;
      summary.branch = meta.git?.branch || '';
      summary.repositoryUrl = meta.git?.repository_url || '';
      summary.commitHash = meta.git?.commit_hash || '';
      if (summary.repositoryUrl) summary.repositorySource = 'session';
      summary.source = typeof meta.source === 'string' ? meta.source : '';
    }
    if (provider === 'claude') {
      summary.project ||= record.cwd || '';
      summary.startedAt ||= record.timestamp || '';
      summary.sessionId = record.sessionId || summary.sessionId;
      summary.branch ||= record.gitBranch || '';
    }
    const event = eventFrom(record, provider);
    if (!event) continue;
    if (event.role === 'tool') summary.tools++;
    else {
      if (!event.text.trim()) continue;
      summary.messages++;
      if (event.role === 'user' && !summary.title) summary.title = cleanTitle(event.text);
    }
    if (event.time && event.time > summary.updatedAt) summary.updatedAt = event.time;
  }
  summary.title ||= 'Untitled session';
  summary.project ||= 'Unknown project';
  summary.startedAt ||= summary.updatedAt;
  Object.assign(summary, repositoryInfo(summary.repositoryUrl));
  return summary;
}

export class SessionStore {
  constructor(roots = defaultRoots) {
    this.roots = roots;
    this.cache = new Map();
    this.sessions = [];
  }

  async refresh() {
    const discovered = [];
    for (const [provider, root] of Object.entries(this.roots)) {
      for (const file of await walk(root)) discovered.push({ file, provider });
    }
    const next = [];
    for (const { file, provider } of discovered) {
      try {
        const stat = await fs.promises.stat(file);
        const cached = this.cache.get(file);
        if (cached && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs) {
          next.push(cached.summary);
          continue;
        }
        const summary = await summarize(file, provider, stat);
        this.cache.set(file, { size: stat.size, mtimeMs: stat.mtimeMs, summary });
        next.push(summary);
      } catch (error) {
        if (error.code !== 'ENOENT' && error.code !== 'EACCES') console.error(`Could not read ${file}: ${error.message}`);
      }
    }
    for (const file of this.cache.keys()) if (!discovered.some(entry => entry.file === file)) this.cache.delete(file);
    const remotes = new Map();
    for (const session of next) {
      if (session.repositoryUrl || session.project === 'Unknown project') continue;
      if (!remotes.has(session.project)) remotes.set(session.project, await currentRemote(session.project));
      session.repositoryUrl = remotes.get(session.project);
      if (session.repositoryUrl) {
        session.repositorySource = 'current checkout';
        Object.assign(session, repositoryInfo(session.repositoryUrl));
      }
    }
    this.sessions = next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return this.graph();
  }

  graph() {
    const projects = new Map();
    for (const session of this.sessions) {
      const key = session.project;
      if (!projects.has(key)) projects.set(key, { id: key, name: path.basename(key), path: key, sessions: 0, codex: 0, claude: 0, repositoryName: '', repositoryUrl: '', githubUrl: '', repositorySource: '' });
      const project = projects.get(key);
      project.sessions++;
      project[session.provider]++;
      if (!project.repositoryUrl && session.repositoryUrl) {
        project.repositoryName = session.repositoryName;
        project.repositoryUrl = session.repositoryUrl;
        project.githubUrl = session.githubUrl;
        project.repositorySource = session.repositorySource;
      }
    }
    return {
      projects: [...projects.values()].sort((a, b) => b.sessions - a.sessions),
      sessions: this.sessions.map(({ file, ...rest }) => rest),
      roots: this.roots
    };
  }

  async detail(id) {
    const summary = this.sessions.find(session => session.id === id);
    if (!summary) return null;
    const events = [];
    for await (const record of records(summary.file)) {
      const event = eventFrom(record, summary.provider);
      if (!event) continue;
      if (!event.text.trim() && event.role !== 'tool') continue;
      const max = 16000;
      if (event.text.length > max) { event.text = event.text.slice(0, max); event.truncated = true; }
      if (event.detail?.length > max) { event.detail = event.detail.slice(0, max); event.truncated = true; }
      events.push(event);
    }
    return { session: { ...summary, file: undefined }, events };
  }
}
