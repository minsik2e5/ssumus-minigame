'use strict';
/* 관리자 화면 — 게임 진행을 맡는다. 상태를 바꾸고 빔 화면으로 보낸다. */

var A = { view: 'main', undo: [], beamAt: 0, check: {} };

function sync() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  post({ t: 'state', S: S });
}
function saveSongs() { try { localStorage.setItem(SONG_KEY, JSON.stringify(songs)); } catch (e) {} post({ t: 'data' }); }
function peopleChanged() { savePeople(function () { post({ t: 'data' }); }); }

/* ---------- 효과음 ---------- */
var actx = null;
function tone(f, t0, d, type, vol) {
  var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + t0;
  o.type = type || 'sine'; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || 0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
}
function sfx(name) {
  if (!S.sfx) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    if (name === 'score') { tone(880, 0, 0.12, 'triangle'); tone(1320, 0.09, 0.2, 'triangle'); }
    else if (name === 'reveal') { tone(523, 0, 0.15); tone(659, 0.1, 0.15); tone(784, 0.2, 0.35); }
    else if (name === 'win') { [523, 659, 784, 1047, 784, 1047].forEach(function (f, i) { tone(f, i * 0.13, i === 5 ? 0.7 : 0.16, 'triangle', 0.22); }); }
    else if (name === 'tick') tone(1200, 0, 0.04, 'square', 0.05);
    else if (name === 'end') { tone(220, 0, 0.5, 'sawtooth', 0.14); tone(165, 0.25, 0.8, 'sawtooth', 0.14); }
    else if (name === 'undo') tone(330, 0, 0.15, 'sine', 0.12);
  } catch (e) {}
}

/* ---------- 공통 조각 ---------- */
function seg(label, act, items, cur) {
  return '<div class="seg" role="group" aria-label="' + esc(label) + '">' + items.map(function (it) {
    return '<button data-act="' + act + '" data-v="' + esc(it[0]) + '" aria-pressed="' + (String(it[0]) === String(cur)) + '">' + esc(it[1]) + '</button>';
  }).join('') + '</div>';
}
var PHASE = { setup: '시작 전 설정', select: '게임 고르는 중', game: '게임 진행 중', result: '최종 결과' };
function topBar() {
  var showTimer = S.phase === 'select' || S.phase === 'game';
  return '<div class="top"><div class="brand"><b>관리자 화면</b><span>' + (A.view === 'main' ? PHASE[S.phase] : '문제 관리') + '</span>' +
    '<span class="beamst" id="beamst"></span></div><div class="tools">' +
    (showTimer ? '<div class="timer" id="timer"><span id="timerLabel"></span><b id="timerVal"></b></div><button class="tool" data-act="pause" id="pauseBtn"></button>' : '') +
    '<button class="tool" data-act="sfx">효과음 ' + (S.sfx ? '켜짐' : '꺼짐') + '</button>' +
    '<button class="tool" data-act="theme">' + (S.light ? '어두운 화면' : '밝은 화면') + '</button>' +
    '<button class="tool" data-act="manage">' + (A.view === 'main' ? '문제 관리' : '진행으로 돌아가기') + '</button>' +
    '<button class="tool lime" data-act="beam">빔 화면 열기</button></div></div>';
}
function paintTop() {
  var b = $('beamst');
  if (b) { var on = Date.now() - A.beamAt < 2500; b.textContent = on ? '빔 화면 연결됨' : '빔 화면이 아직 안 열렸어요'; b.className = 'beamst' + (on ? ' on' : ''); }
  var el = $('timerVal'); if (!el) return;
  var left = timeLeft();
  $('timerLabel').textContent = S.overtime ? '' : (S.paused ? '멈춤' : '남은 시간');
  el.textContent = S.overtime ? '연장전' : fmt(left);
  $('timer').className = 'timer' + (!S.overtime && left < 60000 ? ' low' : '');
  var pb = $('pauseBtn'); pb.textContent = S.paused ? '계속 (P)' : '일시정지 (P)'; pb.hidden = S.overtime;
}
function bannerStrip() {
  var b = S.banner; if (!b) return '';
  return '<div class="strip"><div><b>' + esc(b.title) + '</b> · 빔 화면에 띄워져 있어요</div><button class="btn small primary" data-act="closeBanner">닫고 계속 (Enter)</button></div>';
}

/* ---------- 설정 ---------- */
function vSetup() {
  var rows = teams().map(function (t, i) {
    return '<div class="teamrow"><span class="dot" style="background:' + tcolor(i) + '"></span><label for="team' + i + '">' + (i + 1) + '팀</label>' +
      '<input id="team' + i + '" data-in="team" data-i="' + i + '" maxlength="8" value="' + esc(t.name) + '">' +
      '<button class="btn small" data-act="color" data-i="' + i + '" aria-label="' + esc(t.name) + ' 색 바꾸기">색 바꾸기</button></div>';
  }).join('');
  return '<div class="setup grow"><div class="card left"><div class="row" style="margin-bottom:6px"><div class="label">팀 수</div><div style="width:300px">' +
    seg('팀 수', 'count', [[2, '2팀'], [3, '3팀'], [4, '4팀']], S.teamCount) + '</div></div>' + rows +
    '<div class="guide" style="margin-top:auto"><b>빔 쓰는 방법</b> ① 오른쪽 위 ‘빔 화면 열기’ ② 새 창을 빔 쪽 화면으로 끌어다 놓기 ③ 그 창에서 F를 눌러 전체 화면. 조작은 이 창에서 해요.</div></div>' +
    '<div class="right"><div class="card opt"><div class="row"><div class="label">제한 시간</div><div class="hint">끝나면 라운드 승이 많은 팀 우승</div></div>' +
    seg('제한 시간', 'minutes', [[20, '20분'], [30, '30분'], [40, '40분'], [50, '50분']], S.minutes) + '</div>' +
    '<div class="card opt"><div class="row"><div class="label">첫 게임 고르는 방법</div><div class="hint">노래 ' + songs.length + '곡 · 인물 ' + people.length + '명</div></div>' +
    seg('첫 게임 고르는 방법', 'pick', [['random', '랜덤으로 뽑기'], ['manual', '직접 고르기']], S.pickMode) + '</div>' +
    '<button class="start" data-act="start">게임 시작</button></div></div>';
}

/* ---------- 게임 고르기 / 결과 ---------- */
function winsPanel(title) {
  return '<div class="card panel"><div class="label">' + title + '</div>' + teams().map(function (t, i) {
    return '<div class="wrow"><div class="nm"><span class="dot" style="background:' + tcolor(i) + '"></span>' + esc(t.name) + '</div><div class="pm">' +
      '<button data-act="win" data-i="' + i + '" data-v="-1" aria-label="' + esc(t.name) + ' 1승 빼기">−</button><b>' + S.wins[i] + '승</b>' +
      '<button data-act="win" data-i="' + i + '" data-v="1" aria-label="' + esc(t.name) + ' 1승 더하기">+</button></div></div>';
  }).join('') + '<div class="hint">잘못 기록됐을 때만 − / + 로 고쳐요</div></div>';
}
function vSelect() {
  var list = GAMES.map(function (g) {
    var n = g.id === 'melon' ? songs.length + '곡' : g.id === 'person' ? people.length + '명' : '준비 중';
    return '<button class="pickrow' + (S.hot === g.id ? ' hot' : '') + '" data-act="pickGame" data-v="' + g.id + '"' + (g.ready ? '' : ' disabled') + '>' +
      '<span class="ico">' + ICON[g.id] + '</span><span class="nm">' + g.name + '</span><span class="hint">' + n + ' · ' + (S.targets[g.id] || g.target) + '점 선취</span></button>';
  }).join('');
  return '<div class="cols grow"><div class="card panel"><div class="row"><div class="label">' + (S.rounds.length + 1) + '라운드 게임 고르기</div>' +
    '<button class="btn small primary" data-act="random">랜덤으로 뽑기 (R)</button></div>' + list + '</div>' +
    '<div class="side">' + winsPanel('지금까지 라운드 승') + '<button class="btn" data-act="finish">지금 끝내고 결과 보기</button></div></div>';
}
function vResult() {
  var st = standings();
  var name = st.tie ? (st.top === 0 ? '승부 없음' : '공동 1위 · 연장전을 해 보세요') : S.teams[st.champs[0]].name + ' 우승';
  return '<div class="cols grow"><div class="card panel" style="justify-content:space-between"><div><div class="hint">' + S.rounds.length + '라운드 진행</div>' +
    '<h1 style="font-size:52px;margin-top:8px">' + esc(name) + '</h1></div>' +
    '<div class="hint" style="line-height:1.7">빔 화면에 최종 결과가 떠 있어요.<br>동점이면 연장전 한 판으로 승부를 낼 수 있어요.</div>' +
    '<div style="display:flex;gap:10px"><button class="btn' + (st.tie ? ' primary' : '') + '" style="flex:1" data-act="overtime">연장전 한 판</button>' +
    '<button class="btn' + (st.tie ? '' : ' primary') + '" style="flex:1" data-act="reset">새 게임</button></div></div>' +
    '<div class="side">' + winsPanel('최종 라운드 승') + '</div></div>';
}

/* ---------- 게임 진행 ---------- */
function scorePanel() {
  var G = S.game;
  return '<div class="side"><div class="card panel"><div class="row"><div class="label">점수</div><div class="pm">' +
    '<button data-act="target" data-v="-1" aria-label="목표 점수 줄이기">−</button><b>' + G.target + '점 선취</b>' +
    '<button data-act="target" data-v="1" aria-label="목표 점수 늘리기">+</button></div></div>' +
    teams().map(function (t, i) {
      return '<div class="srow"><div class="nm"><kbd>' + (i + 1) + '</kbd><span class="dot" style="background:' + tcolor(i) + '"></span>' + esc(t.name) + '</div>' +
        '<div class="pm"><button data-act="minus" data-i="' + i + '" aria-label="' + esc(t.name) + ' 1점 빼기">−</button><b class="big">' + G.scores[i] + '</b>' +
        '<button class="plus" style="background:' + tcolor(i) + '" data-act="score" data-i="' + i + '" aria-label="' + esc(t.name) + ' 1점 주기">+1</button></div></div>';
    }).join('') +
    '<div style="display:flex;gap:8px;margin-top:auto"><button class="btn small" style="flex:1" data-act="undo"' + (A.undo.length ? '' : ' disabled') + '>되돌리기 (Z)</button>' +
    '<button class="btn small" style="flex:1" data-act="quit">게임 나가기</button></div></div>' +
    '<div class="keys"><span><kbd>Space</kbd>' + (G.id === 'melon' ? '재생·멈춤' : '더 보기') + '</span><span><kbd>Enter</kbd>정답</span><span><kbd>→</kbd>다음</span><span><kbd>1~' + S.teamCount + '</kbd>득점</span>' +
    (G.id === 'person' ? '<span><kbd>H</kbd>힌트</span>' : '') + '</div></div>';
}
function queue(list, label) {
  var G = S.game, out = '';
  for (var k = 1; k <= 4 && k < list.length; k++) {
    var it = list[(G.idx + k) % list.length];
    out += '<button class="qitem" data-act="jump" data-v="' + k + '"><small>' + k + '번 뒤</small>' + esc(it.title || it.name || '(이름 없음)') + '</button>';
  }
  return out ? '<div class="queue"><div class="hint">다음 ' + label + ' — 누르면 바로 넘어가요</div><div class="qrow">' + out + '</div></div>' : '';
}
function emptyPanel(msg) {
  return '<div class="card panel"><div class="empty"><p>' + msg + '</p><div style="display:flex;gap:10px">' +
    '<button class="btn primary" data-act="manage">문제 관리 열기</button><button class="btn" data-act="quit">게임 나가기</button></div></div></div>';
}
function vMelon() {
  var G = S.game, list = gameList(), s = curItem();
  if (!s) return '<div class="cols grow">' + emptyPanel('노래가 아직 없어요.<br>문제 관리에서 유튜브 주소를 먼저 넣어 주세요.') + scorePanel() + '</div>';
  var warn = location.protocol === 'file:' ? '<div class="warn">파일을 직접 열면 유튜브가 재생되지 않아요. 인터넷 주소로 열어 주세요.</div>' : '';
  return '<div class="cols grow"><div class="card panel">' +
    '<div class="row"><div class="qno">문제 <b>' + (G.idx % list.length + 1) + '</b> / ' + list.length + '</div>' +
    '<div class="state' + (G.revealed ? ' on' : '') + '">' + (G.revealed ? '정답 공개됨' : S.playing ? '재생 중' : '빔에는 가려져 있어요') + '</div></div>' +
    '<div class="now"><div class="ytslot" id="ytslot"></div><div style="min-width:0"><div class="hint">정답 (관리자만 보여요)</div>' +
    '<div class="ans">' + esc(s.title || '(제목 없음)') + '</div><div class="ansub">' + esc(s.artist || '') + ' · ' + (+s.start || 0) + '초부터</div>' + warn +
    '<div class="warn" id="ytErr"' + (A.ytErr ? '' : ' hidden') + '>' + esc(A.ytErr || '') + '</div></div></div>' +
    '<div class="row"><div style="flex:1">' + seg('들려줄 길이', 'dur', DURS.map(function (d) { return [d, durLabel(d)]; }), G.dur) + '</div>' +
    '<button class="btn primary" data-act="play">' + (S.playing ? '멈춤' : G.revealed ? '다시 듣기' : '재생') + ' (Space)</button></div>' +
    '<div class="row"><button class="btn" style="flex:1" data-act="reveal"' + (G.revealed ? ' disabled' : '') + '>정답 공개 (Enter)</button>' +
    '<button class="btn" style="flex:1" data-act="next">다음 곡 (→)</button></div>' + queue(list, '곡') + '</div>' + scorePanel() + '</div>';
}
function vPerson() {
  var G = S.game, list = gameList(), p = curItem();
  if (!p) return '<div class="cols grow">' + emptyPanel('인물 사진이 아직 없어요.<br>문제 관리에서 사진을 올리고 이름을 적어 주세요.') + scorePanel() + '</div>';
  var last = BLUR.length - 1, step = G.revealed ? last : G.step;
  return '<div class="cols grow"><div class="card panel">' +
    '<div class="row"><div class="qno">문제 <b>' + (G.idx % list.length + 1) + '</b> / ' + list.length + '</div>' +
    '<div class="state' + (G.revealed ? ' on' : '') + '">' + (G.revealed ? '정답 공개됨' : '빔에는 ' + (step + 1) + ' / ' + BLUR.length + ' 단계로 보여요') + '</div></div>' +
    '<div class="now"><img class="pthumb" alt="" src="' + esc(p.img) + '"><div style="min-width:0"><div class="hint">정답 (관리자만 보여요)</div>' +
    '<div class="ans">' + esc(p.name || '(이름 없음)') + '</div><div class="ansub">' + (p.hint ? '힌트 · ' + esc(p.hint) + (G.hint ? ' (빔에 표시 중)' : '') : '힌트 없음') + '</div>' +
    '<div style="width:260px;margin-top:14px">' + seg('가리는 방법', 'pmode', [['blur', '흐리게'], ['zoom', '확대']], G.mode) + '</div></div></div>' +
    '<div class="row"><button class="btn primary" style="flex:1.4" data-act="clearer"' + (step >= last ? ' disabled' : '') + '>더 보여주기 (Space)</button>' +
    '<button class="btn" style="flex:1" data-act="hint"' + (p.hint && !G.revealed && !G.hint ? '' : ' disabled') + '>힌트 (H)</button></div>' +
    '<div class="row"><button class="btn" style="flex:1" data-act="reveal"' + (G.revealed ? ' disabled' : '') + '>정답 공개 (Enter)</button>' +
    '<button class="btn" style="flex:1" data-act="next">다음 인물 (→)</button></div>' + queue(list, '인물') + '</div>' + scorePanel() + '</div>';
}

/* ---------- 문제 관리 ---------- */
function mgrTabs(cur) {
  return '<div class="row"><div style="width:300px">' + seg('관리할 것', 'tab', [['songs', '노래 ' + songs.length + '곡'], ['people', '인물 ' + people.length + '명']], cur) + '</div>' +
    '<div class="hint">고친 내용은 바로 저장돼요</div></div>';
}
function vSongs() {
  var rows = songs.map(function (s, i) {
    var st = A.check[s.id];
    var stTxt = !parseVid(s.vid) ? '<span class="bad">주소 확인</span>' : st === 'ok' ? '<span class="good">재생됨</span>' : st === 'bad' ? '<span class="bad">재생 막힘</span>' : st === 'run' ? '확인 중' : st === 'unknown' ? '응답 없음' : '';
    return '<div class="item"><input aria-label="유튜브 주소" placeholder="유튜브 주소" style="flex:2" data-in="song" data-f="vid" data-i="' + i + '" value="' + esc(s.vid) + '">' +
      '<input aria-label="시작 초" placeholder="시작 초" style="width:90px" inputmode="numeric" data-in="song" data-f="start" data-i="' + i + '" value="' + esc(s.start) + '">' +
      '<input aria-label="제목" placeholder="제목" style="flex:1.4" data-in="song" data-f="title" data-i="' + i + '" value="' + esc(s.title) + '">' +
      '<input aria-label="가수" placeholder="가수" style="flex:1" data-in="song" data-f="artist" data-i="' + i + '" value="' + esc(s.artist) + '">' +
      '<div class="st">' + stTxt + '</div><button class="del" data-act="delSong" data-i="' + i + '" aria-label="' + esc(s.title || '이 곡') + ' 지우기">×</button></div>';
  }).join('') || '<div class="hint" style="padding:20px">노래가 없어요. 아래에서 추가해 주세요.</div>';
  return mgrTabs('songs') + '<div class="card mgr grow"><div class="list">' + rows + '</div>' +
    '<div class="row" style="align-items:flex-end"><div style="flex:1"><label class="hint" for="bulk">여러 곡 한꺼번에 넣기 — 한 줄에 한 곡: 유튜브 주소, 시작 초, 제목, 가수</label>' +
    '<textarea id="bulk" placeholder="https://youtu.be/..., 60, 제목, 가수"></textarea></div>' +
    '<div style="display:flex;gap:8px"><button class="btn small" data-act="bulk">한꺼번에 넣기</button><button class="btn small" data-act="addSong">한 곡 추가</button>' +
    '<button class="btn small primary" data-act="check">재생 점검</button></div></div></div>';
}
function vPeople() {
  var rows = people.map(function (p, i) {
    return '<div class="item"><img alt="" src="' + esc(p.img) + '"><input aria-label="이름" placeholder="이름 (정답)" style="flex:1" data-in="person" data-f="name" data-i="' + i + '" value="' + esc(p.name) + '">' +
      '<input aria-label="힌트" placeholder="힌트 (없어도 돼요)" style="flex:1.6" data-in="person" data-f="hint" data-i="' + i + '" value="' + esc(p.hint) + '">' +
      '<button class="del" data-act="delPerson" data-i="' + i + '" aria-label="' + esc(p.name || '이 인물') + ' 지우기">×</button></div>';
  }).join('') || '<div class="hint" style="padding:20px;line-height:1.7">인물이 없어요. 컴퓨터에 저장한 사진을 올려 주세요.<br>파일 이름이 정답 이름으로 들어가요. (예: 세종대왕.jpg)</div>';
  return mgrTabs('people') + '<div class="card mgr grow"><div class="list">' + rows + '</div>' +
    '<div class="row"><div class="hint">사진은 이 컴퓨터의 이 브라우저에만 저장돼요. 여러 장을 한 번에 고를 수 있어요.</div>' +
    '<button class="btn primary" data-act="upload">사진 올리기</button></div></div>';
}

/* ---------- 그리기 ---------- */
function render() {
  document.body.className = 'admin' + (S.light ? ' light' : '');
  var html;
  if (A.view === 'songs') html = vSongs();
  else if (A.view === 'people') html = vPeople();
  else if (S.phase === 'setup') html = vSetup();
  else if (S.phase === 'select') html = vSelect();
  else if (S.phase === 'game' && S.game) html = S.game.id === 'melon' ? vMelon() : vPerson();
  else html = vResult();
  $('view').innerHTML = topBar() + (A.view === 'main' ? bannerStrip() : '') + html;
  paintTop(); placeYT(); sync();
}

/* ---------- 유튜브 ---------- */
var yt = { player: null, ready: false, loading: false, stopT: 0, curVid: '', onState: null, onErr: null };
function loadYT(cb) {
  if (yt.ready) return cb();
  if (location.protocol === 'file:') return;
  var prevCb = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = function () {
    if (prevCb) prevCb();
    yt.player = new YT.Player('ytplayer', {
      width: 320, height: 180,
      playerVars: { controls: 0, disablekb: 1, rel: 0, playsinline: 1, fs: 0, iv_load_policy: 3, origin: location.origin },
      events: {
        onReady: function () { yt.ready = true; cb(); },
        onStateChange: function (e) { if (yt.onState) yt.onState(e.data); },
        onError: function (e) { if (yt.onErr) yt.onErr(e.data); }
      }
    });
  };
  if (!yt.loading) { yt.loading = true; var sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(sc); }
}
function gameYT() {
  yt.onState = function (st) {
    var G = S.game;
    if (st === 1) {
      clearTimeout(yt.stopT);
      var limited = G && G.id === 'melon' && !G.revealed && +G.dur;
      S.snip = { at: Date.now(), dur: limited ? +G.dur : 0 };
      if (limited) yt.stopT = setTimeout(stopSong, G.dur * 1000);
      setPlaying(true);
    } else if (st === 2 || st === 0) setPlaying(false);
  };
  yt.onErr = function (code) {
    A.ytErr = (code === 101 || code === 150 ? '이 영상은 다른 사이트에서 재생이 막혀 있어요.' : '이 영상을 불러오지 못했어요.') + ' 다음 곡으로 넘어가 주세요.';
    setPlaying(false);
  };
}
function setPlaying(on) { if (S.playing === on && !A.ytErr) return; S.playing = on; if (A.view === 'main') render(); else sync(); }
function playSong() {
  var s = curItem(); if (!s || !S.game || S.game.id !== 'melon') return;
  A.ytErr = '';
  loadYT(function () {
    gameYT();
    try {
      var vid = parseVid(s.vid);
      if (yt.curVid !== vid) { yt.curVid = vid; yt.player.loadVideoById({ videoId: vid, startSeconds: +s.start || 0 }); }
      else { yt.player.seekTo(+s.start || 0, true); yt.player.playVideo(); }
    } catch (e) {}
  });
}
function stopSong() {
  clearTimeout(yt.stopT);
  try { if (yt.ready) yt.player.pauseVideo(); } catch (e) {}
  if (S.playing) { S.playing = false; if (A.view === 'main') render(); else sync(); }
}
function placeYT() {
  var w = $('ytwrap'), slot = $('ytslot');
  if (!slot) { w.style.left = '-9999px'; return; }
  var st = $('stage').getBoundingClientRect(), r = slot.getBoundingClientRect();
  w.style.left = (r.left - st.left) / scale + 'px'; w.style.top = (r.top - st.top) / scale + 'px';
}

/* ---------- 모달 (관리자만) ---------- */
var modalYes = null;
function ask(title, text, yes, no, cb) {
  modalYes = cb;
  $('modal').innerHTML = '<div class="dialog" role="dialog" aria-modal="true"><h2>' + title + '</h2>' + (text ? '<p>' + text + '</p>' : '') +
    '<div class="acts">' + (no ? '<button class="btn" data-act="mNo">' + no + '</button>' : '') + '<button class="btn primary" data-act="mYes" id="mYes">' + yes + '</button></div></div>';
  $('modal').hidden = false; $('mYes').focus();
}
function closeModal(ok) { $('modal').hidden = true; var f = modalYes; modalYes = null; if (ok && f) f(); }

/* ---------- 진행 ---------- */
function startGame(id) {
  var def = gameDef(id); if (!def || !def.ready || S.banner) return;
  var pool = id === 'melon' ? songs.filter(function (s) { return parseVid(s.vid); }) : people;
  var used = S.used[id] || [];
  var fresh = pool.filter(function (x) { return used.indexOf(x.id) < 0; });
  if (!fresh.length) { S.used[id] = []; fresh = pool; }
  S.game = { id: id, target: S.targets[id] || def.target, scores: [0, 0, 0, 0], order: shuffle(fresh).map(function (x) { return x.id; }), idx: 0, revealed: false, dur: 3, step: 0, mode: 'blur', hint: false, origin: newOrigin() };
  A.undo = []; A.ytErr = ''; S.phase = 'game'; S.hot = null; S.playing = false; yt.curVid = '';
  render();
  if (id === 'melon' && S.game.order.length) loadYT(gameYT);
}
function newOrigin() { return (30 + Math.random() * 40).toFixed(0) + '% ' + (22 + Math.random() * 30).toFixed(0) + '%'; }
function markUsed() {
  var G = S.game; if (!G || !G.order.length) return;
  var id = G.order[G.idx % G.order.length];
  if (S.used[G.id].indexOf(id) < 0) S.used[G.id].push(id);
}
function nextQ(k) {
  var G = S.game; if (!G || !G.order.length) return;
  markUsed(); stopSong(); A.ytErr = '';
  G.idx += k || 1; G.revealed = false; G.step = 0; G.hint = false; G.origin = newOrigin();
  render();
}
function reveal() {
  var G = S.game; if (!G || !G.order.length || G.revealed) return;
  G.revealed = true; clearTimeout(yt.stopT); sfx('reveal'); render();
  if (G.id === 'melon' && !S.playing) playSong();
}
function addScore(i) {
  var G = S.game; if (!G || i >= S.teamCount || !(i >= 0)) return;
  A.undo.push(G.scores.slice()); G.scores[i]++;
  if (G.scores[i] >= G.target) return endRound(i);
  sfx('score'); render();
}
function undo() {
  if (S.phase !== 'game' || !A.undo.length) return;
  S.game.scores = A.undo.pop(); sfx('undo'); render();
}
function endRound(w) {
  markUsed(); stopSong();
  var G = S.game;
  S.rounds.push({ game: G.id, winner: w }); if (w >= 0) S.wins[w]++;
  S.game = null; A.undo = [];
  var over = S.overtime || timeLeft() <= 0;
  S.phase = over ? 'result' : 'select';
  if (over) { S.overtime = false; S.endAt = 0; S.left = 0; }
  if (w >= 0) { S.banner = { title: S.teams[w].name + ' 승리', text: gameDef(G.id).name + ' 라운드를 가져갔어요', win: w }; sfx('win'); }
  render();
}
function timeUp() {
  var G = S.game; stopSong();
  S.endAt = 0; S.left = 0; S.paused = false; S.hot = null;
  if (G) {
    var sc = G.scores.slice(0, S.teamCount), mx = Math.max.apply(null, sc);
    var lead = sc.filter(function (x) { return x === mx; }).length === 1 && mx > 0 ? sc.indexOf(mx) : -1;
    markUsed(); S.rounds.push({ game: G.id, winner: lead }); if (lead >= 0) S.wins[lead]++;
    S.game = null;
  }
  S.phase = 'result'; $('modal').hidden = true; modalYes = null;
  S.banner = { title: '시간 종료', text: G ? '진행 중이던 라운드는 점수가 높은 팀이 가져가요' : '이제 최종 결과를 확인해요', win: -1 };
  sfx('end'); render();
}
function togglePause() {
  if (S.phase !== 'game' && S.phase !== 'select') return;
  if (!S.endAt && !S.paused) return;
  if (S.paused) { S.endAt = Date.now() + S.left; S.paused = false; }
  else { S.left = timeLeft(); S.paused = true; stopSong(); }
  render();
}
var spinning = false;
function randomPick() {
  if (spinning || S.phase !== 'select' || S.banner) return;
  var ready = GAMES.filter(function (g) { return g.ready; }), n = 0, total = 12 + Math.floor(Math.random() * ready.length);
  spinning = true;
  (function tick() {
    if (S.phase !== 'select') { spinning = false; S.hot = null; return; }
    var g = ready[n % ready.length];
    S.hot = g.id; sfx('tick'); if (A.view === 'main') render(); else sync();
    if (n++ < total) setTimeout(tick, 90 + n * 16);
    else setTimeout(function () { spinning = false; if (S.phase === 'select') startGame(g.id); }, 900);
  })();
}

/* ---------- 노래 점검 ---------- */
function checkSongs() {
  if (location.protocol === 'file:') return ask('점검할 수 없어요', '파일을 직접 연 상태에서는 유튜브가 재생되지 않아요. 인터넷 주소로 열어 주세요.', '확인', '', null);
  var list = songs.filter(function (s) { return parseVid(s.vid); }), i = 0, t = 0;
  loadYT(function () {
    try { yt.player.mute(); } catch (e) {}
    function done(res) { clearTimeout(t); if (i >= list.length) return; A.check[list[i].id] = res; i++; step(); }
    function step() {
      if (A.view !== 'songs' || i >= list.length) {
        yt.onState = yt.onErr = null; try { yt.player.stopVideo(); yt.player.unMute(); } catch (e) {}
        yt.curVid = ''; if (A.view === 'songs') render(); return;
      }
      A.check[list[i].id] = 'run'; render();
      yt.onState = function (st) { if (st === 1) done('ok'); };
      yt.onErr = function () { done('bad'); };
      t = setTimeout(function () { done('unknown'); }, 9000);
      try { yt.player.loadVideoById({ videoId: parseVid(list[i].vid), startSeconds: +list[i].start || 0 }); } catch (e) { done('unknown'); }
    }
    step();
  });
}

/* ---------- 사진 올리기 ---------- */
function addFiles(files) {
  var left = files.length; if (!left) return;
  [].forEach.call(files, function (f) {
    var url = URL.createObjectURL(f), img = new Image();
    img.onload = function () {
      var k = Math.min(1, 1100 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      people.push({ id: uid(), name: f.name.replace(/\.[^.]+$/, ''), hint: '', img: c.toDataURL('image/jpeg', 0.86) });
      URL.revokeObjectURL(url); fin();
    };
    img.onerror = function () { URL.revokeObjectURL(url); fin(); };
    img.src = url;
  });
  function fin() { if (--left === 0) { peopleChanged(); render(); } }
}

/* ---------- 입력 처리 ---------- */
var ACT = {
  theme: function () { S.light = !S.light; render(); },
  sfx: function () { S.sfx = !S.sfx; render(); sfx('score'); },
  beam: function () { window.open('beam.html', 'ssumus-beam', 'popup,width=1280,height=720'); },
  manage: function () { if (A.view === 'main') { A.view = 'songs'; } else { A.view = 'main'; } render(); },
  tab: function (v) { A.view = v; render(); },
  pause: togglePause,
  count: function (v) { S.teamCount = +v; render(); },
  minutes: function (v) { S.minutes = +v; render(); },
  pick: function (v) { S.pickMode = v; render(); },
  color: function (v, i) {
    var usedC = teams().map(function (t) { return t.color; }), c = S.teams[i].color;
    do { c = (c + 1) % COLORS.length; } while (usedC.indexOf(c) >= 0 && c !== S.teams[i].color);
    if (S.teams[i].name === COLORS[S.teams[i].color].name + '팀') S.teams[i].name = COLORS[c].name + '팀';
    S.teams[i].color = c; render();
  },
  start: function () {
    S.wins = [0, 0, 0, 0]; S.rounds = []; S.used = { melon: [], person: [] }; S.overtime = false; S.paused = false; S.banner = null;
    S.endAt = Date.now() + S.minutes * 60000; S.phase = 'select'; render();
    if (S.pickMode === 'random') setTimeout(randomPick, 900);
  },
  random: randomPick,
  pickGame: function (v) { if (!spinning) startGame(v); },
  finish: function () { ask('지금 끝낼까요?', '남은 시간과 상관없이 최종 결과로 넘어가요', '끝내기', '계속하기', function () { S.endAt = 0; S.left = 0; S.paused = false; S.hot = null; S.phase = 'result'; sfx('win'); render(); }); },
  win: function (v, i) { S.wins[i] = Math.max(0, S.wins[i] + +v); render(); },
  score: function (v, i) { addScore(i); },
  minus: function (v, i) { var G = S.game; if (G.scores[i] > 0) { A.undo.push(G.scores.slice()); G.scores[i]--; render(); } },
  undo: undo,
  target: function (v) {
    var G = S.game; G.target = Math.max(1, Math.min(10, G.target + +v)); S.targets[G.id] = G.target;
    var w = -1; G.scores.forEach(function (x, i) { if (w < 0 && i < S.teamCount && x >= G.target) w = i; });
    if (w >= 0) return endRound(w); render();
  },
  quit: function () { ask('이 게임을 그만할까요?', '이번 라운드 점수는 사라져요', '그만하기', '계속하기', function () { stopSong(); S.game = null; A.undo = []; S.phase = 'select'; render(); }); },
  dur: function (v) { S.game.dur = +v; render(); },
  play: function () { if (S.playing) stopSong(); else playSong(); },
  reveal: reveal,
  next: function () { nextQ(1); },
  jump: function (v) { nextQ(+v); },
  clearer: function () { var G = S.game; if (G && G.id === 'person' && !G.revealed && G.step < BLUR.length - 1) { G.step++; render(); } },
  hint: function () { var G = S.game, p = curItem(); if (G && G.id === 'person' && p && p.hint && !G.revealed) { G.hint = true; render(); } },
  pmode: function (v) { S.game.mode = v; render(); },
  closeBanner: function () { S.banner = null; render(); if (S.phase === 'result' && !standings().tie) sfx('win'); },
  overtime: function () { S.overtime = true; S.endAt = 0; S.left = 0; S.banner = null; S.phase = 'select'; render(); },
  reset: function () {
    ask('새 게임을 시작할까요?', '지금 기록은 지워지고 팀 설정으로 돌아가요', '새 게임', '취소', function () {
      var keep = { light: S.light, sfx: S.sfx, teams: S.teams, teamCount: S.teamCount, minutes: S.minutes, pickMode: S.pickMode, targets: S.targets };
      S = Object.assign(freshState(), keep); A.undo = []; render();
    });
  },
  addSong: function () { songs.push({ id: uid(), vid: '', start: 0, title: '', artist: '' }); saveSongs(); render(); var l = document.querySelector('.list'); l.scrollTop = l.scrollHeight; },
  delSong: function (v, i) { songs.splice(i, 1); saveSongs(); render(); },
  bulk: function () {
    $('bulk').value.split('\n').forEach(function (line) {
      var p = line.split(/[,\t]/).map(function (x) { return x.trim(); });
      if (parseVid(p[0])) songs.push({ id: uid(), vid: parseVid(p[0]), start: parseInt(p[1], 10) || 0, title: p[2] || '', artist: p[3] || '' });
    });
    saveSongs(); render();
  },
  check: checkSongs,
  upload: function () { $('filepick').click(); },
  delPerson: function (v, i) { people.splice(i, 1); peopleChanged(); render(); },
  mYes: function () { closeModal(true); }, mNo: function () { closeModal(false); }
};
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  var f = ACT[b.dataset.act]; if (f) f(b.dataset.v, +b.dataset.i);
});
document.addEventListener('input', function (e) {
  var t = e.target, i = +t.dataset.i;
  if (t.dataset.in === 'team') { S.teams[i].name = t.value; sync(); }
  else if (t.dataset.in === 'song') { songs[i][t.dataset.f] = t.dataset.f === 'start' ? (parseInt(t.value, 10) || 0) : t.value; saveSongs(); }
  else if (t.dataset.in === 'person') { people[i][t.dataset.f] = t.value; peopleChanged(); }
});
$('filepick').addEventListener('change', function (e) { addFiles(e.target.files); e.target.value = ''; });

function handleKey(k) {
  if (S.banner) { if (k === 'Enter' || k === 'Escape' || k === ' ') ACT.closeBanner(); return; }
  if (A.view !== 'main') return;
  if ((k === 'p' || k === 'P' || k === 'ㅔ')) return togglePause();
  if (S.phase === 'select' && (k === 'r' || k === 'R' || k === 'ㄱ')) return randomPick();
  if (S.phase !== 'game' || !S.game) return;
  var G = S.game;
  if (k === ' ') { if (G.id === 'melon') ACT.play(); else ACT.clearer(); }
  else if (k === 'Enter') reveal();
  else if (k === 'ArrowRight' || k === 'n' || k === 'N' || k === 'ㅜ') nextQ(1);
  else if (k === 'z' || k === 'Z' || k === 'ㅋ') undo();
  else if (k === 'h' || k === 'H' || k === 'ㅗ') ACT.hint();
  else if (/^[1-4]$/.test(k)) addScore(+k - 1);
}
document.addEventListener('keydown', function (e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('modal').hidden) { if (e.key === 'Escape') closeModal(false); return; }
  var tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
  if (e.key === 'Escape' && S.phase === 'game' && A.view === 'main' && !S.banner) return ACT.quit();
  handleKey(e.key);
});
if (chan) chan.onmessage = function (e) {
  var m = e.data || {};
  if (m.t === 'ping') { A.beamAt = Date.now(); }
  else if (m.t === 'hello') { A.beamAt = Date.now(); sync(); }
  else if (m.t === 'key' && $('modal').hidden) handleKey(m.key);
};
addEventListener('resize', function () { fit(); placeYT(); });
var lastTick = 0;
setInterval(function () {
  var run = S.endAt && !S.paused && !S.overtime && (S.phase === 'game' || S.phase === 'select');
  if (run) {
    var left = timeLeft();
    if (left <= 0) return timeUp();
    var sec = Math.ceil(left / 1000);
    if (sec <= 10 && sec !== lastTick) { lastTick = sec; sfx('tick'); }
  }
  paintTop();
}, 250);

fit();
S.playing = false; S.hot = null;
openDb(function () {
  if (S.phase === 'game' && !S.game) S.phase = 'select';
  render();
  if (S.phase === 'game' && S.game.id === 'melon') loadYT(gameYT);
});
