const { io } = require('socket.io-client');
const URL = process.env.MATCH_URL || 'http://localhost:3911/match-game';
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? 'OK  ' : 'FAIL', m); };
const mk = (cid, room) => new Promise(r => { const s = io(URL, { transports: ['websocket'], forceNew: true }); s.cid = cid; s.last = {}; s.onAny((e, d) => s.last[e] = d); s.on('connect', () => { s.emit('join room', { roomId: room, clientId: cid }); r(s); }); });
const room = '7500';
const LA = { likes: ['a1','a2','a3'], safes: [], dislikes: ['x1','x2','x3'] };
const LB = { likes: ['b1','b2','b3'], safes: [], dislikes: ['y1','y2','y3'] };
async function playOne(a, b, rules) {
  if (rules) { a.emit('update rule', { playerName: 'A', rules }); await wait(150); }
  a.emit('lobby ready', 'A'); b.emit('lobby ready', 'B'); await wait(250);
  a.emit('submit lists', LA); b.emit('submit lists', LB); await wait(300);
  const st = a.last['sync game state'];
  const first = st.turn === a.id ? a : b, second = first === a ? b : a;
  // 先手がドボン（ライフ1→0）→ 後手のチャンス → 後手もドボンで終局
  const fq = first.last['game start'].quizList, sq = second.last['game start'].quizList;
  first.emit('make guess', { index: fq.findIndex(w => /^[xy]/.test(w)) }); await wait(200);
  second.emit('make guess', { index: sq.findIndex(w => /^[xy]/.test(w)) }); await wait(200);
  return { firstCid: first.cid, over: a.last['guess result'].isGameOver };
}
(async () => {
  let a = await mk('mA', room); await wait(150); let b = await mk('mB', room); await wait(150);
  const g1 = await playOne(a, b, { genre: 'くだもの', likesCount: 3, safesCount: 0, dislikesCount: 3, lives: 1 });
  ok(g1.over, '1戦目が終わる（先手 ' + g1.firstCid + '）');
  // 2人とも結果画面へ（切断）→「もう一度遊ぶ」で同じ席番号で入り直す。後から押したほう（先手だった人）が先に入る場合も試す
  a.disconnect(); b.disconnect(); await wait(200);
  const firstWasA = g1.firstCid === 'mA';
  const early = await mk(firstWasA ? 'mA' : 'mB', room); await wait(200);
  ok(early.last['room updated'].status === 'lobby' && early.last['room updated'].rules.genre === 'くだもの', '入り直すと前のルールのロビー');
  const late = await mk(firstWasA ? 'mB' : 'mA', room); await wait(200);
  a = early.cid === 'mA' ? early : late; b = early.cid === 'mA' ? late : early;
  const g2 = await playOne(a, b, null);
  ok(g2.over && g2.firstCid !== g1.firstCid, '2戦目は先手が交代（1戦目 ' + g1.firstCid + ' → 2戦目 ' + g2.firstCid + '）');
  a.disconnect(); b.disconnect(); await wait(200);
  a = await mk('mA', room); await wait(150); b = await mk('mB', room); await wait(150);
  const g3 = await playOne(a, b, null);
  ok(g3.firstCid === g1.firstCid, '3戦目はまた交代（' + g3.firstCid + '）');
  console.log(`\n合格 ${pass} / 不合格 ${fail}`); process.exit(fail ? 1 : 0);
})();
