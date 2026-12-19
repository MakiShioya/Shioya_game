const { io } = require('socket.io-client');
const URL = process.env.MATCH_URL || 'http://localhost:3911/match-game';
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? 'OK  ' : 'FAIL', m); };
const mk = (cid, room) => new Promise(r => { const s = io(URL, { transports: ['websocket'], forceNew: true }); s.last = {}; s.onAny((e, d) => s.last[e] = d); s.on('connect', () => { s.emit('join room', { roomId: room, clientId: cid }); r(s); }); });
(async () => {
  const room = '7300';
  const a = await mk('ra', room); await wait(150); const b = await mk('rb', room); await wait(150);
  a.emit('lobby ready', 'A'); b.emit('lobby ready', 'B'); await wait(200);
  a.emit('submit lists', { likes: ['a1','a2','a3','a4','a5'], safes: [], dislikes: ['x1','x2','x3'] });
  b.emit('submit lists', { likes: ['b1','b2','b3','b4','b5'], safes: [], dislikes: ['y1','y2','y3'] }); await wait(250);
  const first = a.last['sync game state'].turn === a.id ? a : b, second = first === a ? b : a;
  const fq = first.last['game start'].quizList, sq = second.last['game start'].quizList;
  const fOpp = first === a ? 'b' : 'a', sOpp = first === a ? 'a' : 'b';
  // 先手：正解、後手：ドボン、先手：ドボン
  const i1 = fq.indexOf(fOpp + '1'); first.emit('make guess', { index: i1 }); await wait(150);
  ok(second.last['guess result'].word === fOpp + '1', '相手の画面にも選んだ言葉が届く');
  const i2 = sq.indexOf(sOpp === 'a' ? 'x1' : 'y1'); second.emit('make guess', { index: i2 }); await wait(150);
  const i3 = fq.indexOf(fOpp === 'a' ? 'x2' : 'y2'); first.emit('make guess', { index: i3 }); await wait(150);
  // 先手が再接続
  const cid = first === a ? 'ra' : 'rb';
  first.disconnect(); await wait(150);
  const f2 = await mk(cid, room); await wait(250);
  const rp = f2.last['restore playing'];
  const types = Object.fromEntries((rp.answeredResults || []).map(r => [r.index, r.type]));
  ok(types[i1] === 'correct' && types[i3] === 'dobon', '再接続で結果（正解・ドボン）が戻る ' + JSON.stringify(rp.answeredResults));
  ok(rp.rules && rp.rules.genre, '再接続でルールも戻る');
  console.log(`\n合格 ${pass} / 不合格 ${fail}`); process.exit(fail ? 1 : 0);
})();
