// ロビーのルール変更と、離れている間に相手がやめたときの知らせ（2026-12-20）
const { io } = require('socket.io-client');
const URL = process.env.MATCH_URL || 'http://localhost:3911/match-game';
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? 'OK  ' : 'FAIL', m); };
const mk = (cid, room) => new Promise(r => { const s = io(URL, { transports: ['websocket'], forceNew: true }); s.cid = cid; s.last = {}; s.onAny((e, d) => s.last[e] = d); s.on('connect', () => { s.emit('join room', { roomId: room, clientId: cid }); r(s); }); });
const R = (likes) => ({ genre: '食べ物', likesCount: likes, safesCount: 0, dislikesCount: 3, lives: 2 });
(async () => {
  // 1) ゲストが準備OK → マスターがルールを変える → ゲストの準備OKが取り消される
  const m = await mk('lm', '7700'); await wait(150); const g = await mk('lg', '7700'); await wait(150);
  g.emit('lobby ready', 'G'); await wait(150);
  ok(m.last['room updated'].players[g.id].lobbyReady === true, 'ゲストが準備OK');
  m.emit('update rule', { playerName: 'M', rules: R(4) }); await wait(150);
  ok('rules changed' in g.last, 'ゲストに rules changed が届く');
  ok(m.last['room updated'].players[g.id].lobbyReady === false, 'ゲストの準備OKが取り消される');
  // 同じルールを送り直しても取り消さない（名前の入力のたびに送られるため）
  g.emit('lobby ready', 'G'); await wait(150); delete g.last['rules changed'];
  m.emit('update rule', { playerName: 'Mx', rules: R(4) }); await wait(150);
  ok(!('rules changed' in g.last) && m.last['room updated'].players[g.id].lobbyReady === true, 'ルールが同じなら準備OKはそのまま');
  // マスターが準備OKの後はルールを変えられない
  m.emit('lobby ready', 'M'); await wait(200);
  ok(!!m.last['start inputting'] && m.last['start inputting'].likesCount === 4, '2人とも準備OKで入力へ（好き4個）');
  m.disconnect(); g.disconnect(); await wait(150);

  const m2 = await mk('lm2', '7701'); await wait(150); const g2 = await mk('lg2', '7701'); await wait(150);
  m2.emit('lobby ready', 'M'); await wait(100);
  m2.emit('update rule', { playerName: 'M', rules: R(7) }); await wait(150);
  ok(m2.last['room updated'].rules.likesCount === 5, '準備OK後のマスターはルールを変えられない');
  m2.disconnect(); g2.disconnect(); await wait(150);

  // 2) ゲーム中に片方が切断 → もう片方が「対戦をやめる」→ 戻ってきた人に previous match ended
  const a = await mk('pa', '7702'); await wait(150); const b = await mk('pb', '7702'); await wait(150);
  a.emit('update rule', { playerName: 'A' }); b.emit('update rule', { playerName: 'B' }); await wait(100);
  a.emit('lobby ready', 'A'); b.emit('lobby ready', 'B'); await wait(200);
  a.emit('submit lists', { likes: ['a1','a2','a3','a4','a5'], safes: [], dislikes: ['x1','x2','x3'] });
  b.emit('submit lists', { likes: ['b1','b2','b3','b4','b5'], safes: [], dislikes: ['y1','y2','y3'] }); await wait(250);
  b.disconnect(); await wait(150);
  a.emit('leave room'); await wait(150);
  const b2 = await mk('pb', '7702'); await wait(250);
  ok(b2.last['previous match ended'] && b2.last['previous match ended'].name === 'A', '戻ってきた人に「Aがやめた」が届く');
  ok(b2.last['room updated'].status === 'lobby', '戻ってきた人は新しいロビーにいる');
  b2.disconnect(); await wait(150);
  const b3 = await mk('pb', '7702'); await wait(250);
  ok(!('previous match ended' in b3.last), '知らせは1回だけ');
  console.log(`\n合格 ${pass} / 不合格 ${fail}`); process.exit(fail ? 1 : 0);
})();
