/**
 * Slack 메시지 텍스트에서 휴가 정보를 파싱한다.
 * 반환: { 휴가종류, 사용일자, 시간대, 파싱방식 } 또는 null
 *
 * 휴가종류: '연차' | '반차' | '반반차'
 * 사용일자: 'YYYY-MM-DD'
 * 시간대:   'HH:MM~HH:MM' | '오전 HH:MM~HH:MM' | '오전' | '오후' | '' (연차는 항상 빈 문자열)
 * 파싱방식: '정규식' | 'Gemini보정'
 */
function parseLeaveMessage(text) {
  var result = _parseByRegex(text);
  if (result) return result;
  return _parseByGemini(text);
}

// ---- 날짜 추출 ----

function _extractDate(text) {
  var m, now;

  // 1. 연도 포함 (2026.6.22, 2026/6/22, 26-06-22)
  m = text.match(/(\d{2,4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})/);
  if (m) {
    var year  = m[1].length === 2 ? '20' + m[1] : m[1];
    var month = ('0' + m[2]).slice(-2);
    var day   = ('0' + m[3]).slice(-2);
    return year + '-' + month + '-' + day;
  }

  // 2. 한국어 월일 (6월 22일, 6월22일)
  m = text.match(/(\d{1,2})월\s*(\d{1,2})일/);
  if (m) {
    now = new Date();
    return now.getFullYear() + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  }

  // 3. 월/일 형식 (6/22, 6.22) — 앞에 공백·대괄호·시작, 뒤에 비숫자
  m = text.match(/(?:^|[\s\[\(])(\d{1,2})[\/\.](\d{1,2})(?!\d)/);
  if (m) {
    now = new Date();
    return now.getFullYear() + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  }

  return null;
}

// ---- 시간대 추출 ----

function _extractTimeSlot(text, leaveType) {
  if (leaveType === '연차') return '';

  var ampm = '';
  if (text.indexOf('오전') !== -1) ampm = '오전';
  else if (text.indexOf('오후') !== -1) ampm = '오후';

  // HH:MM~HH:MM 형식
  var colonRange = text.match(/(\d{1,2}:\d{2})\s*~\s*(\d{1,2}:\d{2})/);
  if (colonRange) {
    return (ampm ? ampm + ' ' : '') + colonRange[1] + '~' + colonRange[2];
  }

  // N시~N시 형식
  var siRange = text.match(/(\d{1,2})시\s*~\s*(\d{1,2})시/);
  if (siRange) {
    var s = ('0' + siRange[1]).slice(-2) + ':00';
    var e = ('0' + siRange[2]).slice(-2) + ':00';
    return (ampm ? ampm + ' ' : '') + s + '~' + e;
  }

  return ampm; // '오전' | '오후' | ''
}

// ---- 정규식 파싱 ----

var _LEAVE_TYPE_MAP = { '연차': '연차', '반차': '반차', '반반차': '반반차' };

function _parseByRegex(text) {
  var typeMatch = text.match(/\[?(연차|반반차|반차)\]?/);
  if (!typeMatch) return null;
  var leaveType = _LEAVE_TYPE_MAP[typeMatch[1]];

  var useDate = _extractDate(text);
  if (!useDate) return null;

  return {
    휴가종류: leaveType,
    사용일자: useDate,
    시간대:   _extractTimeSlot(text, leaveType),
    파싱방식: '정규식',
  };
}

// ---- Gemini 보정 파싱 ----

function _parseByGemini(text) {
  var props  = getProps();
  var apiKey = props.getProperty(PROP.GEMINI_KEY);
  if (!apiKey) {
    Logger.log('GEMINI_API_KEY가 설정되지 않았습니다.');
    return null;
  }

  var prompt =
    '아래 Slack 메시지에서 휴가 정보를 추출하여 JSON으로만 응답하세요.\n' +
    '스키마: {"휴가종류":"연차|반차|반반차","사용일자":"YYYY-MM-DD","시간대":"시간 범위가 메시지에 있으면 오전/오후 레이블과 함께 HH:MM~HH:MM 형식(예: 오전 09:00~13:00). 오전/오후만 있으면 그것만. 연차이거나 시간 정보 없으면 빈 문자열"}\n' +
    '메시지: ' + text;

  var payload = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json' },
  };

  var url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=' + apiKey;

  try {
    var response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    var data = JSON.parse(response.getContentText());
    if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) return null;
    var rawJson = data.candidates[0].content.parts[0].text;
    rawJson = rawJson.replace(/```json?\s*/gi, '').replace(/```/g, '').trim();
    var parsed = JSON.parse(rawJson);

    if (!parsed.휴가종류 || !parsed.사용일자) return null;
    parsed.파싱방식 = 'Gemini보정';
    if (parsed.휴가종류 === '연차') parsed.시간대 = '';
    else if (!parsed.시간대) parsed.시간대 = '';
    return parsed;
  } catch (e) {
    _logError('Gemini오류', 'Gemini 파싱 실패: ' + e.message, text.substring(0, 200));
    return null;
  }
}
