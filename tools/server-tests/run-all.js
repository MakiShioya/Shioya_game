// まとめて実行：node run-all.js（先にしおや将棋のフォルダで PORT=3911 node server.js を起動しておく）
const { execFileSync } = require('child_process');
const files = ['basic', 'leave', 'restore', 'rematch', 'lobby'].map(n => `${n}.test.js`);
let failed = 0;
for (const f of files) {
  console.log(`\n=== ${f} ===`);
  try { console.log(execFileSync('node', [f], { cwd: __dirname, encoding: 'utf-8' }).trim()); }
  catch (e) { failed++; console.log((e.stdout || '').trim()); }
}
console.log(failed ? `\n${failed} 個のファイルで不合格あり` : '\nすべて合格');
process.exit(failed ? 1 : 0);
