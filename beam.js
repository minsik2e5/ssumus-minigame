'use strict';
/* 빔 화면 — 보여주기만 한다. 조작은 관리자 화면에서 하고, 여기서 누른 키는 관리자 화면으로 넘긴다. */

var prev = null, adminSeen = 0;

function topBar() {
  var G = S.game, label = (S.rounds.length + 1) + '라운드' + (G ? ' · ' + gameDef(G.id).name : '');
  if (S.phase === 'result') label = '최종 결과';
  return '<div class="top"><div class="brand"><b>' + label + '</b></div><div class="chips' + (S.teamCount > 3 ? ' tight' : '') + (S.teamCount > 5 ? ' mini' : '') + '">' +
    teams().map(function (t, i) {
      return '<div class="chip"><span class="dot" style="background:' + tcolor(i) + '"></span>' + (S.teamCount > 5 ? '' : esc(t.name)) + '<b>' + S.wins[i] + '승</b></div>';
    }).join('') + '</div><div class="timer" id="timer"><span id="timerLabel"></span><b id="timerVal"></b></div></div>';
}
function paintTimer() {
  var el = $('timerVal'); if (!el) return;
  var left = timeLeft(), done = S.phase === 'result';
  $('timerLabel').textContent = S.overtime || done ? '' : (S.paused ? '잠깐 멈춤' : '남은 시간');
  el.textContent = S.overtime ? '연장전' : done ? '종료' : fmt(left);
  $('timer').className = 'timer' + (!S.overtime && !done && left < 60000 ? ' low' : '');
}

function vWait() {
  return '<div class="wait enter"><div class="pill lime">오늘의 게임 타임</div><h1>썸어스<br>미니게임</h1>' +
    '<div class="chips wrap">' + teams().map(function (t, i) {
      return '<div class="chip' + (S.teamCount > 5 ? ' mid' : ' big') + '"><span class="dot" style="background:' + tcolor(i) + '"></span>' + esc(t.name) + '</div>';
    }).join('') + '</div><p>' + S.minutes + '분 동안 라운드를 가장 많이 이긴 팀이 우승해요</p></div>';
}

function vSelect(fx) {
  var cards = GAMES.map(function (g) {
    var t = S.targets[g.id] || g.target;
    return '<div class="game' + (g.ready ? ' big' : ' soon') + (S.hot === g.id ? ' hot' : '') + '">' +
      '<div class="row"><div class="ico">' + ICON[g.id] + '</div><div class="pill">' + (g.ready ? t + '점 선취' : '준비 중') + '</div></div>' +
      '<div><div class="name">' + g.name + '</div><div class="desc">' + g.desc + '</div></div></div>';
  }).join('');
  return topBar() + '<div class="' + (fx.enter ? 'enter' : '') + '" style="display:flex;flex-direction:column;gap:24px;flex:1;min-height:0">' +
    '<h1>' + (S.overtime ? '연장전, 어떤 게임으로?' : '다음 게임은?') + '</h1><div class="games grow">' + cards + '</div></div>';
}

function teamCards(fx) {
  var G = S.game;
  return '<div class="teams' + (S.teamCount > 5 ? ' many' : '') + '">' + teams().map(function (t, i) {
    var sc = G.scores[i], need = G.target - sc, c = tcolor(i);
    var pips = ''; if (G.target <= 10) for (var k = 0; k < G.target; k++) pips += '<i' + (k < sc ? ' style="background:' + c + '"' : '') + '></i>';
    return '<div class="tcard' + (fx.bump === i ? ' bump' : '') + '" style="--tc:' + c + (need === 1 ? ';border-color:' + c : '') + '">' +
      '<div><div class="nm"><span class="dot" style="background:' + c + '"></span>' + esc(t.name) +
      (need === 1 ? '<small>1점 남음</small>' : '') + '</div><div class="pips" aria-hidden="true">' + pips + '</div></div>' +
      '<div class="sc">' + sc + '</div></div>';
  }).join('') + '</div>';
}
function boardHead(n, total) {
  return '<div class="row"><div class="qno">문제 <b>' + n + '</b> / ' + total + '</div><div class="goal">' + S.game.target + '점 먼저 내면 승리</div></div>';
}

function vBoard(fx) {
  var G = S.game, n = S.teamCount, cols = n <= 3 ? n : n <= 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : 5;
  var size = n <= 3 ? ' xl' : n <= 6 ? ' lg' : '';
  return topBar() + '<div class="grow' + (fx.enter ? ' enter' : '') + '" style="display:flex;flex-direction:column;gap:16px">' +
    '<div class="row"><div class="qno">노래퀴즈</div><div class="goal">' + G.target + '점 먼저 내면 승리</div></div>' +
    '<div class="bgrid grow' + size + '" style="grid-template-columns:repeat(' + cols + ',minmax(0,1fr))">' + teams().map(function (t, i) {
      var sc = G.scores[i], need = G.target - sc, c = tcolor(i), pips = '';
      if (G.target <= 10) for (var k = 0; k < G.target; k++) pips += '<i' + (k < sc ? ' style="background:' + c + '"' : '') + '></i>';
      return '<div class="bcard' + (fx.bump === i ? ' bump' : '') + '" style="--tc:' + c + (need === 1 ? ';border-color:' + c : '') + '">' +
        '<div class="nm"><span class="dot" style="background:' + c + '"></span>' + esc(t.name) + '</div><div class="sc">' + sc + '</div>' +
        '<div class="foot">' + (need === 1 ? '<small>1점 남음</small>' : '<div class="pips" aria-hidden="true">' + pips + '</div>') + '</div></div>';
    }).join('') + '</div></div>';
}
function vMelon(fx) {
  var G = S.game, list = gameList(), s = curItem(), body;
  if (!s) body = '<div class="card board"><div class="empty"><p>노래를 준비하고 있어요</p></div></div>';
  else {
    var n = 44, bars = '';
    for (var i = 0; i < n; i++) bars += '<i style="height:' + (30 + (i * 53 % 100)) + '%;animation-delay:-' + (i * 0.17 % 1.1).toFixed(2) + 's"></i>';
    var mid;
    if (G.revealed) {
      mid = '<div class="answer' + (fx.reveal ? ' pop' : '') + '"><img class="thumb" alt="" onerror="this.style.visibility=\'hidden\'" src="https://i.ytimg.com/vi/' + esc(parseVid(s.vid)) + '/hqdefault.jpg">' +
        '<div style="min-width:0"><div class="pill lime">정답</div><h1>' + esc(s.title) + '</h1><div class="sub">' + esc(s.artist || '') + '</div></div></div>';
    } else {
      var lim = S.playing && S.snip && +S.snip.dur;
      var prog = lim
        ? '<div class="prog"><i style="animation-duration:' + S.snip.dur + 's;animation-delay:' + Math.min(0, (S.snip.at - Date.now()) / 1000).toFixed(2) + 's"></i></div>'
        : '<div class="prog"></div>';
      var chips = '<div class="parts">' + ['intro', 'hl'].map(function (k) {
        return '<span' + (G.part === k ? ' class="' + (S.playing ? 'on' : 'was') + '"' : '') + '>' + PARTS[k] + '</span>';
      }).join('') + '</div>';
      mid = '<div class="listen"><div class="bars' + (S.playing ? ' on' : '') + '" aria-hidden="true">' + bars + '</div>' + prog + chips +
        '<h1>무슨 노래일까요?</h1><div class="sub">' + (S.playing ? (PARTS[G.part] || '') + ' 듣는 중' + (lim ? ' · ' + S.snip.dur + '초' : '') : '아는 팀은 팀 이름을 크게 외쳐요') + '</div></div>';
    }
    body = '<div class="card board' + (fx.enter ? ' enter' : '') + '">' + boardHead(G.idx % list.length + 1, list.length) + mid + '</div>';
  }
  return topBar() + '<div class="play grow">' + body + teamCards(fx) + '</div>';
}

function vPerson(fx) {
  var G = S.game, list = gameList(), p = curItem(), body;
  if (!p) body = '<div class="card board"><div class="empty"><p>인물 사진을 준비하고 있어요</p></div></div>';
  else {
    var last = BLUR.length - 1, step = G.revealed ? last : G.step;
    var style = G.mode === 'zoom'
      ? 'transform:scale(' + ZOOM[step] + ');transform-origin:' + G.origin
      : 'filter:blur(' + BLUR[step] + 'px);transform:scale(' + (step === last ? 1 : 1.08) + ')';
    var dots = ''; for (var i = 0; i < BLUR.length; i++) dots += '<i' + (i <= step ? ' class="on"' : '') + '></i>';
    var text = G.revealed
      ? '<div class="' + (fx.reveal ? 'pop' : '') + '"><div class="pill lime">정답</div><h1>' + esc(p.name) + '</h1>' + (p.hint ? '<div class="sub">' + esc(p.hint) + '</div>' : '') + '</div>'
      : '<div><h1>누구일까요?</h1><div class="sub">' + (G.hint && p.hint ? '힌트 · ' + esc(p.hint) : '사진이 조금씩 또렷해져요') + '</div></div>';
    body = '<div class="card board person' + (fx.enter ? ' enter' : '') + '">' +
      '<div class="photo"><img alt="' + (G.revealed ? esc(p.name) : '가려진 인물 사진') + '" src="' + esc(p.img) + '" style="' + style + '"></div>' +
      '<div class="pside">' + boardHead(G.idx % list.length + 1, list.length) + '<div class="ptext">' + text + '</div>' +
      '<div class="steps" aria-hidden="true">' + dots + '</div>' +
      (G.revealed && p.lic ? '<div class="credit">사진: ' + esc(p.credit || '위키미디어 공용') + ' · ' + esc(p.lic) + '</div>' : '') + '</div></div>';
  }
  return topBar() + '<div class="play grow">' + body + teamCards(fx) + '</div>';
}

function vResult(fx) {
  var st = standings(), tie = st.tie, total = S.rounds.length;
  var name = tie ? (st.top === 0 ? '승부 없음' : '공동 1위') : S.teams[st.champs[0]].name, tags = '';
  if (!tie) {
    var by = {}; S.rounds.forEach(function (r) { if (r.winner === st.champs[0]) by[r.game] = (by[r.game] || 0) + 1; });
    tags = Object.keys(by).map(function (g) { return '<span>' + gameDef(g).name + ' ' + by[g] + '승</span>'; }).join('');
  } else if (st.top > 0) tags = st.champs.map(function (i) { return '<span>' + esc(S.teams[i].name) + '</span>'; }).join('');
  var rank = 0, pv = -1;
  var rows = st.order.map(function (i, k) {
    if (S.wins[i] !== pv) { rank = k + 1; pv = S.wins[i]; }
    return '<div class="rank" style="animation-delay:' + (0.15 + k * 0.12) + 's"><div class="who"><div class="no">' + rank + '위</div>' +
      '<span class="dot" style="background:' + tcolor(i) + '"></span>' + esc(S.teams[i].name) + '</div>' +
      '<div class="w"><b>' + S.wins[i] + '</b><span>승</span></div></div>';
  }).join('');
  var cells = S.rounds.map(function (r, k) {
    return '<div class="cell"><small>' + (k + 1) + 'R · ' + gameDef(r.game).name.slice(0, 2) + '</small><span>' +
      (r.winner < 0 ? '무승부' : '<span class="dot" style="width:7px;height:7px;margin-right:5px;background:' + tcolor(r.winner) + '"></span>' + esc(S.teams[r.winner].name)) + '</span></div>';
  }).join('') || '<div class="hint">끝난 라운드가 없어요</div>';
  var many = S.teamCount > 5 ? ' many' : '';
  return topBar() + '<div class="result grow' + (fx.enter ? ' enter' : '') + '"><div class="champ"><div class="row"><div class="tag">' + (tie ? '동점' : '최종 우승') + '</div><div class="cup">' + ICON.trophy + '</div></div>' +
    '<div><div class="line">' + total + '라운드 중 ' + st.top + '승</div><h1' + (name.length > 5 ? ' class="long"' : '') + '>' + esc(name) + '</h1></div>' +
    '<div class="tags">' + tags + '</div></div><div class="ranks' + many + '">' + rows +
    '<div class="card log"><div class="logt">라운드별 승리 팀</div><div class="cells">' + cells + '</div></div></div></div>';
}

function draw() {
  document.body.className = 'beam' + (S.light ? ' light' : '');
  var G = S.game, pg = prev && prev.game, fx = { bump: -1, reveal: false, enter: false };
  fx.enter = !prev || prev.phase !== S.phase || (!!G !== !!pg) || (G && pg && (G.id !== pg.id || G.idx !== pg.idx));
  if (G && pg && !fx.enter) {
    for (var i = 0; i < MAX_TEAMS; i++) if (G.scores[i] > (pg.scores[i] || 0)) fx.bump = i;
    fx.reveal = G.revealed && !pg.revealed;
  }
  var html;
  if (S.phase === 'setup') html = vWait();
  else if (S.phase === 'select') html = vSelect(fx);
  else if (S.phase === 'game' && G) html = G.id === 'melon' ? (MELON_BOARD ? vBoard(fx) : vMelon(fx)) : vPerson(fx);
  else html = vResult(fx);
  $('view').innerHTML = html;
  paintTimer();

  var b = S.banner, m = $('modal'), pb = prev && prev.banner;
  if (b) {
    m.innerHTML = '<div class="dialog' + (b.win >= 0 ? ' win' : '') + '">' +
      (b.win >= 0 ? '<div class="windot" style="background:' + tcolor(b.win) + '"></div>' : '') +
      '<h2>' + esc(b.title) + '</h2><p>' + esc(b.text) + '</p></div>';
    m.hidden = false;
    if (!pb && b.win >= 0) confetti(tcolor(b.win));
  } else m.hidden = true;
  if (S.phase === 'result' && (!prev || prev.phase !== 'result' || (pb && !b)) && !b && !standings().tie) confetti('#C6F24E');
  prev = JSON.parse(JSON.stringify(S));
}

/* ---------- 색종이 ---------- */
var parts = [], raf = 0;
function confetti(color) {
  if (reduceMotion) return;
  var cols = [color, '#C6F24E', '#F3F4F5', '#5B9BFF', '#FFC53D'];
  for (var i = 0; i < 140; i++) parts.push({ x: 640 + (Math.random() - 0.5) * 300, y: 300, vx: (Math.random() - 0.5) * 22, vy: -8 - Math.random() * 16, r: 5 + Math.random() * 7, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.5, c: cols[i % cols.length], life: 170 + Math.random() * 60 });
  if (!raf) raf = requestAnimationFrame(stepConfetti);
}
function stepConfetti() {
  var cv = $('confetti'), x = cv.getContext('2d');
  x.clearRect(0, 0, 1280, 720);
  parts = parts.filter(function (p) { return p.life > 0 && p.y < 760; });
  parts.forEach(function (p) {
    p.vy += 0.42; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.a += p.va; p.life--;
    x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.globalAlpha = Math.min(1, p.life / 40);
    x.fillStyle = p.c; x.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9); x.restore();
  });
  raf = parts.length ? requestAnimationFrame(stepConfetti) : 0;
}

/* ---------- 연결 ---------- */
if (chan) chan.onmessage = function (e) {
  var m = e.data || {};
  if (m.t === 'state') { adminSeen = Date.now(); S = m.S; draw(); }
  else if (m.t === 'data') { loadSongs(); loadPeople(draw); }
  else if (m.t === 'pong') adminSeen = Date.now();
};
addEventListener('storage', function (e) { if (e.key === KEY && Date.now() - adminSeen > 1500) { loadState(); draw(); } });
document.addEventListener('keydown', function (e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'f' || e.key === 'F' || e.key === 'ㄹ') return toggleFull();
  if (e.key === ' ' || e.key === 'Enter') e.preventDefault();
  post({ t: 'key', key: e.key });
});
$('fullbtn').addEventListener('click', toggleFull);
document.addEventListener('fullscreenchange', function () { $('fullbtn').hidden = !!document.fullscreenElement; });
addEventListener('resize', fit);
setInterval(function () { paintTimer(); post({ t: 'ping' }); }, 500);

fit();
openDb(function () { draw(); post({ t: 'hello' }); });
