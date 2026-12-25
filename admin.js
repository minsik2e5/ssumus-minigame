'use strict';
/* 관리자 화면 — 게임 진행을 맡는다. 상태를 바꾸고 빔 화면으로 보낸다. */

var A = { view: 'main', undo: [], beamAt: 0, check: {}, pv: null, pcheck: {}, pfilter: 'all', ptarget: null };

function sync() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  post({ t: 'state', S: S });
}
function saveSongs() {
  var base = {}, st = { mine: [], edits: {} };
  baseSongs().forEach(function (b) { b = normSong(b); base[b.id] = b; });
  songs.forEach(function (s) {
    var b = s.base && base[s.id], e = {}, n = 0;
    SONG_FIELDS.forEach(function (f) { if (!b || s[f] !== b[f]) { e[f] = s[f]; n++; } });
    if (!b) { e.id = s.id; st.mine.push(e); } else if (n) st.edits[s.id] = e;   // 기본 곡은 고친 칸만 저장
  });
  try { localStorage.setItem(SONG_KEY, JSON.stringify(st)); } catch (e) {}
  post({ t: 'data' });
}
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
  var many = S.teamCount > 4, nums = []; for (var n = 1; n <= MAX_TEAMS; n++) nums.push([n, n]);
  var rows = teams().map(function (t, i) {
    return '<div class="teamrow"><span class="dot" style="background:' + tcolor(i) + '"></span><label for="team' + i + '">' + (i + 1) + '팀</label>' +
      '<input id="team' + i + '" data-in="team" data-i="' + i + '" maxlength="8" value="' + esc(t.name) + '">' +
      '<button class="btn small" data-act="color" data-i="' + i + '" aria-label="' + esc(t.name) + ' 색 바꾸기">' + (many ? '색' : '색 바꾸기') + '</button></div>';
  }).join('');
  return '<div class="setup grow"><div class="card left"><div class="row"><div class="label">팀 수</div><div class="hint">1팀부터 10팀까지</div></div><div class="nseg">' +
    seg('팀 수', 'count', nums, S.teamCount) + '</div><div class="teamgrid' + (many ? ' many' : '') + '">' + rows + '</div>' +
    '<div class="guide" style="margin-top:auto"><b>빔 쓰는 방법</b> ① 오른쪽 위 ‘빔 화면 열기’ ② 새 창을 빔 쪽 화면으로 끌어다 놓기 ③ 그 창에서 F를 눌러 전체 화면. 조작은 이 창에서 해요.</div></div>' +
    '<div class="right"><div class="card opt"><div class="row"><div class="label">제한 시간</div><div class="hint">끝나면 라운드 승이 많은 팀 우승</div></div>' +
    seg('제한 시간', 'minutes', [[20, '20분'], [30, '30분'], [40, '40분'], [50, '50분']], S.minutes) + '</div>' +
    '<div class="card opt"><div class="row"><div class="label">첫 게임 고르는 방법</div><div class="hint">' + (MELON_BOARD ? '' : '노래 ' + playable().length + '곡 · ') + '인물 ' + playablePeople().length + '명</div></div>' +
    seg('첫 게임 고르는 방법', 'pick', [['random', '랜덤으로 뽑기'], ['manual', '직접 고르기']], S.pickMode) + '</div>' +
    '<button class="start" data-act="start">게임 시작</button></div></div>';
}

/* ---------- 게임 고르기 / 결과 ---------- */
function winsPanel(title) {
  return '<div class="card panel' + (S.teamCount > 5 ? ' many' : '') + '"><div class="label">' + title + '</div>' + teams().map(function (t, i) {
    return '<div class="wrow"><div class="nm"><span class="dot" style="background:' + tcolor(i) + '"></span>' + esc(t.name) + '</div><div class="pm">' +
      '<button data-act="win" data-i="' + i + '" data-v="-1" aria-label="' + esc(t.name) + ' 1승 빼기">−</button><b>' + S.wins[i] + '승</b>' +
      '<button data-act="win" data-i="' + i + '" data-v="1" aria-label="' + esc(t.name) + ' 1승 더하기">+</button></div></div>';
  }).join('') + '<div class="hint">잘못 기록됐을 때만 − / + 로 고쳐요</div></div>';
}
function vSelect() {
  var list = GAMES.map(function (g) {
    var n = g.id === 'melon' ? (MELON_BOARD ? '점수판' : playable().length + '곡') : g.id === 'person' ? playablePeople().length + '명' : '준비 중';
    return '<button class="pickrow' + (S.hot === g.id ? ' hot' : '') + '" data-act="pickGame" data-v="' + g.id + '"' + (g.ready ? '' : ' disabled') + '>' +
      '<span class="ico">' + ICON[g.id] + '</span><span class="nm">' + g.name + '</span><span class="hint">' + n + ' · ' + (S.targets[g.id] || g.target) + '점 선취</span></button>';
  }).join('');
  return '<div class="cols grow"><div class="card panel"><div class="row"><div class="label">' + (S.rounds.length + 1) + '라운드 게임 고르기</div>' +
    '<button class="btn small primary" data-act="random">랜덤으로 뽑기 (R)</button></div>' + list +
    '<div class="row" style="margin-top:auto"><div class="hint">인물퀴즈에 낼 묶음</div><div style="display:flex;gap:6px">' + GROUPS.map(function (g) {
      var n = people.filter(function (p) { return p.group === g[0] && !p.off && p.img && p.name; }).length; if (!n) return '';
      return '<button class="tog wide' + (groupOn(g[0]) ? ' on' : '') + '" data-act="togGroup" data-v="' + g[0] + '" aria-pressed="' + groupOn(g[0]) + '">' + g[1] + ' ' + n + '</button>';
    }).join('') + '</div></div></div>' +
    '<div class="side">' + winsPanel('지금까지 라운드 승') + '<button class="btn" data-act="finish">지금 끝내고 결과 보기</button></div></div>';
}
function vResult() {
  var st = standings();
  var name = st.tie ? (st.top === 0 ? '승부 없음' : '공동 1위 · 연장전을 해 보세요') : S.teams[st.champs[0]].name + ' 우승';
  return '<div class="cols grow"><div class="card panel" style="gap:14px"><div><div class="hint">' + S.rounds.length + '라운드 진행</div>' +
    '<h1 style="font-size:52px;margin-top:8px">' + esc(name) + '</h1></div>' +
    '<div class="rlog">' + (S.rounds.length ? S.rounds.map(function (r, k) {
      var w = r.winner >= 0 ? S.teams[r.winner] : null;
      return '<div class="rl"><span class="no">' + (k + 1) + '라운드</span><span class="g">' + gameDef(r.game).name + '</span>' +
        (w ? '<span class="w"><span class="dot" style="background:' + tcolor(r.winner) + '"></span>' + esc(w.name) + ' 승</span>' : '<span class="w none">무승부</span>') + '</div>';
    }).join('') : '<div class="hint">끝난 라운드가 없어요</div>') + '</div>' +
    '<div class="hint" style="line-height:1.7">빔 화면에 최종 결과가 떠 있어요. 동점이면 연장전 한 판으로 승부를 낼 수 있어요.</div>' +
    '<div style="display:flex;gap:10px"><button class="btn' + (st.tie ? ' primary' : '') + '" style="flex:1" data-act="overtime">연장전 한 판</button>' +
    '<button class="btn' + (st.tie ? '' : ' primary') + '" style="flex:1" data-act="reset">새 게임</button></div></div>' +
    '<div class="side">' + winsPanel('최종 라운드 승') + '</div></div>';
}

/* ---------- 게임 진행 ---------- */
function scorePanel() {
  var G = S.game, board = G.id === 'melon' && MELON_BOARD, keyTxt = S.teamCount > 9 ? '1~9·0' : S.teamCount > 1 ? '1~' + S.teamCount : '1';
  return '<div class="side"><div class="card panel' + (S.teamCount > 5 ? ' many' : '') + '"><div class="row"><div class="label">점수</div><div class="pm">' +
    '<button data-act="target" data-v="-1" aria-label="목표 점수 줄이기">−</button><b>' + G.target + '점 선취</b>' +
    '<button data-act="target" data-v="1" aria-label="목표 점수 늘리기">+</button></div></div>' +
    teams().map(function (t, i) {
      return '<div class="srow"><div class="nm"><kbd>' + (i + 1) % 10 + '</kbd><span class="dot" style="background:' + tcolor(i) + '"></span>' + esc(t.name) + '</div>' +
        '<div class="pm"><button data-act="minus" data-i="' + i + '" aria-label="' + esc(t.name) + ' 1점 빼기">−</button><b class="big">' + G.scores[i] + '</b>' +
        '<button class="plus" style="background:' + tcolor(i) + '" data-act="score" data-i="' + i + '" aria-label="' + esc(t.name) + ' 1점 주기">+1</button></div></div>';
    }).join('') +
    '<div style="display:flex;gap:8px;margin-top:auto"><button class="btn small" style="flex:1" data-act="undo"' + (A.undo.length ? '' : ' disabled') + '>되돌리기 (Z)</button>' +
    '<button class="btn small" style="flex:1" data-act="quit">게임 나가기</button></div></div>' +
    (board ? '<div class="keys"><span><kbd>' + keyTxt + '</kbd>득점</span><span><kbd>Z</kbd>되돌리기</span><span><kbd>Esc</kbd>나가기</span></div></div>' :
    '<div class="keys"><span><kbd>Space</kbd>' + (G.id === 'melon' ? '도입부' : '더 보기') + '</span>' + (G.id === 'melon' ? '<span><kbd>H</kbd>하이라이트</span>' : '') + '<span><kbd>Enter</kbd>정답</span><span><kbd>→</kbd>다음</span><span><kbd>' + keyTxt + '</kbd>득점</span>' +
    (G.id === 'person' ? '<span><kbd>H</kbd>힌트</span>' : '') + '</div></div>');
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
function vBoard() {
  var G = S.game, n = S.teamCount, cols = n <= 3 ? n : n <= 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : 5;
  return '<div class="cols grow"><div class="card panel"><div class="row"><div class="label">노래퀴즈 점수판</div>' +
    '<div class="hint">유튜브는 직접 틀고, 맞힌 팀을 눌러 1점을 줘요</div></div>' +
    '<div class="tiles" style="grid-template-columns:repeat(' + cols + ',minmax(0,1fr))">' + teams().map(function (t, i) {
      return '<button class="tile" style="--tc:' + tcolor(i) + '" data-act="score" data-i="' + i + '" aria-label="' + esc(t.name) + ' 1점 주기">' +
        '<span class="tnm"><kbd>' + (i + 1) % 10 + '</kbd>' + esc(t.name) + '</span><b>' + G.scores[i] + '</b><span class="tplus">+1</span></button>';
    }).join('') + '</div></div>' + scorePanel() + '</div>';
}
function partCtl(k, key) {
  var G = S.game, on = S.playing && G.part === k, nm = PARTS[k];
  return '<div class="partctl"><button class="btn' + (k === 'intro' ? ' primary' : '') + '" data-act="play" data-v="' + k + '">' + (on ? '멈춤' : nm) + ' (' + key + ')</button>' +
    '<div class="pm len"><button data-act="len" data-v="' + k + ':-1" aria-label="' + nm + ' 길이 1초 줄이기"' + (S.len[k] <= LEN_MIN ? ' disabled' : '') + '>−</button><b>' + S.len[k] + '초</b>' +
    '<button data-act="len" data-v="' + k + ':1" aria-label="' + nm + ' 길이 1초 늘리기"' + (S.len[k] >= LEN_MAX ? ' disabled' : '') + '>+</button></div></div>';
}
function vMelon() {
  var G = S.game, list = gameList(), s = curItem();
  if (!s) return '<div class="cols grow">' + emptyPanel('노래가 아직 없어요.<br>문제 관리에서 유튜브 주소를 먼저 넣어 주세요.') + scorePanel() + '</div>';
  var warn = location.protocol === 'file:' ? '<div class="warn">파일을 직접 열면 유튜브가 재생되지 않아요. 인터넷 주소로 열어 주세요.</div>' : '';
  return '<div class="cols grow"><div class="card panel">' +
    '<div class="row"><div class="qno">문제 <b>' + (G.idx % list.length + 1) + '</b> / ' + list.length + '</div>' +
    '<div class="state' + (G.revealed ? ' on' : '') + '">' + (G.revealed ? '정답 공개됨' : S.playing ? (PARTS[G.part] || '') + ' 재생 중' : '빔에는 가려져 있어요') + '</div></div>' +
    '<div class="now"><div class="ytslot" id="ytslot"></div><div style="min-width:0"><div class="hint">정답 (관리자만 보여요)</div>' +
    '<div class="ans">' + esc(s.title || '(제목 없음)') + '</div><div class="ansub">' + esc(s.artist || '') + '</div>' +
    '<div class="ansub">도입부 ' + mmss(s.intro) + ' · 하이라이트 ' + mmss(s.hl) + '</div>' + warn +
    '<div class="warn" id="ytErr"' + (A.ytErr ? '' : ' hidden') + '>' + esc(A.ytErr || '') + '</div></div></div>' +
    '<div class="row">' + partCtl('intro', 'Space') + partCtl('hl', 'H') + '</div>' +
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
  if (MELON_BOARD) return '<div class="row"><div class="label">인물 ' + people.length + '명</div><div class="hint">고친 내용은 바로 저장돼요</div></div>';
  return '<div class="row"><div style="width:300px">' + seg('관리할 것', 'tab', [['songs', '노래 ' + songs.length + '곡'], ['people', '인물 ' + people.length + '명']], cur) + '</div>' +
    '<div class="hint">' + (cur === 'songs' ? '쓸 수 있는 노래 ' + playable().length + '곡 · 고친 내용은 이 브라우저에 바로 저장돼요' : '고친 내용은 바로 저장돼요') + '</div></div>';
}
function pvBar(s) {
  return '<div class="pvbar"><div class="ytslot sm" id="ytslot"></div><div class="pvmain">' +
    '<div class="row"><div class="pvtitle"><b>' + esc(s.title || '(제목 없음)') + '</b> ' + esc(s.artist || '') + '</div>' +
    '<div class="hint">노래를 틀어 놓고, 시작할 곳에서 ‘여기부터’ 버튼을 눌러요</div></div>' +
    '<div class="row"><b class="pvtime" id="pvTime">0:00</b><input type="range" id="pvSeek" data-in="pvSeek" aria-label="재생 위치" min="0" max="240" step="1" value="0"><span class="pvtime hint" id="pvDur">0:00</span></div>' +
    '<div class="pvbtns"><button class="btn small" data-act="pvToggle" id="pvToggle">재생</button>' +
    '<button class="btn small" data-act="pvNudge" data-v="-5">−5초</button><button class="btn small" data-act="pvNudge" data-v="-1">−1초</button>' +
    '<button class="btn small" data-act="pvNudge" data-v="1">+1초</button><button class="btn small" data-act="pvNudge" data-v="5">+5초</button>' +
    '<button class="btn small primary" data-act="pvSet" data-v="intro">여기부터 도입부</button><button class="btn small primary" data-act="pvSet" data-v="hl">여기부터 하이라이트</button>' +
    '<button class="btn small" data-act="pvPlay" data-v="intro">도입부 듣기</button><button class="btn small" data-act="pvPlay" data-v="hl">하이라이트 듣기</button>' +
    '<button class="btn small" data-act="pvClose">닫기</button></div>' +
    '<div class="warn" id="pvErr" hidden></div></div></div>';
}
function vSongs() {
  var pv = A.pv && songById(A.pv.id);
  var rows = songs.map(function (s, i) {
    var st = A.check[s.id], nm = esc(s.title || '이 곡');
    var stTxt = !parseVid(s.vid) ? '<span class="bad">주소 확인</span>' : st === 'ok' ? '<span class="good">재생됨</span>' : st === 'bad' ? '<span class="bad">재생 막힘</span>' : st === 'run' ? '확인 중' : st === 'unknown' ? '응답 없음' : '';
    return '<div class="item' + (s.off ? ' off' : '') + (pv === s ? ' sel' : '') + '">' +
      '<button class="tog" data-act="togSong" data-i="' + i + '" aria-pressed="' + !s.off + '" aria-label="' + nm + ' 문제로 쓰기">' + (s.off ? '끔' : '켬') + '</button>' +
      '<input aria-label="제목" placeholder="제목" style="flex:1.4" data-in="song" data-f="title" data-i="' + i + '" value="' + esc(s.title) + '">' +
      '<input aria-label="가수" placeholder="가수" style="flex:1" data-in="song" data-f="artist" data-i="' + i + '" value="' + esc(s.artist) + '">' +
      '<input aria-label="유튜브 주소" placeholder="유튜브 주소" style="flex:1.1" data-in="song" data-f="vid" data-i="' + i + '" value="' + esc(s.vid) + '">' +
      '<input class="num" aria-label="도입부 시작 초" inputmode="numeric" data-in="song" data-f="intro" data-i="' + i + '" value="' + s.intro + '">' +
      '<input class="num" aria-label="하이라이트 시작 초" inputmode="numeric" data-in="song" data-f="hl" data-i="' + i + '" value="' + s.hl + '">' +
      '<div class="st">' + stTxt + '</div>' +
      '<button class="btn small" data-act="pvOpen" data-i="' + i + '" aria-label="' + nm + ' 듣고 시작 지점 맞추기"' + (parseVid(s.vid) ? '' : ' disabled') + '>듣고 맞추기</button>' +
      (s.base ? '<span class="basetag" title="사이트에 딸린 기본 곡이에요. 지울 수는 없고 끌 수 있어요.">기본</span>'
        : '<button class="del" data-act="delSong" data-i="' + i + '" aria-label="' + nm + ' 지우기">×</button>') + '</div>';
  }).join('') || '<div class="hint" style="padding:20px">노래가 없어요. 아래에서 추가해 주세요.</div>';
  var head = '<div class="lhead"><span style="width:52px">쓰기</span><span style="flex:1.4">제목</span><span style="flex:1">가수</span><span style="flex:1.1">유튜브 주소</span>' +
    '<span style="width:76px">도입부(초)</span><span style="width:76px">하이라이트(초)</span><span style="width:64px">점검</span><span style="width:98px"></span><span style="width:44px"></span></div>';
  var foot = pv ? pvBar(pv)
    : '<div class="row" style="align-items:flex-end"><div style="flex:1"><label class="hint" for="bulk">여러 곡 한꺼번에 넣기 — 한 줄에 한 곡: 유튜브 주소, 하이라이트 시작 초, 제목, 가수</label>' +
      '<textarea id="bulk" placeholder="https://youtu.be/..., 60, 제목, 가수"></textarea></div>' +
      '<div style="display:flex;gap:8px"><button class="btn small" data-act="bulk">한꺼번에 넣기</button><button class="btn small" data-act="addSong">한 곡 추가</button>' +
      '<button class="btn small primary" data-act="check">재생 점검</button></div></div>';
  return mgrTabs('songs') + '<div class="card mgr grow">' + head + '<div class="list">' + rows + '</div>' + foot + '</div>';
}
function vPeople() {
  var f = A.pfilter || 'all', cnt = {};
  people.forEach(function (p) { cnt[p.group] = (cnt[p.group] || 0) + 1; });
  var tabs = [['all', '전체 ' + people.length]].concat(GROUPS.map(function (g) { return [g[0], g[1] + ' ' + (cnt[g[0]] || 0)]; }));
  var noimg = people.filter(function (p) { return !p.img; }).length;
  var rows = people.map(function (p, i) {
    if (f !== 'all' && p.group !== f) return '';
    var st = A.pcheck[p.id];
    var stTxt = !p.img ? '<span class="bad">사진 없음</span>' : st === 'ok' ? '<span class="good">잘 보임</span>' : st === 'bad' ? '<span class="bad">안 보임</span>' : st === 'run' ? '확인 중' : (p.own ? '직접 올림' : '');
    return '<div class="item' + (p.off ? ' off' : '') + '">' +
      '<button class="tog' + (p.off ? '' : ' on') + '" data-act="togPerson" data-i="' + i + '" aria-pressed="' + !p.off + '" aria-label="' + esc(p.name || '이 인물') + ' 쓰기">' + (p.off ? '끔' : '켬') + '</button>' +
      (p.img ? '<img alt="" src="' + esc(p.img) + '">' : '<div class="noimg">없음</div>') +
      '<input aria-label="이름" placeholder="이름 (정답)" style="flex:1" data-in="person" data-f="name" data-i="' + i + '" value="' + esc(p.name) + '">' +
      '<input aria-label="힌트" placeholder="힌트 (없어도 돼요)" style="flex:1.5" data-in="person" data-f="hint" data-i="' + i + '" value="' + esc(p.hint) + '">' +
      '<div class="grp">' + groupName(p.group) + (p.src ? '<br><a href="' + esc(p.src) + '" target="_blank" rel="noopener">' + esc(p.lic || '출처') + '</a>' : '') + '</div>' +
      '<div class="st">' + stTxt + '</div>' +
      '<button class="btn small" data-act="swapPhoto" data-i="' + i + '">' + (p.img ? '사진 바꾸기' : '사진 넣기') + '</button>' +
      (p.base ? (p.own ? '<button class="del" data-act="resetPhoto" data-i="' + i + '" aria-label="' + esc(p.name) + ' 기본 사진으로 되돌리기">↺</button>' : '<span style="width:44px;flex:none"></span>')
        : '<button class="del" data-act="delPerson" data-i="' + i + '" aria-label="' + esc(p.name || '이 인물') + ' 지우기">×</button>') + '</div>';
  }).join('') || '<div class="hint" style="padding:20px;line-height:1.7">이 묶음에는 아직 인물이 없어요.</div>';
  var onoff = GROUPS.map(function (g) {
    if (!cnt[g[0]]) return '';
    return '<button class="tog wide' + (groupOn(g[0]) ? ' on' : '') + '" data-act="togGroup" data-v="' + g[0] + '" aria-pressed="' + groupOn(g[0]) + '">' + g[1] + ' ' + (groupOn(g[0]) ? '출제' : '제외') + '</button>';
  }).join('');
  return mgrTabs('people') + '<div class="card mgr grow">' +
    '<div class="row"><div style="flex:1">' + seg('보여줄 묶음', 'pfilter', tabs, f) + '</div></div>' +
    '<div class="row"><div class="hint">게임에 낼 묶음 (지금 낼 수 있는 인물 ' + playablePeople().length + '명' + (noimg ? ' · 사진 없는 인물 ' + noimg + '명' : '') + ')</div><div style="display:flex;gap:6px">' + onoff + '</div></div>' +
    '<div class="list">' + rows + '</div>' +
    '<div class="row"><div class="hint" style="line-height:1.6">여러 장을 한꺼번에 올리면 파일 이름이 같은 인물 칸에 들어가요. (예: 짱구.jpg)<br>직접 올린 사진은 이 컴퓨터의 이 브라우저에만 저장돼요.</div>' +
    '<div style="display:flex;gap:8px"><button class="btn small" data-act="checkPhotos">사진 점검</button><button class="btn small primary" data-act="upload">사진 올리기</button></div></div></div>';
}

/* ---------- 그리기 ---------- */
function render() {
  document.body.className = 'admin' + (S.light ? ' light' : '');
  var html;
  if (A.view === 'songs') html = vSongs();
  else if (A.view === 'people') html = vPeople();
  else if (S.phase === 'setup') html = vSetup();
  else if (S.phase === 'select') html = vSelect();
  else if (S.phase === 'game' && S.game) html = S.game.id === 'melon' ? (MELON_BOARD ? vBoard() : vMelon()) : vPerson();
  else html = vResult();
  var l = document.querySelector('.list'), top = l ? l.scrollTop : 0;
  $('view').innerHTML = topBar() + (A.view === 'main' ? bannerStrip() : '') + html;
  l = document.querySelector('.list'); if (l) l.scrollTop = top;
  paintTop(); placeYT(); paintPv(); sync();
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
function rerender() { if (A.view === 'main') render(); else sync(); }
function gameYT() {
  yt.onState = function (st) {
    var G = S.game;
    if (st === 1) {
      if (yt.pending) {            // 방금 누른 재생이 실제로 시작된 순간부터 길이를 잰다
        var part = yt.pending; yt.pending = null; clearTimeout(yt.stopT);
        var limited = G && G.id === 'melon' && !G.revealed;
        S.snip = { at: Date.now(), dur: limited ? S.len[part] : 0, part: part };
        if (limited) yt.stopT = setTimeout(stopSong, S.len[part] * 1000);
      }
      S.playing = true; rerender();
    } else if ((st === 2 || st === 0) && !yt.pending) setPlaying(false);
  };
  yt.onErr = function (code) {
    yt.pending = null;
    A.ytErr = (code === 101 || code === 150 ? '이 영상은 다른 사이트에서 재생이 막혀 있어요.' : '이 영상을 불러오지 못했어요.') + ' 다음 곡으로 넘어가 주세요.';
    setPlaying(false);
  };
}
function setPlaying(on) { if (S.playing === on && !A.ytErr) return; S.playing = on; rerender(); }
function playPart(part) {
  var s = curItem(), G = S.game; if (!s || !G || G.id !== 'melon') return;
  A.ytErr = ''; G.part = part;
  loadYT(function () {
    gameYT(); yt.pending = part; clearTimeout(yt.stopT);
    try {
      var vid = parseVid(s.vid), at = s[part] || 0;
      if (yt.curVid !== vid) { yt.curVid = vid; yt.player.loadVideoById({ videoId: vid, startSeconds: at }); }
      else { yt.player.pauseVideo(); yt.player.seekTo(at, true); yt.player.playVideo(); }
    } catch (e) {}
  });
}
function stopSong() {
  clearTimeout(yt.stopT); yt.pending = null;
  try { if (yt.ready) yt.player.pauseVideo(); } catch (e) {}
  if (S.playing) { S.playing = false; rerender(); }
}

/* ---------- 문제 관리에서 듣고 시작 지점 맞추기 ---------- */
function pvTime() { try { return yt.player.getCurrentTime() || 0; } catch (e) { return 0; } }
function pvOpen(i) {
  var s = songs[i]; if (!s || !parseVid(s.vid)) return;
  if (location.protocol === 'file:') return ask('들을 수 없어요', '파일을 직접 연 상태에서는 유튜브가 재생되지 않아요. 인터넷 주소로 열어 주세요.', '확인', '', null);
  A.pv = { id: s.id, playing: false, err: '' }; render();
  loadYT(function () {
    if (!A.pv || A.pv.id !== s.id) return;
    yt.onState = function (st) { if (A.pv) { A.pv.playing = st === 1; if (st === 1) A.pv.err = ''; paintPv(); } };
    yt.onErr = function (code) { if (A.pv) { A.pv.playing = false; A.pv.err = code === 101 || code === 150 ? '이 영상은 다른 사이트에서 재생이 막혀 있어요. 다른 주소로 바꿔 주세요.' : '이 영상을 불러오지 못했어요. 주소를 확인해 주세요.'; paintPv(); } };
    try { yt.player.unMute(); yt.curVid = parseVid(s.vid); yt.player.loadVideoById({ videoId: yt.curVid, startSeconds: s.hl || 0 }); } catch (e) {}
  });
}
function pvClose() {
  if (!A.pv) return;
  A.pv = null; yt.onState = yt.onErr = null; yt.curVid = '';
  try { if (yt.ready) yt.player.pauseVideo(); } catch (e) {}
}
function paintPv() {
  if (!A.pv || !$('pvTime')) return;
  var t = yt.ready ? pvTime() : 0, d = 0;
  try { if (yt.ready) d = yt.player.getDuration() || 0; } catch (e) {}
  $('pvTime').textContent = mmss(t); $('pvDur').textContent = d ? mmss(d) : '';
  var sk = $('pvSeek'); if (d) sk.max = Math.floor(d); if (document.activeElement !== sk) sk.value = Math.floor(t);
  $('pvToggle').textContent = A.pv.playing ? '멈춤' : '재생';
  $('pvErr').hidden = !A.pv.err; $('pvErr').textContent = A.pv.err;
}
function placeYT() {
  var w = $('ytwrap'), slot = $('ytslot');
  if (!slot) { w.style.left = '-9999px'; return; }
  w.style.width = slot.offsetWidth + 'px'; w.style.height = slot.offsetHeight + 'px';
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
  var pool = id === 'melon' ? (MELON_BOARD ? [] : playable()) : playablePeople();
  var used = S.used[id] || [];
  var fresh = pool.filter(function (x) { return used.indexOf(x.id) < 0; });
  if (!fresh.length) { S.used[id] = []; fresh = pool; }
  S.game = { id: id, target: S.targets[id] || def.target, scores: zeros(), order: shuffle(fresh).map(function (x) { return x.id; }), idx: 0, revealed: false, part: null, step: 0, mode: 'blur', hint: false, origin: newOrigin() };
  A.undo = []; A.ytErr = ''; S.phase = 'game'; S.hot = null; S.playing = false; S.snip = null; yt.curVid = '';
  render();
  if (id === 'melon' && !MELON_BOARD && S.game.order.length) loadYT(gameYT);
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
  G.idx += k || 1; G.revealed = false; G.part = null; G.step = 0; G.hint = false; G.origin = newOrigin();
  render();
}
function reveal() {
  var G = S.game; if (!G || !G.order.length || G.revealed) return;
  G.revealed = true; clearTimeout(yt.stopT); if (S.snip) S.snip.dur = 0; sfx('reveal'); render();
  if (G.id === 'melon' && !S.playing) playPart('hl');   // 듣는 중이면 끊지 않고 그대로 이어서 들려준다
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
  pvClose();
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
      try { yt.player.loadVideoById({ videoId: parseVid(list[i].vid), startSeconds: list[i].hl || 0 }); } catch (e) { done('unknown'); }
    }
    step();
  });
}

/* ---------- 사진 올리기 ---------- */
function normName(x) { return String(x || '').replace(/\.[^.]+$/, '').replace(/[\s_\-()]/g, '').toLowerCase(); }
function addFiles(files) {
  var left = files.length, target = A.ptarget; A.ptarget = null; if (!left) return;
  [].forEach.call(files, function (f) {
    var url = URL.createObjectURL(f), img = new Image();
    img.onload = function () {
      var k = Math.min(1, 1100 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      var data = c.toDataURL('image/jpeg', 0.86), nm = f.name.replace(/\.[^.]+$/, '');
      var p = target ? personById(target) : people.filter(function (x) { return normName(x.name) === normName(nm); })[0];
      if (p) { p.img = data; p.own = true; p.lic = p.credit = p.src = ''; delete A.pcheck[p.id]; }
      else people.push({ id: uid(), base: false, group: 'mine', name: nm, hint: '', img: data, own: true, off: false, lic: '', credit: '', src: '' });
      URL.revokeObjectURL(url); fin();
    };
    img.onerror = function () { URL.revokeObjectURL(url); fin(); };
    img.src = url;
  });
  function fin() { if (--left === 0) { peopleChanged(); render(); } }
}
function checkPhotos() {
  var list = people.filter(function (p) { return p.img; }), left = list.length;
  if (!left) return render();
  list.forEach(function (p) {
    A.pcheck[p.id] = 'run';
    var im = new Image();
    im.onload = function () { A.pcheck[p.id] = 'ok'; fin(); };
    im.onerror = function () { A.pcheck[p.id] = 'bad'; fin(); };
    im.src = p.img;
  });
  render();
  function fin() { if (--left === 0 && A.view === 'people') render(); }
}

/* ---------- 입력 처리 ---------- */
var ACT = {
  theme: function () { S.light = !S.light; render(); },
  sfx: function () { S.sfx = !S.sfx; render(); sfx('score'); },
  beam: function () { window.open('beam.html', 'ssumus-beam', 'popup,width=1280,height=720'); },
  manage: function () { pvClose(); listTop(); if (A.view === 'main') { A.view = MELON_BOARD ? 'people' : 'songs'; } else { A.view = 'main'; } render(); },
  tab: function (v) { pvClose(); listTop(); A.view = v; render(); },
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
    S.wins = zeros(); S.rounds = []; S.used = { melon: [], person: [] }; S.overtime = false; S.paused = false; S.banner = null;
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
    var G = S.game; G.target = Math.max(1, Math.min(30, G.target + +v)); S.targets[G.id] = G.target;
    var w = -1; G.scores.forEach(function (x, i) { if (w < 0 && i < S.teamCount && x >= G.target) w = i; });
    if (w >= 0) return endRound(w); render();
  },
  quit: function () { ask('이 게임을 그만할까요?', '이번 라운드 점수는 사라져요', '그만하기', '계속하기', function () { stopSong(); S.game = null; A.undo = []; S.phase = 'select'; render(); }); },
  len: function (v) {
    var p = String(v).split(':'), k = p[0], G = S.game;
    S.len[k] = Math.max(LEN_MIN, Math.min(LEN_MAX, S.len[k] + +p[1]));
    if (S.playing && G && !G.revealed && S.snip && S.snip.dur && S.snip.part === k) {   // 듣는 중에 바꾸면 지금 재생에도 바로 적용
      S.snip.dur = S.len[k]; clearTimeout(yt.stopT);
      var rest = S.snip.at + S.len[k] * 1000 - Date.now();
      if (rest <= 0) return stopSong();
      yt.stopT = setTimeout(stopSong, rest);
    }
    render();
  },
  play: function (v) { var G = S.game; if (!G || G.id !== 'melon' || MELON_BOARD) return; v = v === 'hl' ? 'hl' : 'intro'; if (S.playing && G.part === v) stopSong(); else playPart(v); },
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
      var keep = { light: S.light, sfx: S.sfx, teams: S.teams, teamCount: S.teamCount, minutes: S.minutes, pickMode: S.pickMode, targets: S.targets, len: S.len };
      S = Object.assign(freshState(), keep); A.undo = []; render();
    });
  },
  addSong: function () { songs.push(normSong({ id: uid() })); saveSongs(); render(); var l = document.querySelector('.list'); l.scrollTop = l.scrollHeight; },
  delSong: function (v, i) { if (!songs[i] || songs[i].base) return; if (A.pv && A.pv.id === songs[i].id) pvClose(); songs.splice(i, 1); saveSongs(); render(); },
  togSong: function (v, i) { songs[i].off = !songs[i].off; saveSongs(); render(); },
  pvOpen: function (v, i) { pvOpen(i); },
  pvClose: function () { pvClose(); render(); },
  pvToggle: function () { try { if (A.pv.playing) yt.player.pauseVideo(); else yt.player.playVideo(); } catch (e) {} },
  pvNudge: function (v) { try { yt.player.seekTo(Math.max(0, pvTime() + +v), true); } catch (e) {} setTimeout(paintPv, 150); },
  pvPlay: function (v) { var s = A.pv && songById(A.pv.id); if (!s) return; try { yt.player.seekTo(s[v] || 0, true); yt.player.playVideo(); } catch (e) {} },
  pvSet: function (v) { var s = A.pv && songById(A.pv.id); if (!s || !yt.ready) return; s[v] = Math.floor(pvTime()); saveSongs(); render(); },
  bulk: function () {
    $('bulk').value.split('\n').forEach(function (line) {
      var p = line.split(/[,\t]/).map(function (x) { return x.trim(); });
      if (parseVid(p[0])) songs.push(normSong({ id: uid(), vid: parseVid(p[0]), intro: 0, hl: p[1], title: p[2] || '', artist: p[3] || '' }));
    });
    saveSongs(); render();
  },
  check: checkSongs,
  upload: function () { A.ptarget = null; $('filepick').click(); },
  delPerson: function (v, i) { people.splice(i, 1); peopleChanged(); render(); },
  togPerson: function (v, i) { people[i].off = !people[i].off; peopleChanged(); render(); },
  togGroup: function (v) { S.pgroups = S.pgroups || {}; S.pgroups[v] = !groupOn(v); render(); },
  pfilter: function (v) { A.pfilter = v; render(); },
  swapPhoto: function (v, i) { A.ptarget = people[i].id; $('filepick').click(); },
  resetPhoto: function (v, i) { people[i].own = false; people[i].img = ''; savePeople(function () { post({ t: 'data' }); loadPeople(render); }); },
  checkPhotos: checkPhotos,
  mYes: function () { closeModal(true); }, mNo: function () { closeModal(false); }
};
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  var f = ACT[b.dataset.act]; if (f) f(b.dataset.v, +b.dataset.i);
});
document.addEventListener('input', function (e) {
  var t = e.target, i = +t.dataset.i;
  if (t.dataset.in === 'team') { S.teams[i].name = t.value; sync(); }
  else if (t.dataset.in === 'song') { var f = t.dataset.f; songs[i][f] = f === 'intro' || f === 'hl' ? sec(t.value) : t.value; saveSongs(); }
  else if (t.dataset.in === 'pvSeek') { try { yt.player.seekTo(+t.value, true); } catch (er) {} $('pvTime').textContent = mmss(t.value); }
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
  if (k === ' ') { if (G.id === 'melon') ACT.play('intro'); else ACT.clearer(); }
  else if (k === 'Enter') reveal();
  else if (k === 'ArrowRight' || k === 'n' || k === 'N' || k === 'ㅜ') nextQ(1);
  else if (k === 'z' || k === 'Z' || k === 'ㅋ') undo();
  else if (k === 'h' || k === 'H' || k === 'ㅗ') { if (G.id === 'melon') ACT.play('hl'); else ACT.hint(); }
  else if (/^[0-9]$/.test(k)) addScore(k === '0' ? 9 : +k - 1);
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
  paintTop(); paintPv();
}, 250);

function listTop() { var l = document.querySelector('.list'); if (l) l.scrollTop = 0; }
fit();
S.playing = false; S.hot = null; S.snip = null;
try { if (!localStorage.getItem(SONG_KEY) && localStorage.getItem(OLD_SONG_KEY)) saveSongs(); } catch (e) {}   // 예전 형식으로 저장된 목록을 새 형식으로 옮겨 둔다
openDb(function () {
  if (S.phase === 'game' && !S.game) S.phase = 'select';
  render();
  if (S.phase === 'game' && S.game.id === 'melon' && !MELON_BOARD) loadYT(gameYT);
});
