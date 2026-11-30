/**
 * 하루 서버 (2026-11-30 새로 만듦)
 * 이 스크립트가 붙은 스프레드시트를 일정표로 쓴다.
 *  - 「일정」 탭: 일정·할 일 한 줄에 하나
 *  - 「프로젝트」 탭: 프로젝트 / 세부 일 / 상태 / 지금 하는 일 / 다음 할 일 / 날짜 (앱은 읽기만)
 *  - 「연결」 탭: 새 기기 연결 링크 (남에게 보여 주지 말 것)
 * 연결 키는 코드에 적지 않는다. 처음 실행할 때 스크립트 속성에 만들어 둔다.
 */

var APP_URL = 'https://tyyeeon.github.io/haru/';
// 스프레드시트에 붙은 스크립트면 비워 둔다. 따로 만든 스크립트면 일정표 ID를 넣는다.
var SHEET_ID = '';
// 웹 앱 주소(…/exec). 배포 관리에서 복사해 넣는다. 비면 getUrl()로 찾아본다.
var WEBAPP_URL = '';
function book_() { return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActive(); }
var EV = '일정', PJ = '프로젝트', LINK = '연결';
var COLS = ['id', 'version', 'title', 'type', 'group', 'date', 'time', 'end', 'allDay', 'place', 'note', 'status', 'updated'];
var STATUSES = ['예정', '완료', '취소', '삭제'];

/** 처음 한 번: 탭과 연결 키를 만든다. 이미 있으면 그대로 둔다. */
function setup() {
  var ss = book_();
  var ev = ss.getSheetByName(EV) || ss.insertSheet(EV);
  if (ev.getLastRow() === 0) ev.appendRow(COLS);
  ev.getRange(1, 1, ev.getMaxRows(), COLS.length).setNumberFormat('@');
  ev.setFrozenRows(1);
  var pj = ss.getSheetByName(PJ) || ss.insertSheet(PJ);
  if (pj.getLastRow() === 0) {
    pj.appendRow(['프로젝트', '세부 일', '상태', '지금 하는 일', '다음 할 일', '날짜']);
    pj.setFrozenRows(1);
  }
  var first = ss.getSheets()[0];
  if (first.getName() !== EV && first.getName() !== PJ && first.getLastRow() === 0 && ss.getSheets().length > 2) ss.deleteSheet(first);
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('API_KEY')) props.setProperty('API_KEY', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''));
  return '준비 끝';
}

/** 웹 앱으로 배포한 뒤 한 번: 「연결」 탭에 새 기기 링크를 적는다. */
function makeLink() {
  setup();
  var api = WEBAPP_URL || ScriptApp.getService().getUrl();
  if (!api || !/\/exec$/.test(api)) throw new Error('먼저 웹 앱으로 배포해 주세요. (배포 → 새 배포 → 웹 앱)');
  var k = PropertiesService.getScriptProperties().getProperty('API_KEY');
  var link = APP_URL + '#api=' + encodeURIComponent(api) + '&k=' + encodeURIComponent(k);
  var ss = book_();
  var sh = ss.getSheetByName(LINK) || ss.insertSheet(LINK);
  sh.clear();
  sh.getRange('A1').setValue('하루 새 기기 링크 — 하루 앱의 「일정표에 연결하기」에 붙여 넣기. 남에게 보내지 말 것.');
  sh.getRange('A2').setValue(link);
  sh.getRange('A4').setValue('따로 넣을 때 ① 웹 앱 주소 (「일정표에 연결하기」 첫 칸에 이것만 붙여 넣기)');
  sh.getRange('A5').setValue(api);
  sh.getRange('A7').setValue('따로 넣을 때 ② 연결 키 (두 번째 칸에 붙여 넣기)');
  sh.getRange('A8').setNumberFormat('@').setValue(k);
  sh.setColumnWidth(1, 900);
  return '연결 탭에 링크를 적었어요.';
}

/* ---------- 웹 앱 ---------- */
function doGet() {
  return ContentService.createTextOutput('하루 서버가 켜져 있어요.');
}

function doPost(e) {
  var out;
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var key = PropertiesService.getScriptProperties().getProperty('API_KEY');
    if (!key || body.k !== key) throw new Error('연결 키가 맞지 않아요.');
    var fns = { getHaruState: getHaruState, saveHaruEvent: saveHaruEvent, setHaruStatus: setHaruStatus };
    if (!fns[body.fn]) throw new Error('모르는 요청이에요.');
    out = { ok: true, result: fns[body.fn](body.payload) };
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- 데이터 ---------- */
function sheet_() {
  var sh = book_().getSheetByName(EV);
  if (!sh) { setup(); sh = book_().getSheetByName(EV); }
  return sh;
}

function rows_() {
  var sh = sheet_();
  var n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, COLS.length).getDisplayValues();
}

function toItem_(r) {
  var o = {};
  COLS.forEach(function (c, i) { o[c] = r[i]; });
  o.allDay = o.allDay === 'true' || o.allDay === 'TRUE';
  o.type = o.type === 'task' ? 'task' : 'event';
  o.status = o.status || '예정';
  o.done = o.status === '완료';
  o.deleted = o.status === '삭제';
  return o;
}

function getHaruState() {
  var items = rows_().filter(function (r) { return r[0]; }).map(toItem_);
  var pj = book_().getSheetByName(PJ);
  var projects = pj && pj.getLastRow() > 0 ? pj.getRange(1, 1, pj.getLastRow(), Math.max(1, pj.getLastColumn())).getDisplayValues() : [];
  return { items: items, projects: projects, syncedAt: new Date().toISOString() };
}

function clean_(s, max) { return String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').slice(0, max || 500); }

function saveHaruEvent(p) {
  p = p || {};
  if (!p.id || !/^[\w-]{4,60}$/.test(p.id)) throw new Error('일정 번호가 이상해요.');
  if (!clean_(p.title).trim()) throw new Error('제목을 적어 주세요.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) throw new Error('날짜를 골라 주세요.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = sheet_(), data = rows_(), at = -1;
    for (var i = 0; i < data.length; i++) if (data[i][0] === p.id) { at = i; break; }
    var old = at >= 0 ? toItem_(data[at]) : null;
    if (old && p.version && old.version && p.version !== old.version) throw new Error('다른 곳에서 먼저 고쳤어요. 새로 불러온 뒤 다시 해 주세요.');
    var now = new Date().toISOString();
    var row = [p.id, now, clean_(p.title, 300).trim(), p.type === 'task' ? 'task' : 'event', clean_(p.group, 20) || '규연',
      p.date, clean_(p.time, 5), clean_(p.end, 5), p.allDay ? 'true' : 'false', clean_(p.place, 200), clean_(p.note, 2000),
      old ? old.status : '예정', now];
    if (at >= 0) sh.getRange(at + 2, 1, 1, COLS.length).setValues([row]);
    else sh.getRange(sh.getLastRow() + 1, 1, 1, COLS.length).setNumberFormat('@').setValues([row]);
  } finally { lock.releaseLock(); }
  return getHaruState();
}

function setHaruStatus(p) {
  p = p || {};
  if (STATUSES.indexOf(p.status) < 0) throw new Error('상태 값이 이상해요.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = sheet_(), data = rows_();
    for (var i = 0; i < data.length; i++) {
      if (data[i][0] !== p.id) continue;
      var now = new Date().toISOString();
      sh.getRange(i + 2, 2).setValue(now);
      sh.getRange(i + 2, 12, 1, 2).setValues([[p.status, now]]);
      return getHaruState();
    }
  } finally { lock.releaseLock(); }
  throw new Error('그 일정을 찾지 못했어요. 새로 불러와 주세요.');
}
