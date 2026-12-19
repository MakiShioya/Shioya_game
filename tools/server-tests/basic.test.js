const { io } = require('socket.io-client');
const URL = process.env.MATCH_URL || 'http://localhost:3911/match-game';
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('OK  ', msg); } else { fail++; console.log('FAIL', msg); } };

function client(clientId) {
    const s = io(URL, { transports: ['websocket'], forceNew: true });
    s.last = {};
    s.events = [];
    s.onAny((ev, data) => { s.last[ev] = data; s.events.push([ev, data]); });
    s.cid = clientId;
    return new Promise(r => s.on('connect', () => r(s)));
}
const join = (s, room) => s.emit('join room', { roomId: room, clientId: s.cid });

(async () => {
    // T1: 1人でロビーにいて再読み込み → 戻った人がマスター
    let a = await client('cA'); join(a, '1111'); await wait(150);
    ok(a.last['room updated'].master === a.id, 'T1 最初の人がマスター');
    a.disconnect(); await wait(150);
    a = await client('cA'); join(a, '1111'); await wait(150);
    ok(a.last['room updated'].master === a.id, 'T1 1人で再読み込みしてもマスターに戻る');

    // T2: 譲渡
    const b = await client('cB'); join(b, '1111'); await wait(150);
    a.emit('transfer master'); await wait(150);
    ok(b.last['room updated'].master === b.id, 'T2 マスター譲渡が効く');
    b.emit('transfer master'); await wait(150);
    ok(a.last['room updated'].master === a.id, 'T2 譲渡し返せる');

    // T3: 3人目は入れない
    const c = await client('cC'); join(c, '1111'); await wait(150);
    ok('room full' in c.last, 'T3 3人目に room full');
    ok(Object.keys(a.last['room updated'].players).length === 2, 'T3 部屋は2人のまま');

    // T8: ルールの範囲
    a.emit('update rule', { playerName: 'あいうえおかきくけこさしすせそ', rules: { genre: 'くだもの', likesCount: 999, safesCount: -3, dislikesCount: 'x', lives: 2 } }); await wait(150);
    const r = a.last['room updated'].rules;
    ok(r.likesCount === 10 && r.safesCount === 0 && r.dislikesCount === 3 && r.genre === 'くだもの', 'T8 ルールが範囲内に収まる ' + JSON.stringify(r));
    ok(a.last['room updated'].players[a.id].name.length === 12, 'T8 名前は12文字まで');
    a.emit('update rule', { playerName: 'A', rules: { genre: '食べ物', likesCount: 3, safesCount: 1, dislikesCount: 3, lives: 2 } }); await wait(100);
    b.emit('update rule', { playerName: 'B' }); await wait(100);

    // T6: おかしなデータでも落ちない
    for (const ev of ['join room', 'update rule', 'lobby ready', 'submit lists', 'make guess', 'transfer master']) {
        a.emit(ev, null); if (ev !== 'join room') a.emit(ev, 123); a.emit(ev, { likes: 'x', index: 'y', rules: null });
    }
    await wait(200);
    ok(a.connected, 'T6 おかしなデータを送ってもサーバーが動いている');

    a.emit('lobby ready', 'A'); b.emit('lobby ready', 'B'); await wait(200);
    ok(!!a.last['start inputting'], 'T6後 入力画面へ進む');

    // T5: 重複・個数違いは受け付けない
    a.emit('submit lists', { likes: ['りんご', 'みかん', 'りんご'], safes: ['ぶどう'], dislikes: ['なし', 'もも', 'かき'] }); await wait(150);
    ok(a.last['lists rejected'] && /同じ言葉/.test(a.last['lists rejected'].message), 'T5 重複は拒否');
    a.last['lists rejected'] = null;
    a.emit('submit lists', { likes: ['りんご', 'みかん'], safes: ['ぶどう'], dislikes: ['なし', 'もも', 'かき'] }); await wait(150);
    ok(a.last['lists rejected'], 'T5 個数違いは拒否');
    const aLists = { likes: ['りんご', 'みかん', 'いちご'], safes: ['ぶどう'], dislikes: ['なし', 'もも', 'かき'] };
    const bLists = { likes: ['すし', 'カレー', 'ラーメン'], safes: ['うどん'], dislikes: ['ピーマン', 'セロリ', 'ゴーヤ'] };
    a.emit('submit lists', aLists); await wait(150);

    // T4: room updated に答えが入っていない
    const pl = b.last['room updated'].players[a.id];
    ok(pl.inputReady === true && !('likes' in pl) && !('dislikes' in pl) && !('quizList' in pl), 'T4 相手のリストが送られない ' + JSON.stringify(pl));

    b.emit('submit lists', bLists); await wait(200);
    const gsA = a.last['game start'];
    ok(!!gsA, 'ゲーム開始');
    const st = a.last['sync game state'];
    const first = st.turn === a.id ? a : b;
    const second = first === a ? b : a;
    const firstQuiz = first.last['game start'].quizList;
    const oppLists = first === a ? bLists : aLists;

    // T7: 言葉は番号から決める。偽の言葉を送っても無視
    const dobonIdx = firstQuiz.indexOf(oppLists.dislikes[0]);
    first.emit('make guess', { word: oppLists.likes[0], index: dobonIdx }); await wait(200);
    const g1 = first.last['guess result'];
    ok(g1 && !g1.isCorrect && !g1.isSafe, 'T7 偽の言葉を送っても番号どおりドボン判定');
    // 後手の手番。後手が正解を選ぶ
    const secondQuiz = second.last['game start'].quizList;
    const sOpp = second === a ? bLists : aLists;
    const likeIdx = secondQuiz.indexOf(sOpp.likes[0]);
    second.emit('make guess', { index: likeIdx }); await wait(200);
    ok(second.last['guess result'].isCorrect, 'T7 後手の正解');
    // 先手：選択済みの番号をもう一度 → 無視され、手番は先手のまま
    first.events = [];
    first.emit('make guess', { index: dobonIdx }); await wait(200);
    ok(!first.events.some(e => e[0] === 'guess result'), 'T7 選択済みのボタンは無視');
    ok(first.last['sync game state'].turn === first.id, 'T7 手番は先手のまま');
    first.emit('make guess', { index: 999 }); await wait(150);
    ok(first.last['sync game state'].turn === first.id, 'T7 範囲外の番号も無視');

    // 再接続でゲーム復帰
    const cidSecond = second.cid;
    second.disconnect(); await wait(150);
    const second2 = await client(cidSecond); join(second2, '1111'); await wait(200);
    ok(!!second2.last['restore playing'], '再接続でゲームに復帰');

    console.log(`\n合格 ${pass} / 不合格 ${fail}`);
    process.exit(fail ? 1 : 0);
})();
