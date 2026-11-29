#!/usr/bin/env node
// Optional media tool. Connects to a local Chrome DevTools port and refuses real session data.
import fs from 'node:fs/promises';

const port = Number(process.env.DEMO_CDP_PORT || 9224);
const url = process.env.DEMO_URL || 'http://127.0.0.1:4318/';
const media = 'docs/media';
const tourFrames = '/tmp/session-atlas-tour-frames';
const dragFrames = '/tmp/session-atlas-drag-frames';
const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = pages.find(item => item.type === 'page');
if (!page) throw new Error('No Chrome page available');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

let nextId = 0;
const pending = new Map();
socket.onmessage = event => {
  const message = JSON.parse(event.data);
  if (pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
};
function send(method, params = {}) {
  return new Promise(resolve => {
    const id = ++nextId;
    pending.set(id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (response.result.exceptionDetails) throw new Error(response.result.exceptionDetails.exception?.description || 'Browser evaluation failed');
  return response.result.result.value;
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function capture(file) {
  const response = await send('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(file, Buffer.from(response.result.data, 'base64'));
}

await fs.mkdir(media, { recursive: true });
await fs.mkdir(tourFrames, { recursive: true });
await fs.mkdir(dragFrames, { recursive: true });
await send('Page.navigate', { url });
await wait(700);
await evaluate("localStorage.setItem('session-atlas-graph-only','false');localStorage.setItem('session-atlas-theme','dark')");
await send('Page.reload');
await wait(900);
const projects = await evaluate('state.data.projects.map(p => p.path)');
if (projects.length !== 3 || projects.some(project => !project.startsWith('/demo/projects/'))) {
  throw new Error('Refusing to capture: browser is not showing the fictional demo fixture');
}

let frame = 0;
async function tour() { await capture(`${tourFrames}/${String(frame++).padStart(3, '0')}.png`); await wait(60); }
await capture(`${media}/overview.png`);
for (let i = 0; i < 12; i++) await tour();
await evaluate("document.querySelector('#graph-only').click()");
await wait(250);
if (!await evaluate("document.body.classList.contains('graph-only')")) throw new Error('Graph only view failed');
await capture(`${media}/graph-only.png`);
for (let i = 0; i < 12; i++) await tour();
const origin = await evaluate('({ scale: state.camera.scale })');
const focal = await evaluate("(() => { const n = state.nodes.find(n => n.type === 'session'); return { id: n.id, x: n.x, y: n.y }; })()");
for (let i = 0; i < 26; i++) {
  const scale = origin.scale + (2.75 - origin.scale) * (i + 1) / 26;
  await evaluate(`state.camera.scale=${scale};state.camera.x=canvas.clientWidth/2-(${focal.x})*${scale};state.camera.y=canvas.clientHeight/2-(${focal.y})*${scale};draw()`);
  await tour();
}
await evaluate("document.querySelector('#theme-toggle').click()");
await wait(200);
await capture(`${media}/zoom-detail.png`);
for (let i = 0; i < 12; i++) await tour();
await evaluate(`showSession(${JSON.stringify(focal.id)})`);
await wait(300);
await capture(`${media}/session-detail.png`);
for (let i = 0; i < 12; i++) await tour();

await evaluate("document.querySelector('#close-detail').click();fit()");
await wait(200);
await evaluate(`(() => { const n=state.nodes.find(n=>n.id===${JSON.stringify(focal.id)});state.camera.scale=1.7;state.camera.x=canvas.clientWidth/2-n.x*1.7;state.camera.y=canvas.clientHeight/2-n.y*1.7;draw(); })()`);
await wait(150);
const start = await evaluate(`(() => { const n=state.nodes.find(n=>n.id===${JSON.stringify(focal.id)});const p=nodePosition(n),r=canvas.getBoundingClientRect();return {x:r.left+state.camera.x+p.x*state.camera.scale,y:r.top+state.camera.y+p.y*state.camera.scale}; })()`);
frame = 0;
async function drag() { await capture(`${dragFrames}/${String(frame++).padStart(3, '0')}.png`); await wait(60); }
for (let i = 0; i < 8; i++) await drag();
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: start.x, y: start.y, button: 'left', clickCount: 1 });
for (let i = 0; i < 30; i++) {
  const t = (i + 1) / 30;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: start.x + 230 * t, y: start.y + 115 * Math.sin(t * Math.PI / 2), button: 'left', buttons: 1 });
  await drag();
}
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: start.x + 230, y: start.y + 115, button: 'left', clickCount: 1 });
for (let i = 0; i < 12; i++) await drag();
socket.close();
console.log('Captured fictional screenshots and video frames. Encode the frames with ffmpeg as described in docs/demo.md.');
