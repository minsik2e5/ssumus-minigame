'use strict';
/* 썸어스 미니게임 — 관리자 화면과 빔 화면이 함께 쓰는 부분 */

var COLORS = [
  { name: '빨강', c: '#FF6B6B' }, { name: '파랑', c: '#5B9BFF' }, { name: '초록', c: '#2FD08C' },
  { name: '노랑', c: '#FFC53D' }, { name: '보라', c: '#B18CFF' }, { name: '주황', c: '#FF9A4D' },
  { name: '분홍', c: '#FF7EB6' }, { name: '하늘', c: '#38C6F4' }, { name: '갈색', c: '#C4946A' }, { name: '회색', c: '#A7B0BE' }
];
var MAX_TEAMS = 10;
/* 노래퀴즈는 유튜브를 선생님이 직접 틀고, 사이트는 점수판만 보여 준다. false로 바꾸면 사이트에서 노래를 트는 예전 방식으로 돌아간다. */
var MELON_BOARD = true;
function zeros() { var a = []; for (var i = 0; i < MAX_TEAMS; i++) a.push(0); return a; }
var GAMES = [
  { id: 'melon', name: '멜론퀴즈', desc: '노래를 잠깐 듣고 제목을 먼저 맞히면 1점', target: 5, ready: true },
  { id: 'person', name: '인물퀴즈', desc: '가려진 사진을 보고 누구인지 먼저 맞히면 1점', target: 3, ready: true },
  { id: 'chain', name: '영어 끝말잇기', desc: '마지막 글자로 영어 단어 잇기', target: 3, ready: false },
  { id: 'trivia', name: '상식퀴즈', desc: '분야별 문제를 먼저 맞히기', target: 5, ready: false },
  { id: 'remember', name: '리멤버', desc: '앞 단어를 다 말하고 하나 더하기', target: 3, ready: false }
];
var KEY = 'ssumus-mg-v2', SONG_KEY = 'ssumus-mg-songs-v2', OLD_SONG_KEY = 'ssumus-mg-songs-v1';
var BLUR = [48, 30, 18, 9, 3, 0], ZOOM = [8, 5, 3.2, 2.1, 1.4, 1];
var PARTS = { intro: '도입부', hl: '하이라이트' }, LEN_MIN = 1, LEN_MAX = 30;

var $ = function (id) { return document.getElementById(id); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function uid() { return Math.random().toString(36).slice(2, 10); }
function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function gameDef(id) { return GAMES.filter(function (g) { return g.id === id; })[0]; }
function parseVid(u) {
  u = String(u || '').trim();
  var m = u.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/) || u.match(/^([\w-]{11})$/);
  return m ? m[1] : '';
}
function sec(v) { v = parseInt(v, 10); return v > 0 ? v : 0; }
function mmss(t) { t = Math.max(0, Math.floor(+t || 0)); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); }
var reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

/* ---------- 상태 ---------- */
function freshState() {
  return {
    phase: 'setup', light: false, sfx: true, teamCount: 3, minutes: 30, pickMode: 'random',
    teams: COLORS.map(function (c) { return { name: c.name + '팀', color: COLORS.indexOf(c) }; }),
    wins: zeros(), rounds: [], endAt: 0, left: 0, paused: false, overtime: false,
    game: null, used: { melon: [], person: [] }, targets: {}, hot: null, banner: null, playing: false, snip: null, len: { intro: 10, hl: 10 }
  };
}
var S = freshState(), songs = [], people = [];
function loadState() {
  try { var raw = localStorage.getItem(KEY); if (raw) S = Object.assign(freshState(), JSON.parse(raw)); } catch (e) {}
  if (!S.len || !(S.len.intro >= LEN_MIN) || !(S.len.hl >= LEN_MIN)) S.len = { intro: 10, hl: 10 };
  var f = freshState();   // 예전(4팀까지) 상태를 10팀까지로 넓힌다
  if (!Array.isArray(S.teams)) S.teams = f.teams;
  while (S.teams.length < MAX_TEAMS) S.teams.push(f.teams[S.teams.length]);
  if (!Array.isArray(S.wins)) S.wins = zeros();
  while (S.wins.length < MAX_TEAMS) S.wins.push(0);
  if (S.game && Array.isArray(S.game.scores)) while (S.game.scores.length < MAX_TEAMS) S.game.scores.push(0);
  S.teamCount = Math.max(1, Math.min(MAX_TEAMS, +S.teamCount || 3));
}

/* ---------- 노래 ----------
   기본 목록은 songs.js(사이트에 딸린 파일)에 있고, 이 브라우저에는
   ① 직접 추가한 곡(mine) ② 기본 곡을 고친 내용(edits)만 저장한다. */
var SONG_FIELDS = ['vid', 'intro', 'hl', 'title', 'artist', 'off'];
function baseSongs() { return typeof BASE_SONGS === 'undefined' ? [] : BASE_SONGS; }
function normSong(s) {
  var old = s.intro == null && s.hl == null && s.start != null;   // 예전 형식: 시작 지점이 start 하나
  return { id: String(s.id || uid()), vid: String(s.vid || ''), intro: old ? 0 : sec(s.intro), hl: old ? sec(s.start) : sec(s.hl),
    title: String(s.title || ''), artist: String(s.artist || ''), off: !!s.off };
}
function readSongStore() {
  var st = { mine: [], edits: {} };
  try {
    var raw = localStorage.getItem(SONG_KEY);
    if (raw) { var o = JSON.parse(raw); if (o && Array.isArray(o.mine)) st.mine = o.mine; if (o && o.edits && typeof o.edits === 'object') st.edits = o.edits; return st; }
    var old = JSON.parse(localStorage.getItem(OLD_SONG_KEY) || 'null');   // 예전에 저장한 목록 — 예시 4곡은 빼고 가져온다
    if (Array.isArray(old)) st.mine = old.filter(function (s) { return s && !/^s[1-4]$/.test(s.id); });
  } catch (e) {}
  return st;
}
function loadSongs() {
  var st = readSongStore(), seen = {};
  songs = baseSongs().map(function (b) {
    var s = normSong(b), e = st.edits[s.id];
    if (e && typeof e === 'object') SONG_FIELDS.forEach(function (f) { if (e[f] != null) s[f] = e[f]; });
    s = normSong(s); s.base = true; seen[s.id] = 1; return s;
  });
  st.mine.forEach(function (m) { if (m && typeof m === 'object') { var s = normSong(m); if (!seen[s.id]) { seen[s.id] = 1; songs.push(s); } } });
}
function songOk(s) { return !!(s && !s.off && parseVid(s.vid)); }
function playable() { return songs.filter(songOk); }
loadState(); loadSongs();

/* ---------- 인물 ----------
   기본 목록은 people.js(사이트에 딸린 파일)에 있고, 이 브라우저(IndexedDB)에는
   ① 직접 추가한 인물(mine) ② 기본 인물을 고친 내용(edits: 끔·이름·힌트·직접 올린 사진)만 저장한다. */
var GROUPS = [['hot', '올해의 인물'], ['history', '역사 인물'], ['anime', '애니메이션'], ['mine', '직접 추가']];
function groupName(g) { var x = GROUPS.filter(function (v) { return v[0] === g; })[0]; return x ? x[1] : ''; }
function basePeople() { return typeof BASE_PEOPLE === 'undefined' ? [] : BASE_PEOPLE; }
var db = null, pstore = { mine: [], edits: {} };
function openDb(cb) {
  try {
    var rq = indexedDB.open('ssumus-mg', 1);
    rq.onupgradeneeded = function () { rq.result.createObjectStore('kv'); };
    rq.onsuccess = function () { db = rq.result; loadPeople(cb); };
    rq.onerror = function () { mergePeople(); cb(); };
  } catch (e) { mergePeople(); cb(); }
}
function mergePeople() {
  var seen = {};
  people = basePeople().map(function (b) {
    var e = pstore.edits[b.id] || {};
    seen[b.id] = 1;
    return { id: b.id, base: true, group: b.group, name: e.name != null ? e.name : b.name, hint: e.hint != null ? e.hint : (b.hint || ''),
      img: e.img || b.img || '', own: !!e.img, off: !!e.off, lic: e.img ? '' : (b.lic || ''), credit: e.img ? '' : (b.credit || ''), src: e.img ? '' : (b.src || '') };
  });
  pstore.mine.forEach(function (m) {
    if (!m || seen[m.id]) return; seen[m.id] = 1;
    people.push({ id: String(m.id || uid()), base: false, group: 'mine', name: m.name || '', hint: m.hint || '', img: m.img || '', own: true, off: !!m.off, lic: '', credit: '', src: '' });
  });
}
function loadPeople(cb) {
  function done(v) {
    if (Array.isArray(v)) pstore = { mine: v, edits: {} };              // 예전 형식: 직접 올린 사진 배열
    else if (v && typeof v === 'object') pstore = { mine: Array.isArray(v.mine) ? v.mine : [], edits: v.edits || {} };
    else pstore = { mine: [], edits: {} };
    mergePeople(); cb();
  }
  if (!db) return done(null);
  try {
    var g = db.transaction('kv').objectStore('kv').get('people');
    g.onsuccess = function () { done(g.result); };
    g.onerror = function () { done(null); };
  } catch (e) { done(null); }
}
function savePeople(cb) {
  var base = {}; basePeople().forEach(function (b) { base[b.id] = b; });
  pstore = { mine: [], edits: {} };
  people.forEach(function (p) {
    if (!p.base) return pstore.mine.push({ id: p.id, name: p.name, hint: p.hint, img: p.img, off: p.off });
    var b = base[p.id] || {}, e = {};
    if (p.off) e.off = true;
    if (p.name !== b.name) e.name = p.name;
    if (p.hint !== (b.hint || '')) e.hint = p.hint;
    if (p.own && p.img) e.img = p.img;
    if (Object.keys(e).length) pstore.edits[p.id] = e;
  });
  try {
    var tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(pstore, 'people');
    tx.oncomplete = function () { if (cb) cb(); };
  } catch (e) { if (cb) cb(); }
}
function groupOn(g) { return !S.pgroups || S.pgroups[g] !== false; }
function personOk(p) { return !!(p && !p.off && p.img && p.name && groupOn(p.group)); }
function playablePeople() { return people.filter(personOk); }

var chan = null;
try { chan = new BroadcastChannel('ssumus-mg'); } catch (e) {}
function post(m) { try { if (chan) chan.postMessage(m); } catch (e) {} }

function teams() { return S.teams.slice(0, S.teamCount); }
function tcolor(i) { return COLORS[S.teams[i].color].c; }
function timeLeft() { return S.paused || !S.endAt ? S.left : Math.max(0, S.endAt - Date.now()); }
function fmt(ms) { var s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
function songById(id) { return songs.filter(function (s) { return s.id === id; })[0]; }
function personById(id) { return people.filter(function (p) { return p.id === id; })[0]; }
function gameList() { var G = S.game; if (!G) return []; return G.order.map(G.id === 'melon' ? songById : personById).filter(Boolean); }
function curItem() { var l = gameList(); return l.length ? l[S.game.idx % l.length] : null; }
function standings() {
  var order = teams().map(function (t, i) { return i; }).sort(function (a, b) { return S.wins[b] - S.wins[a]; });
  var top = S.wins[order[0]], champs = order.filter(function (i) { return S.wins[i] === top; });
  return { order: order, top: top, champs: champs, tie: champs.length > 1 };
}

var ICON = {
  melon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>',
  person: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path></svg>',
  chain: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>',
  trivia: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
  remember: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>',
  trophy: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8"></path><path d="M12 17v4"></path><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"></path><path d="M17 5h3v2a3 3 0 0 1-3 3"></path><path d="M7 5H4v2a3 3 0 0 0 3 3"></path></svg>'
};

var scale = 1;
function fit() {
  scale = Math.min(innerWidth / 1280, innerHeight / 720);
  var st = $('stage');
  st.style.transform = 'scale(' + scale + ')';
  st.style.left = (innerWidth - 1280 * scale) / 2 + 'px';
  st.style.top = (innerHeight - 720 * scale) / 2 + 'px';
}
function toggleFull() { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) {} }
