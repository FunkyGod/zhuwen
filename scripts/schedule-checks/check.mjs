import { execFileSync } from 'node:child_process';
try {
  const out = execFileSync('powershell', ['-NoProfile', '-Command', '[bool](Get-Process LogonUI -ErrorAction SilentlyContinue)'], { encoding: 'utf8' }).trim().toLowerCase();
  if (out === 'true') {
    process.stderr.write('desktop locked: LogonUI running\n');
    process.exit(2);
  }
  process.stdout.write('desktop unlocked\n');
  process.stdout.write('CINDY_PRECHECK_OK\n');
  process.exit(0);
} catch (e) {
  process.stderr.write('lock check failed: ' + (e && e.message) + '\n');
  process.exit(1);
}
