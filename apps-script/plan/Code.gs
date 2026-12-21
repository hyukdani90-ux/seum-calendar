/**
 * 청장년부 연간 계획 - 저장소 백엔드 (Google Apps Script 웹앱)
 *
 * 신앙점검표(apps-script/Code.gs)와는 별도의 스프레드시트·스크립트로 운영한다.
 * 이 파일은 '청장년부 연간계획' 스프레드시트 → 확장 프로그램 → Apps Script에 붙여넣는다.
 *
 * 시트 구성 (처음 실행 때 자동으로 만들어짐)
 *   연간계획 : 월 | 교회 주제 | 교회 주요 일정 | 청장년부 계획 | 담당   (1~12월, 한 칸에 여러 줄)
 *   설정     : 연도 / 제목 / 부제 / 수정시각
 *   시트에서 직접 고쳐도 조회 화면에 바로 반영된다.
 *
 * 칸 안의 입력 형식 (관리자 화면과 같음)
 *   교회 주요 일정 : 한 줄에 하나, "1/3 신년감사주일"
 *   청장년부 계획  : 한 줄에 하나, "★동계수련회 (12, 13)"  ★ = 강조, 괄호 = 날짜
 *                   바로 아래 "- 태안 소재 교회 섬김" 처럼 -로 시작하면 위 행사의 설명
 *
 * GET   {URL}                                  -> 연간 계획 전체
 * POST  { admin: 'login', key }                -> 비밀번호 확인
 * POST  { admin: 'save',  key, data }          -> 저장 (data = GET과 같은 모양)
 * 비밀번호: Apps Script → 프로젝트 설정 → 스크립트 속성 ADMIN_KEY
 * 브라우저에서는 Content-Type: text/plain 으로 보낸다 (CORS 사전 요청 방지).
 */

var PLAN_SHEET = '연간계획';
var META_SHEET = '설정';
var HEADER = ['월', '교회 주제', '교회 주요 일정', '청장년부 계획', '담당'];
var META_KEYS = ['연도', '제목', '부제', '수정시각'];
var TZ = 'Asia/Seoul';

function doGet() {
  try {
    return json_(read_());
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    checkKey_(body.key);
    if (body.admin === 'login') return json_({ ok: true });
    if (body.admin === 'save') return json_(save_(body.data));
    throw new Error('알 수 없는 요청입니다.');
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function read_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(PLAN_SHEET);
  if (!sh || sh.getLastRow() < 2) return { ok: true, empty: true };
  var rows = sh.getRange(2, 1, 12, HEADER.length).getDisplayValues();
  var meta = readMeta_(ss);
  return {
    ok: true,
    year: parseInt(meta['연도'], 10) || null,
    title: meta['제목'] || '',
    sub: meta['부제'] || '',
    updatedAt: meta['수정시각'] || '',
    months: rows.map(function (r) {
      return { theme: r[1], church: r[2], youth: r[3], owner: r[4] };
    })
  };
}

function save_(d) {
  if (!d || !Array.isArray(d.months) || d.months.length !== 12) throw new Error('12개월 내용이 모두 있어야 저장할 수 있습니다.');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ensurePlanSheet_(ss);
    var values = d.months.map(function (m, i) {
      return [(i + 1) + '월', str_(m.theme), str_(m.church), str_(m.youth), str_(m.owner)];
    });
    sh.getRange(2, 1, 12, HEADER.length).setValues(values);
    var stamp = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss");
    writeMeta_(ss, { '연도': String(parseInt(d.year, 10) || ''), '제목': str_(d.title), '부제': str_(d.sub), '수정시각': stamp });
    return { ok: true, updatedAt: stamp };
  } finally {
    lock.releaseLock();
  }
}

function checkKey_(key) {
  var real = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!real) throw new Error('관리자 비밀번호가 아직 설정되지 않았습니다. Apps Script → 프로젝트 설정 → 스크립트 속성에 ADMIN_KEY를 추가해 주세요.');
  if (String(key || '') !== real) {
    Utilities.sleep(800);
    throw new Error('비밀번호가 맞지 않습니다.');
  }
}

function ensurePlanSheet_(ss) {
  var sh = ss.getSheetByName(PLAN_SHEET);
  if (!sh) {
    sh = ss.getSheets().length === 1 && ss.getSheets()[0].getLastRow() === 0 ? ss.getSheets()[0].setName(PLAN_SHEET) : ss.insertSheet(PLAN_SHEET);
  }
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, HEADER.length).setValues([HEADER]).setFontWeight('bold').setBackground('#ff5a36').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.setColumnWidth(1, 60); sh.setColumnWidth(2, 220); sh.setColumnWidth(3, 260); sh.setColumnWidth(4, 300); sh.setColumnWidth(5, 140);
  }
  // 칸 내용이 =, + 로 시작해도 수식이 되지 않도록 텍스트로 고정
  sh.getRange(2, 1, 12, HEADER.length).setNumberFormat('@').setWrap(true).setVerticalAlignment('top');
  return sh;
}

function readMeta_(ss) {
  var sh = ss.getSheetByName(META_SHEET);
  var out = {};
  if (!sh || sh.getLastRow() === 0) return out;
  sh.getRange(1, 1, sh.getLastRow(), 2).getDisplayValues().forEach(function (r) { out[r[0]] = r[1]; });
  return out;
}

function writeMeta_(ss, obj) {
  var sh = ss.getSheetByName(META_SHEET) || ss.insertSheet(META_SHEET);
  sh.getRange(1, 1, META_KEYS.length, 2).setNumberFormat('@').setValues(META_KEYS.map(function (k) { return [k, obj[k] || '']; }));
  sh.getRange(1, 1, META_KEYS.length, 1).setFontWeight('bold');
}

function str_(v) { return String(v == null ? '' : v).slice(0, 2000); }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * 처음 한 번만: 편집기 위쪽에서 이 함수를 골라 ▶ 실행.
 * 시트가 비어 있을 때 2027년 계획을 채운다. 이미 내용이 있으면 아무것도 하지 않는다.
 */
function seedInitial() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(PLAN_SHEET);
  if (sh && sh.getLastRow() >= 2) { Logger.log('이미 내용이 있어 건너뜁니다.'); return; }
  var months = [
    ['새 힘을 얻어 날아오르라', '1/3 신년감사주일\n1/17 제자훈련 개강', '청장년부 모임\n★헌신예배 (31)'],
    ['말씀에 뿌리를 내리라', '2/6~9 설 연휴', '청장년부 모임\n★동계수련회 (12, 13)\n- 태안 소재 교회 섬김'],
    ['십자가의 은혜로 날개를 펴라', '3/22~27 고난주간 특새\n3/28 부활주일', '청장년부 모임\n★부활주일 특송'],
    ['부활 생명, 더 풍성하게', '4/25 6월 전도주일 예고', '청장년부 모임\n★금요찬양집회 (23)\n★전도 버스킹 (24)'],
    ['은혜로 세워지는 가정', '5/2 어린이주일\n5/9 어버이주일\n5/4~6/12 작정기도', '청장년부 모임\n★전도 버스킹 (15)'],
    ['성령의 능력으로 증인이 되라', '6/13 새생명 초청전도주일', '청장년부 모임\n★전도프로그램 (12)\n- ‘이음 그리고 세움’'],
    ['넘치는 은혜, 넘치는 감사', '7/4 맥추감사\n7/11 제자훈련 수료\n7/25~ 훈련 방학', '청장년부 모임\n★선교 (마지막 주)'],
    ['주 안에서 쉼과 회복', '8/29 전교인 야유회', '청장년부 모임\n★하계수련회 (14~16)\n- 신앙성장 (하나님 나라 확장)\n특송 (22)'],
    ['말씀의 빛을 따라 더 높이', '9/5 성경관통 개강\n9/14~16 추석', '청장년부 모임\n★전도 버스킹 (25)'],
    ['함께 믿음의 경주를 하라', '10/16(토) 이웃과 함께 하는 소운동회', '청장년부 모임\n★금요찬양집회 (1)\n★전도 버스킹 (23)\n소운동회 참여'],
    ['너와 네 집이 구원을 받으리라', '11/21 추수감사·한가족전도주일', '청장년부 모임\n추수감사절 특송\n★전도프로그램 (20)\n- ‘이음 그리고 세움’ 2'],
    ['지극히 높은 곳에 영광을', '12/25 성탄절\n12/31 송구영신', '청장년부 모임']
  ];
  save_({
    year: 2027,
    title: '2027 청장년부 연간 계획',
    sub: '교회 주제와 함께 보는 우리의 한 해',
    months: months.map(function (m) { return { theme: m[0], church: m[1], youth: m[2], owner: '' }; })
  });
  Logger.log('2027년 계획을 채웠습니다.');
}
