// Starts the Hono server (with reload) and the Vite dev server together.
import { spawn, type ChildProcess } from 'node:child_process';

const env = {
  ...process.env,
  DEV_USER: process.env['DEV_USER'] ?? 'dev',
  ADMINS: process.env['ADMINS'] ?? 'dev',
};

const children: ChildProcess[] = [
  spawn(process.execPath, ['--watch-path=server', '--watch-path=shared', 'server/index.ts'], { stdio: 'inherit', env }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { stdio: 'inherit', env }),
];

function stop(): void {
  for (const child of children) {
    child.kill('SIGTERM');
  }
}

for (const child of children) {
  child.on('exit', (code) => {
    stop();
    process.exitCode = code ?? 0;
  });
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
