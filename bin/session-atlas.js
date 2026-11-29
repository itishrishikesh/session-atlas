#!/usr/bin/env node
import { startServer } from '../src/server.js';

function usage() {
  console.log(`session-atlas — explore local Codex and Claude Code sessions

Usage: session-atlas [--port 4317] [--no-open] [--codex-dir PATH] [--claude-dir PATH]
       session-atlas --help

The server binds to 127.0.0.1. Session files stay on this computer.`);
}

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) { usage(); process.exit(0); }
const options = {};
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--no-open') { options.open = false; continue; }
  if (['--port', '--codex-dir', '--claude-dir'].includes(arg) && args[i + 1]) {
    options[arg.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = args[++i];
    continue;
  }
  console.error(`Unknown or incomplete option: ${arg}`);
  usage();
  process.exit(2);
}
const port = Number(options.port ?? 4317);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('Port must be an integer from 0 to 65535.');
  process.exit(2);
}
try {
  await startServer({ ...options, port });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
