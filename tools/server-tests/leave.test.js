const { io } = require('socket.io-client');
const URL = process.env.MATCH_URL || 'http://localhost:3911/match-game';
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? 'OK  ' : 'FAIL', m); };
function client(cid) {
  const s = io(URL, { transports: ['websocket'], forceNew: true });
  s.last = {}; s.onAny((e, d) => s.last[e] = d); s.cid = cid;
  return new Promise(r => s.on('connect', () => r(s)));
}
const join = (s, room) => s.emit('join room', { roomId: room, clientId: s.cid });
async function setup(room) {
  const a = await client(room+'a'); join(a, room); await wait(150);
  const b = await client(room+'b'); join(b, room); await wait(150);
  a.emit('update rule', { playerName: 'A' }); b.emit('update rule', { playerName: 'B' }); await wait(100);
  a.emit('lobby ready', 'A'); b.emit('lobby ready', 'B'); await wait(200);
  return [a, b];
}
const L = { likes: ['a1','a2','a3','a4','a5'], safes: [], dislikes: ['x1','x2','x3'] };
const M = { likes: ['b1','b2','b3','b4','b5'], safes: [], dislikes: ['y1','y2','y3'] };
(async () => {
  // 1) 入力中の退室
  let [a, b] = await setup('7001');
  ok(!!a.last['start inputting'], '入力画面へ');
  let acked = false;
  a.emit('leave room', () => { acked = true; }); await wait(200);
  ok(acked, '退室の返事が来る');
  ok(b.last['opponent left'] && b.last['opponent left'].name === 'A', '入力中：相手に「Aが退室」が届く');
  // 同じ番号に入り直すと新しいロビー
  const c = await client('7001c'); join(c, '7001'); await wait(200);
  ok(c.last['room updated'] && c.last['room updated'].status === 'lobby', '退室後の部屋は新しいロビーになる');
  a.disconnect(); b.disconnect(); c.disconnect();

  // 2) ゲーム中の切断 → 相手に disconnected、戻ると解除
  [a, b] = await setup('7002');
  a.emit('submit lists', L); b.emit('submit lists', M); await wait(250);
  ok(!!a.last['game start'], 'ゲーム開始');
  const bid = b.id;
  b.disconnect(); await wait(200);
  const pl = Object.values(a.last['room updated'].players).find(p => p.name === 'B');
  ok(pl && pl.disconnected === true && a.last['room updated'].status === 'playing', 'ゲーム中：相手の切断が disconnected として届く');
  const b2 = await client('7002b'); join(b2, '7002'); await wait(250);
  const pl2 = Object.values(a.last['room updated'].players).find(p => p.name === 'B');
  ok(pl2 && pl2.disconnected === false, '相手が戻ると disconnected が外れる');
  ok(!!b2.last['restore playing'], '戻った側はゲームに復帰');

  // 3) ゲーム中の退室
  b2.emit('leave room'); await wait(200);
  ok(a.last['opponent left'] && a.last['opponent left'].name === 'B', 'ゲーム中：相手に「Bが退室」が届く');
  a.emit('make guess', { index: 0 }); await wait(150);
  ok(!a.last['guess result'], '退室後はもう選べない');

  // 4) ロビーでの leave room は何もしない（返事だけ）
  const d = await client('7003d'); join(d, '7003'); await wait(150);
  let ack2 = false; d.emit('leave room', () => ack2 = true); await wait(150);
  ok(ack2 && d.last['room updated'].status === 'lobby', 'ロビーでは退室で何も壊れない');

  console.log(`\n合格 ${pass} / 不合格 ${fail}`);
  process.exit(fail ? 1 : 0);
})();
