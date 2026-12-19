const { io } = require('socket.io-client');
const wait = (ms) => new Promise(r => setTimeout(r, ms));
// 画面の確認用の相手役。使い方：node bot.js 部屋番号
// 相手の準備OKを見たら準備OK → ルールどおりの個数でリストを出す → 自分の番は「なし・もも・かき」→ なければ先頭から選ぶ。
// 終局したら3秒後に入り直す（「もう一度遊ぶ」の確認用）。10分で終わる。
const ROOM = process.argv[2] || '7601';
let games = 0;
function run() {
  const b = io(process.env.MATCH_URL || 'http://localhost:3911/match-game', { transports: ['websocket'], forceNew: true });
  let quiz = []; let done = new Set();
  b.on('connect', () => { b.emit('join room', { roomId: ROOM, clientId: 'bot-' + ROOM }); b.emit('update rule', { playerName: 'さとう' }); });
  b.on('room updated', info => { const a = Object.entries(info.players).find(([id]) => id !== b.id); if (info.status === 'lobby' && a && a[1].lobbyReady && !b.readied) { b.readied = true; b.emit('lobby ready', 'さとう'); } });
  b.on('start inputting', async (r) => { await wait(500); const L=['すし','カレー','ラーメン','うどん','そば','天ぷら','おでん','餃子','焼肉','寿司桶']; const D=['ピーマン','セロリ','ゴーヤ','パクチー','しいたけ','なす','トマト','レバー','ねぎ','みょうが']; b.emit('submit lists', { likes: L.slice(0,r.likesCount), safes: ['ぞうに','おもち','せんべい','あられ','だんご'].slice(0,r.safesCount||0), dislikes: D.slice(0,r.dislikesCount) }); });
  b.on('game start', d => { quiz = d.quizList; done = new Set(); console.log('game', ++games); });
  b.on('restore playing', d => { quiz = d.quizList; done = new Set(d.answeredIndexes); });
  b.on('sync game state', async st => { if (st.turn !== b.id) return; await wait(1500); let i = quiz.findIndex((w, k) => !done.has(k) && ['なし','もも','かき'].includes(w)); if (i < 0) i = quiz.findIndex((w, k) => !done.has(k)); done.add(i); b.emit('make guess', { index: i }); });
  b.on('guess result', async d => { if (d.isGameOver) { console.log('over'); await wait(3000); b.disconnect(); await wait(1000); run(); } });
}
run();
setTimeout(() => process.exit(0), 10 * 60 * 1000);
