// Python helper. The free voice (edge-tts) lives in a private .venv folder inside the project, so nothing is installed system-wide
// and Homebrew/Windows Python restrictions do not matter.   node tools/py.mjs voice.py
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
export function findPython() {
  for (const [cmd, pre] of [['python3', []], ['python', []], ['py', ['-3']]]) { try { const r = spawnSync(cmd, [...pre, '-c', 'import sys; print(sys.version_info[0] * 100 + sys.version_info[1])'], { encoding: 'utf8' }); if (r.status === 0 && +r.stdout.trim() >= 309) return [cmd, pre]; } catch {} }
  return null;
}
export const venvPython = () => path.resolve(process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python');
export const hasVoice = () => fs.existsSync(venvPython()) && spawnSync(venvPython(), ['-c', 'import edge_tts'], { stdio: 'ignore' }).status === 0;
export function ensureVoice() {
  if (hasVoice()) return true;
  const py = findPython();
  if (!py) { console.error('\nERROR: Python 3.9 or newer was not found.\n  Mac:      brew install python\n  Windows:  winget install Python.Python.3.12   (then open a new terminal)\n'); return false; }
  console.log('setting up the free voice (edge-tts) in .venv, once, about 20 s ...');
  if (!fs.existsSync(venvPython()) && spawnSync(py[0], [...py[1], '-m', 'venv', '.venv'], { stdio: 'inherit' }).status !== 0) { console.error('\nERROR: could not create .venv. On Linux: sudo apt install python3-venv\n'); return false; }
  if (spawnSync(venvPython(), ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', 'edge-tts'], { stdio: 'inherit' }).status !== 0) { console.error('\nERROR: could not install edge-tts (is the internet on?). Try again: npm run setup\n'); return false; }
  return hasVoice();
}
if (process.argv[1] && process.argv[1].endsWith('py.mjs')) {
  if (!ensureVoice()) process.exit(1);
  const r = spawnSync(venvPython(), process.argv.slice(2), { stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }); process.exit(r.status ?? 1);
}
