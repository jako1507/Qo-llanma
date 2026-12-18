// Setup + check. Says exactly what is missing and the command that installs it.
//   npm run setup    installs what it can (the voice package, the render browser), then checks everything
//   npm run doctor   only checks
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os';
import { findPython, hasVoice, ensureVoice } from './py.mjs';
const win = process.platform === 'win32', mac = process.platform === 'darwin', setup = process.argv.includes('--setup'); let bad = 0;
const row = (ok, name, fix) => { console.log(`${ok ? '  ok   ' : 'MISSING'}  ${name}${ok ? '' : '\n           fix: ' + fix}`); if (!ok) bad++; };
const has = (cmd, a = ['-version']) => { try { return spawnSync(cmd, a, { stdio: 'ignore' }).status === 0; } catch { return false; } };
const chromeOk = async () => { try { const p = (await import('puppeteer')).default; return !!process.env.CHROME_PATH || fs.existsSync(await p.executablePath()); } catch { return false; } };
if (setup) {
  if (findPython()) ensureVoice();
  if (fs.existsSync('node_modules/puppeteer') && !(await chromeOk())) { console.log('downloading the render browser (about 170 MB, once) ...'); spawnSync(win ? 'npx.cmd' : 'npx', ['puppeteer', 'browsers', 'install', 'chrome'], { stdio: 'inherit', shell: win }); }
}
console.log(`\ncomputer: ${os.type()} ${os.arch()}, ${os.cpus().length} cores, ${(os.totalmem() / 1e9).toFixed(0)} GB memory`);
row(+process.versions.node.split('.')[0] >= 20, `Node.js 20+ (found ${process.versions.node})`, mac ? 'brew install node' : 'winget install OpenJS.NodeJS.LTS');
row(has('ffmpeg'), 'ffmpeg', mac ? 'brew install ffmpeg' : win ? 'winget install Gyan.FFmpeg   (then open a new terminal)' : 'sudo apt install ffmpeg');
row(!!findPython(), 'Python 3.9+', mac ? 'brew install python' : win ? 'winget install Python.Python.3.12   (then open a new terminal)' : 'sudo apt install python3 python3-venv');
row(hasVoice(), 'edge-tts, the free voice (in .venv)', 'npm run setup');
row(fs.existsSync('node_modules/three') && fs.existsSync('node_modules/puppeteer') && fs.existsSync('node_modules/@fontsource/fredoka'), 'npm packages (three.js, puppeteer, caption font)', 'npm install');
row(await chromeOk(), 'Chrome for rendering', 'npm run setup      (or: npx puppeteer browsers install chrome)');
row(fs.existsSync('models/manA.glb') && fs.existsSync('tex/oak_col.jpg'), 'bundled models and textures', 'copy the whole kit/ folder again (models/ and tex/ are missing)');
console.log(bad ? `\n${bad} thing(s) to fix. Run each fix, then "npm run setup" again.` : '\nAll set. Next: npm run stills');
process.exit(bad ? 1 : 0);
