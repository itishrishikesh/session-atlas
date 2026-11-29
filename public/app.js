const $ = selector => document.querySelector(selector);
const canvas = $('#graph');
const ctx = canvas.getContext('2d');
const savedTheme = localStorage.getItem('session-atlas-theme');
const savedGroups = localStorage.getItem('session-atlas-folder-groups');
const savedGravity = localStorage.getItem('session-atlas-gravity');
const gravity = savedGravity === null ? 45 : Math.max(0, Math.min(100, Number(savedGravity) || 0));
const state = { data: { projects: [], sessions: [] }, provider: 'all', query: '', project: '', nodes: [], groups: [], positions: { grouped: new Map(), flat: new Map() }, camera: { x: 0, y: 0, scale: 1 }, pointer: null, hovered: null, selected: null, gravity, theme: savedTheme === 'colorful' ? 'colorful' : 'dark', folderGroups: savedGroups !== 'false' };
const darkColors = { codex: '#56c4e8', claude: '#ef9a6c', project: '#b9a2fa' };
const rainbow = ['#ff648c', '#ffae5c', '#f7dd67', '#61dca6', '#5ac9f1', '#8da6ff', '#c58cff', '#fa8ed3'];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let animationTime = 0;
let graphOnly = localStorage.getItem('session-atlas-graph-only') === 'true';

function shortDate(value) { return value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Unknown'; }
function shortPath(value) { return value.replace(/^\/home\/[^/]+/, '~').replace(/^\/Users\/[^/]+/, '~'); }
function element(tag, className, text) { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; }
function copyButton(value, label = 'path') {
  const button = element('button', 'copy-button', '⧉');
  button.type = 'button'; button.title = `Copy ${label}`; button.setAttribute('aria-label', `Copy ${label}`);
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(value);
      button.textContent = '✓'; button.title = 'Copied';
      setTimeout(() => { button.textContent = '⧉'; button.title = `Copy ${label}`; }, 1500);
    } catch { button.title = 'Clipboard unavailable'; }
  };
  return button;
}
function pathRow(value) { const row = element('div', 'path-row'); row.append(element('code', 'detail-path', value), copyButton(value)); return row; }
function gitInfo(item) {
  if (!item.branch && !item.repositoryUrl && !item.commitHash) return null;
  const section = element('section', 'git-info'); section.append(element('h3', '', 'Git'));
  if (item.branch) section.append(element('div', 'git-field', `Branch  ${item.branch}`));
  if (item.repositoryUrl) {
    const row = element('div', 'git-field'); row.append(element('span', 'git-key', item.repositorySource === 'current checkout' ? 'Current remote' : 'Repository'));
    if (item.githubUrl) { const link = element('a', '', item.repositoryName || item.githubUrl); link.href = item.githubUrl; link.target = '_blank'; link.rel = 'noopener noreferrer'; row.append(link); }
    else row.append(element('span', 'git-value', item.repositoryUrl));
    row.append(copyButton(item.repositoryUrl, 'repository URL')); section.append(row);
  }
  if (item.commitHash) section.append(element('div', 'git-field', `Commit  ${item.commitHash.slice(0, 12)}`));
  return section;
}
function visibleSessions() {
  const q = state.query.toLowerCase();
  return state.data.sessions.filter(s => (state.provider === 'all' || s.provider === state.provider) && (!state.project || s.project === state.project) && (!q || `${s.title} ${s.project} ${s.provider} ${s.branch} ${s.repositoryName}`.toLowerCase().includes(q)));
}
function layout() {
  const sessions = visibleSessions();
  if (!state.folderGroups) {
    const ordered = [...sessions].sort((a, b) => a.project.localeCompare(b.project) || a.id.localeCompare(b.id));
    state.groups = [];
    state.nodes = ordered.map((session, index) => {
      const angle = index * 2.399963229728653;
      const radius = 29 * Math.sqrt(index + 1);
      const saved = state.positions.flat.get(session.id);
      const homeX = Math.cos(angle) * radius, homeY = Math.sin(angle) * radius;
      return { type: 'session', id: session.id, project: session.project, x: saved?.x ?? homeX, y: saved?.y ?? homeY, homeX, homeY, vx: 0, vy: 0, r: 7, phase: index * 1.73, colorIndex: index % rainbow.length, session };
    });
    $('#empty').hidden = sessions.length > 0;
    fit();
    return;
  }
  const grouped = new Map();
  for (const session of sessions) { if (!grouped.has(session.project)) grouped.set(session.project, []); grouped.get(session.project).push(session); }
  const projects = [...grouped.keys()].sort((a, b) => grouped.get(b).length - grouped.get(a).length);
  const cols = Math.max(1, Math.ceil(Math.sqrt(projects.length * 1.5)));
  const nodes = [];
  const groups = [];
  projects.forEach((project, index) => {
    const list = grouped.get(project);
    const col = index % cols, row = Math.floor(index / cols);
    const x = col * 430, y = row * 400;
    const rings = Math.ceil(list.length / 16);
    const boundary = 112 + Math.max(0, rings - 1) * 42;
    groups.push({ id: project, x, y, rx: boundary + 24, ry: boundary + 28, colorIndex: index });
    nodes.push({ type: 'project', id: project, x, y, homeX: x, homeY: y, vx: 0, vy: 0, r: 17, phase: index * 1.83, colorIndex: index, label: project.split('/').pop() || project, count: list.length });
    list.forEach((session, i) => {
      const ring = Math.floor(i / 16), within = i % 16, count = Math.min(16, list.length - ring * 16);
      const angle = (within / count) * Math.PI * 2 - Math.PI / 2 + ring * 0.2;
      const radius = 83 + ring * 42;
      nodes.push({ type: 'session', id: session.id, project, x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius, restLength: radius, vx: 0, vy: 0, r: 8.5, phase: i * 1.39 + index * 2.4, colorIndex: index, session });
    });
  });
  for (const node of nodes) { const saved = state.positions.grouped.get(node.id); if (saved) { node.x = saved.x; node.y = saved.y; } }
  state.nodes = nodes;
  state.groups = groups;
  for (const group of groups) updateGroupBounds(group.id);
  $('#empty').hidden = sessions.length > 0;
  fit();
}
function updateGroupBounds(project) {
  const group = state.groups.find(g => g.id === project);
  if (!group) return;
  const members = state.nodes.filter(n => n.id === project || n.project === project);
  if (!members.length) return;
  const minX = Math.min(...members.map(n => n.x)), maxX = Math.max(...members.map(n => n.x));
  const minY = Math.min(...members.map(n => n.y)), maxY = Math.max(...members.map(n => n.y));
  group.x = (minX + maxX) / 2; group.y = (minY + maxY) / 2;
  group.rx = Math.max(75, (maxX - minX) / 2 + 45); group.ry = Math.max(75, (maxY - minY) / 2 + 48);
}
function dragNode(target, clientX, clientY, offsetX, offsetY) {
  const rect = canvas.getBoundingClientRect();
  const positions = state.positions[state.folderGroups ? 'grouped' : 'flat'];
  target.x = (clientX - rect.left - offsetX - state.camera.x) / state.camera.scale;
  target.y = (clientY - rect.top - offsetY - state.camera.y) / state.camera.scale;
  target.vx = 0; target.vy = 0;
  positions.set(target.id, { x: target.x, y: target.y });
  if (state.folderGroups) updateGroupBounds(target.type === 'project' ? target.id : target.project);
}
function tickPhysics(elapsed) {
  if (!state.gravity || reducedMotion.matches || !state.nodes.length) return;
  const step = Math.min(2, Math.max(0.25, elapsed / 32));
  const strength = state.gravity / 100;
  const dragged = state.pointer?.moved ? state.pointer.target?.id : null;
  const forces = new Map(state.nodes.map(node => [node.id, { x: 0, y: 0 }]));
  const roots = new Map(state.nodes.filter(node => node.type === 'project').map(node => [node.id, node]));
  for (const node of state.nodes) {
    const force = forces.get(node.id);
    if (node.type === 'project' || !state.folderGroups) {
      force.x += (node.homeX - node.x) * 0.0025 * strength;
      force.y += (node.homeY - node.y) * 0.0025 * strength;
    } else {
      const root = roots.get(node.project);
      if (!root) continue;
      const dx = node.x - root.x, dy = node.y - root.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const pull = (distance - node.restLength) * 0.008 * strength;
      force.x -= dx / distance * pull; force.y -= dy / distance * pull;
      const rootForce = forces.get(root.id);
      rootForce.x += dx / distance * pull * 0.16; rootForce.y += dy / distance * pull * 0.16;
    }
  }
  const buckets = new Map();
  for (const node of state.nodes) {
    const key = state.folderGroups ? node.project || node.id : 'flat';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(node);
  }
  for (const nodes of buckets.values()) for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const a = nodes[i], b = nodes[j];
    const dx = b.x - a.x, dy = b.y - a.y;
    const distance = Math.max(1, Math.hypot(dx, dy));
    const wanted = a.type === 'project' || b.type === 'project' ? 58 : state.folderGroups ? 31 : 26;
    if (distance >= wanted) continue;
    const push = (wanted - distance) * 0.014 * strength;
    const ux = distance === 1 ? 1 : dx / distance, uy = distance === 1 ? 0 : dy / distance;
    forces.get(a.id).x -= ux * push; forces.get(a.id).y -= uy * push;
    forces.get(b.id).x += ux * push; forces.get(b.id).y += uy * push;
  }
  const positions = state.positions[state.folderGroups ? 'grouped' : 'flat'];
  let moved = false;
  for (const node of state.nodes) {
    if (node.id === dragged) continue;
    const force = forces.get(node.id);
    node.vx = (node.vx + force.x * step) * Math.pow(0.82, step);
    node.vy = (node.vy + force.y * step) * Math.pow(0.82, step);
    if (Math.abs(node.vx) + Math.abs(node.vy) < 0.002) { node.vx = 0; node.vy = 0; continue; }
    node.x += node.vx * step; node.y += node.vy * step;
    if (positions.has(node.id)) positions.set(node.id, { x: node.x, y: node.y });
    moved = true;
  }
  if (moved && state.folderGroups) for (const group of state.groups) updateGroupBounds(group.id);
}
function fit() {
  const nodes = state.nodes;
  if (!nodes.length) { state.camera = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2, scale: 1 }; draw(); return; }
  const minX = Math.min(...nodes.map(n => n.x - 40), ...state.groups.map(g => g.x - g.rx - 24));
  const maxX = Math.max(...nodes.map(n => n.x + 40), ...state.groups.map(g => g.x + g.rx + 24));
  const minY = Math.min(...nodes.map(n => n.y - 65), ...state.groups.map(g => g.y - g.ry - 24));
  const maxY = Math.max(...nodes.map(n => n.y + 65), ...state.groups.map(g => g.y + g.ry + 24));
  const scale = Math.min(1.4, Math.max(0.15, Math.min(canvas.clientWidth / (maxX - minX), canvas.clientHeight / (maxY - minY))));
  state.camera = { x: canvas.clientWidth / 2 - (minX + maxX) / 2 * scale, y: canvas.clientHeight / 2 - (minY + maxY) / 2 * scale, scale };
  draw();
}
function zoomAt(next, x, y) {
  const scale = Math.min(6, Math.max(0.12, next));
  state.camera.x = x - (x - state.camera.x) * scale / state.camera.scale;
  state.camera.y = y - (y - state.camera.y) * scale / state.camera.scale;
  state.camera.scale = scale; draw();
}
function resize() { const dpr = window.devicePixelRatio || 1; canvas.width = Math.max(1, canvas.clientWidth * dpr); canvas.height = Math.max(1, canvas.clientHeight * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw(); }
function nodePosition(node, time = animationTime) {
  if (reducedMotion.matches || (state.pointer?.moved && state.pointer.target?.id === node.id) || state.positions[state.folderGroups ? 'grouped' : 'flat'].has(node.id)) return { x: node.x, y: node.y };
  const speed = time * 0.00045;
  const drift = node.type === 'project' ? 2.4 : 4.2;
  return { x: node.x + Math.sin(speed + node.phase) * drift, y: node.y + Math.cos(speed * 0.77 + node.phase * 1.4) * drift };
}
function blobPath(x, y, rx, ry, phase, time, amplitude = 0.1) {
  const points = [];
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    const angle = i / steps * Math.PI * 2;
    const wave = 1 + (reducedMotion.matches ? 0 : amplitude * (Math.sin(angle * 3 + time * 0.00065 + phase) * 0.6 + Math.cos(angle * 5 - time * 0.00047 + phase) * 0.4));
    points.push({ x: x + Math.cos(angle) * rx * wave, y: y + Math.sin(angle) * ry * wave });
  }
  ctx.beginPath();
  ctx.moveTo((points[0].x + points[1].x) / 2, (points[0].y + points[1].y) / 2);
  for (let i = 1; i <= steps; i++) {
    const point = points[i % steps], next = points[(i + 1) % steps];
    ctx.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
  }
  ctx.closePath();
}
function nodeColor(node) {
  if (state.theme === 'colorful') return rainbow[node.colorIndex % rainbow.length];
  return node.type === 'project' ? darkColors.project : darkColors[node.session.provider];
}
function draw(time = animationTime) {
  animationTime = time;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = state.theme === 'colorful' ? '#536182' : '#273142';
  for (let x = 22; x < width; x += 27) for (let y = 18; y < height; y += 27) { ctx.beginPath(); ctx.arc(x, y, 0.7, 0, Math.PI * 2); ctx.fill(); }
  const { x, y, scale } = state.camera;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  const projectNodes = new Map(state.nodes.filter(n => n.type === 'project').map(n => [n.id, n]));
  for (const group of state.groups) {
    const color = state.theme === 'colorful' ? rainbow[group.colorIndex % rainbow.length] : '#b9a2fa';
    blobPath(group.x, group.y, group.rx, group.ry, group.colorIndex, time, 0.028);
    ctx.globalAlpha = state.selected === group.id ? 0.13 : 0.055;
    ctx.fillStyle = color; ctx.fill();
    ctx.globalAlpha = state.selected === group.id ? 0.78 : 0.46;
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, 1.3 / scale); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const node of state.nodes.filter(n => n.type === 'session')) {
    const root = projectNodes.get(node.project);
    if (!root) continue;
    const a = nodePosition(root, time), b = nodePosition(node, time);
    ctx.strokeStyle = state.theme === 'colorful' ? '#71819e' : '#516075';
    ctx.globalAlpha = state.selected === node.id || state.selected === node.project ? 0.65 : 0.3;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + Math.sin(time * 0.0005 + node.phase) * 5, (a.y + b.y) / 2, b.x, b.y); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const node of state.nodes) {
    const active = state.selected === node.id;
    const hovered = state.hovered === node.id;
    const color = nodeColor(node);
    const position = nodePosition(node, time);
    if (node.type === 'project') {
      ctx.shadowColor = color; ctx.shadowBlur = 22;
      ctx.globalAlpha = 0.25; blobPath(position.x, position.y, 28, 28, node.phase, time); ctx.fillStyle = color; ctx.fill(); ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      blobPath(position.x, position.y, node.r, node.r, node.phase, time, 0.07); ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = active || hovered ? '#fff' : color; ctx.lineWidth = active || hovered ? 2 : 1; ctx.stroke();
      ctx.fillStyle = state.theme === 'colorful' ? '#172032' : '#171827'; ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('⌘', position.x, position.y + 1);
    } else {
      const pulse = reducedMotion.matches ? 0 : Math.sin(time * 0.0018 + node.phase) * 1.3;
      ctx.shadowColor = color; ctx.shadowBlur = active || hovered ? 22 : 10;
      ctx.globalAlpha = active ? 0.28 : 0.11; blobPath(position.x, position.y, 15 + pulse, 15 + pulse, node.phase, time); ctx.fillStyle = color; ctx.fill(); ctx.globalAlpha = 1;
      blobPath(position.x, position.y, node.r + pulse * 0.35 + (active ? 2 : 0), node.r + pulse * 0.35 + (active ? 2 : 0), node.phase, time, 0.16); ctx.fillStyle = color; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = darkColors[node.session.provider]; ctx.lineWidth = state.theme === 'colorful' ? 1.7 : 1; ctx.stroke();
      if (node.session.provider === 'claude') { ctx.fillStyle = state.theme === 'colorful' ? '#20243a' : '#161b25'; ctx.beginPath(); ctx.arc(position.x, position.y, 2.2, 0, Math.PI * 2); ctx.fill(); }
      if (active || hovered) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke(); }
    }
  }
  ctx.restore();
  for (const node of state.nodes) {
    if (node.type !== 'project') continue;
    const p = nodePosition(node, time), sx = x + p.x * scale, sy = y + p.y * scale + node.r * scale + 13;
    if (sx < -100 || sx > width + 100 || sy < -30 || sy > height + 45) continue;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = state.theme === 'colorful' ? '#f8f5ff' : '#e8e9f2'; ctx.font = '600 11px system-ui'; ctx.fillText(node.label.slice(0, 24), sx, sy, 145);
    ctx.fillStyle = state.theme === 'colorful' ? '#b6bfd4' : '#8d98aa'; ctx.font = '10px system-ui'; ctx.fillText(`${node.count} session${node.count === 1 ? '' : 's'}`, sx, sy + 14);
  }
  if (scale >= 1.25) {
    for (const node of state.nodes) {
      if (node.type !== 'session') continue;
      const p = nodePosition(node, time), sx = x + p.x * scale, sy = y + p.y * scale;
      if (sx < -220 || sx > width + 220 || sy < -100 || sy > height + 100) continue;
      const session = node.session, color = nodeColor(node);
      if (scale < 2.35) {
        ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = state.theme === 'colorful' ? '#f8f5ff' : '#e4ebf4';
        ctx.fillText(session.title.slice(0, 26), sx, sy + Math.max(18, 13 * scale), 150);
        continue;
      }
      const wide = 190, left = sx + 15, top = sy - 20;
      ctx.fillStyle = state.theme === 'colorful' ? 'rgba(38,36,69,.94)' : 'rgba(27,37,51,.94)';
      ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(left, top, wide, scale >= 3.5 ? 100 : 71, 9); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillStyle = color; ctx.font = '700 10px system-ui'; ctx.fillText(session.provider.toUpperCase(), left + 10, top + 9);
      ctx.fillStyle = '#f4f5fb'; ctx.font = '600 11px system-ui'; ctx.fillText(session.title.slice(0, 28), left + 10, top + 28, wide - 20);
      ctx.fillStyle = '#b6c2d2'; ctx.font = '10px system-ui'; ctx.fillText(`${shortDate(session.startedAt)}  ·  ${session.messages} messages  ·  ${session.tools} tools`, left + 10, top + 49, wide - 20);
      if (scale >= 3.5) {
        ctx.fillText(session.branch ? `⑂ ${session.branch.slice(0, 24)}` : 'No branch recorded', left + 10, top + 69, wide - 20);
        if (session.repositoryName) ctx.fillText(session.repositoryName.slice(0, 29), left + 10, top + 84, wide - 20);
      }
    }
  }
}
function locate(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const px = clientX - rect.left, py = clientY - rect.top;
  let nearest = null, distance = Infinity;
  for (const n of state.nodes) {
    const p = nodePosition(n);
    const sx = state.camera.x + p.x * state.camera.scale, sy = state.camera.y + p.y * state.camera.scale;
    const gap = Math.hypot(px - sx, py - sy);
    if (gap < Math.max(n.type === 'project' ? 14 : 11, n.r * state.camera.scale + 5) && gap < distance) { nearest = n; distance = gap; }
  }
  if (nearest) return nearest;
  for (const n of [...state.nodes].reverse()) {
    if (n.type === 'session' && state.camera.scale >= 2.35) {
      const p = nodePosition(n);
      const sx = state.camera.x + p.x * state.camera.scale, sy = state.camera.y + p.y * state.camera.scale;
      if (px >= sx + 15 && px <= sx + 205 && py >= sy - 20 && py <= sy + (state.camera.scale >= 3.5 ? 80 : 51)) return n;
    }
  }
  return null;
}
function groupAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = (clientX - rect.left - state.camera.x) / state.camera.scale, y = (clientY - rect.top - state.camera.y) / state.camera.scale;
  const group = [...state.groups].reverse().find(g => ((x - g.x) / g.rx) ** 2 + ((y - g.y) / g.ry) ** 2 <= 1);
  return group?.id || null;
}
function renderProjectList() {
  const list = $('#project-list'); list.replaceChildren();
  for (const project of state.data.projects) {
    const entry = element('div', 'project-entry');
    const row = element('button', `project-row${state.project === project.path ? ' selected' : ''}`);
    const icon = element('span', 'project-icon', '⌘');
    const name = element('span', 'project-name'); name.append(element('strong', '', project.name), element('small', '', shortPath(project.path)));
    row.append(icon, name, element('span', 'project-count', String(project.sessions)));
    row.onclick = () => { state.project = state.project === project.path ? '' : project.path; renderProjectList(); layout(); showProject(project.path); };
    entry.append(row, copyButton(project.path)); list.append(entry);
  }
}
function showProject(projectPath) {
  const project = state.data.projects.find(p => p.path === projectPath); if (!project) return;
  state.selected = projectPath; draw(); $('#detail').hidden = false; $('#detail-kind').textContent = 'PROJECT';
  const body = $('#detail-body'); body.replaceChildren();
  body.append(element('div', 'detail-provider', '⌘  PROJECT'), element('h2', '', project.name), pathRow(project.path));
  const meta = element('div', 'detail-meta'); meta.append(element('span', '', `${project.sessions} sessions`), element('span', '', `${project.codex} Codex`), element('span', '', `${project.claude} Claude`)); body.append(meta);
  const projectGit = gitInfo(project); if (projectGit) body.append(projectGit);
  body.append(element('h3', '', 'Sessions'));
  for (const session of state.data.sessions.filter(s => s.project === projectPath)) {
    const button = element('button', 'detail-session'); button.append(element('span', `provider-mark ${session.provider}`, '●'), element('span', '', session.title));
    button.onclick = () => showSession(session.id); body.append(button);
  }
}
async function showSession(id) {
  state.selected = id; draw(); $('#detail').hidden = false; $('#detail-kind').textContent = 'SESSION';
  const body = $('#detail-body'); body.replaceChildren(element('p', 'loading', 'Loading session…'));
  try {
    const response = await fetch(`/api/session/${encodeURIComponent(id)}`); if (!response.ok) throw new Error('Unable to load session');
    const { session, events } = await response.json(); if (state.selected !== id) return;
    body.replaceChildren();
    body.append(element('div', `detail-provider ${session.provider}`, `${session.provider === 'codex' ? '●  CODEX' : '●  CLAUDE CODE'}`), element('h2', '', session.title), pathRow(session.project));
    const meta = element('div', 'detail-meta'); meta.append(element('span', '', shortDate(session.startedAt)), element('span', '', `${session.messages} messages`), element('span', '', `${session.tools} tools`)); body.append(meta);
    const sessionGit = gitInfo(session); if (sessionGit) body.append(sessionGit);
    body.append(element('h3', '', 'Conversation'));
    for (const event of events) {
      const item = element('article', `message ${event.role}`);
      const header = element('div', 'message-head'); header.append(element('strong', '', event.role === 'user' ? 'You' : event.role === 'assistant' ? 'Assistant' : 'Tool'), element('time', '', event.time ? new Date(event.time).toLocaleTimeString() : ''));
      item.append(header, element('pre', '', event.text));
      if (event.detail) { const details = element('details'); details.append(element('summary', '', 'Tool input'), element('pre', '', event.detail)); item.append(details); }
      if (event.truncated) item.append(element('small', 'truncated', 'Long content truncated in this view'));
      body.append(item);
    }
    if (!events.length) body.append(element('p', 'muted', 'No readable conversation messages in this session.'));
  } catch (error) { body.replaceChildren(element('p', 'muted', error.message)); }
}
function counts() {
  const sessions = state.data.sessions;
  $('#stat-sessions').textContent = $('#all-count').textContent = sessions.length;
  $('#stat-projects').textContent = $('#project-count').textContent = state.data.projects.length;
  $('#stat-codex').textContent = $('#codex-count').textContent = sessions.filter(s => s.provider === 'codex').length;
  $('#stat-claude').textContent = $('#claude-count').textContent = sessions.filter(s => s.provider === 'claude').length;
  $('#source-count').textContent = '2';
}
async function load(refresh = false) {
  const button = $('#refresh'); button.disabled = true; button.classList.add('spinning');
  try { const response = await fetch(refresh ? '/api/refresh' : '/api/graph'); if (!response.ok) throw new Error('Could not load sessions'); state.data = await response.json(); counts(); renderProjectList(); layout(); $('#updated-label').textContent = `Updated ${new Date().toLocaleTimeString()}`; }
  catch (error) { $('#updated-label').textContent = error.message; }
  finally { button.disabled = false; button.classList.remove('spinning'); }
}
canvas.addEventListener('pointerdown', event => {
  if (state.pointer) return;
  const target = locate(event.clientX, event.clientY);
  const rect = canvas.getBoundingClientRect();
  const p = target ? nodePosition(target) : null;
  canvas.setPointerCapture(event.pointerId);
  state.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false, target, group: target ? null : groupAt(event.clientX, event.clientY), offsetX: p ? event.clientX - rect.left - state.camera.x - p.x * state.camera.scale : 0, offsetY: p ? event.clientY - rect.top - state.camera.y - p.y * state.camera.scale : 0 };
  state.hovered = target?.id || null;
  canvas.style.cursor = 'grabbing';
});
canvas.addEventListener('pointermove', event => {
  if (!state.pointer) { state.hovered = locate(event.clientX, event.clientY)?.id || null; canvas.style.cursor = state.hovered ? 'grab' : 'default'; draw(); return; }
  if (event.pointerId !== state.pointer.id) return;
  const pointer = state.pointer;
  const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
  if (Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 3) pointer.moved = true;
  if (pointer.moved) {
    if (pointer.target) dragNode(pointer.target, event.clientX, event.clientY, pointer.offsetX, pointer.offsetY);
    else { state.camera.x += dx; state.camera.y += dy; }
  }
  pointer.x = event.clientX; pointer.y = event.clientY; draw();
});
canvas.addEventListener('pointerup', event => {
  if (!state.pointer || event.pointerId !== state.pointer.id) return;
  const { moved, target, group } = state.pointer;
  state.pointer = null; canvas.style.cursor = 'grab';
  if (!moved) { if (target) target.type === 'project' ? showProject(target.id) : showSession(target.id); else if (group) showProject(group); }
  draw();
});
canvas.addEventListener('pointercancel', event => { if (state.pointer?.id === event.pointerId) { state.pointer = null; canvas.style.cursor = 'grab'; draw(); } });
canvas.addEventListener('pointerleave', () => { if (!state.pointer) { state.hovered = null; draw(); } });
canvas.addEventListener('wheel', event => { event.preventDefault(); const rect = canvas.getBoundingClientRect(); zoomAt(state.camera.scale * (event.deltaY < 0 ? 1.12 : 1 / 1.12), event.clientX - rect.left, event.clientY - rect.top); }, { passive: false });
$('#search').addEventListener('input', event => { state.query = event.target.value.trim(); layout(); });
document.addEventListener('keydown', event => { if (event.key === '/' && document.activeElement !== $('#search')) { event.preventDefault(); $('#search').focus(); } if (event.key === 'Escape') { $('#detail').hidden = true; state.selected = null; draw(); } });
document.querySelectorAll('.filter').forEach(button => button.onclick = () => { state.provider = button.dataset.provider; document.querySelectorAll('.filter').forEach(b => b.classList.toggle('active', b === button)); layout(); });
$('#refresh').onclick = () => load(true);
function syncAppearance() {
  document.body.dataset.theme = state.theme;
  $('#folder-toggle').setAttribute('aria-pressed', String(state.folderGroups));
  $('#theme-toggle').setAttribute('aria-pressed', String(state.theme === 'colorful'));
  $('#theme-name').textContent = 'Colorful theme';
  draw();
}
$('#folder-toggle').onclick = () => {
  state.folderGroups = !state.folderGroups;
  localStorage.setItem('session-atlas-folder-groups', String(state.folderGroups));
  syncAppearance();
  layout();
};
$('#theme-toggle').onclick = () => {
  state.theme = state.theme === 'dark' ? 'colorful' : 'dark';
  localStorage.setItem('session-atlas-theme', state.theme);
  syncAppearance();
};
$('#fit').onclick = $('#reset-view').onclick = () => fit();
$('#zoom-in').onclick = () => zoomAt(state.camera.scale * 1.25, canvas.clientWidth / 2, canvas.clientHeight / 2);
$('#zoom-out').onclick = () => zoomAt(state.camera.scale / 1.25, canvas.clientWidth / 2, canvas.clientHeight / 2);
$('#gravity').value = String(state.gravity);
$('#gravity-value').textContent = `${state.gravity}%`;
$('#gravity').oninput = event => {
  state.gravity = Number(event.target.value);
  $('#gravity-value').textContent = `${state.gravity}%`;
  localStorage.setItem('session-atlas-gravity', String(state.gravity));
  if (!state.gravity) for (const node of state.nodes) { node.vx = 0; node.vy = 0; }
  draw();
};
function syncGraphView() {
  document.body.classList.toggle('graph-only', graphOnly || Boolean(document.fullscreenElement));
  $('#graph-only').setAttribute('aria-pressed', String(graphOnly));
  $('#graph-only').title = graphOnly ? 'Exit graph only view' : 'Graph only view';
  $('#fullscreen').setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));
  $('#fullscreen').title = document.fullscreenElement ? 'Exit full screen' : 'Full screen graph';
  requestAnimationFrame(fit);
}
$('#graph-only').onclick = () => { graphOnly = !graphOnly; localStorage.setItem('session-atlas-graph-only', String(graphOnly)); syncGraphView(); };
$('#fullscreen').onclick = async () => { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); };
document.addEventListener('fullscreenchange', syncGraphView);
$('#close-detail').onclick = () => { $('#detail').hidden = true; state.selected = null; draw(); };
new ResizeObserver(resize).observe(canvas);
let lastFrame = 0;
function animate(time) {
  if (!document.hidden && !reducedMotion.matches && time - lastFrame >= 32) { tickPhysics(time - lastFrame); draw(time); lastFrame = time; }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
reducedMotion.addEventListener('change', () => draw());
syncAppearance();
syncGraphView();
load();
