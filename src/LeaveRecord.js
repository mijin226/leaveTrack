var DEDUCT_MAP = { '연차': 1, '반차': 0.5, '반반차': 0.25 };

/**
 * 수집된 Slack 메시지를 파싱하여 휴가사용DB에 적재한다.
 * 매칭/파싱 실패는 별도 시트에 로그.
 */
function processMessages(messages) {
  var ss        = SpreadsheetApp.getActiveSpreadsheet();
  var empSheet  = ss.getSheetByName(SHEET.EMPLOYEE);
  var logSheet  = ss.getSheetByName(SHEET.LEAVE_LOG);
  var errSheet  = ss.getSheetByName(SHEET.ERROR_LOG);

  // 직원DB 인덱스: slackId → empId
  var empIndex = _buildEmpIndex(empSheet);

  // 이미 적재된 ts 집합 (중복 방지)
  var existingTs = _buildTsSet(logSheet);

  messages.forEach(function(msg) {
    var slackId = msg.user;
    var ts      = msg.ts;
    var text    = msg.text || '';
    var now     = new Date();

    // 중복 체크
    if (existingTs[ts]) return;

    // 직원 매칭
    var empId = empIndex[slackId];
    if (!empId) {
      errSheet.appendRow(['매칭실패', slackId, '', text, ts, '', now, '미처리', '']);
      Logger.log('매칭실패: slackId=' + slackId + ' ts=' + ts);
      return;
    }

    // 파싱
    var parsed = parseLeaveMessage(text);
    if (!parsed) {
      errSheet.appendRow(['파싱실패', slackId, empId, text, ts, '', now, '미처리', '']);
      Logger.log('파싱실패: empId=' + empId + ' ts=' + ts);
      return;
    }

    var deduct   = DEDUCT_MAP[parsed.휴가종류] || 1;
    var parts    = parsed.사용일자.split('-');
    var useDate  = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    logSheet.appendRow([
      String(empId),
      parsed.휴가종류,
      useDate,
      parsed.시간대,
      deduct,
      text,
      ts,
      parsed.파싱방식,
    ]);
    existingTs[ts] = true;
  });

  SpreadsheetApp.flush();
}

function _buildEmpIndex(sheet) {
  var index = {};
  var data  = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    var slackId = String(data[i][EMP_COL.SLACK_ID]).trim();
    var empId   = data[i][EMP_COL.EMP_ID];
    if (slackId) index[slackId] = empId;
  }
  return index;
}

function _buildTsSet(sheet) {
  var set  = {};
  var last = sheet.getLastRow();
  if (last < 2) return set;
  var tsCol = sheet.getRange(2, LOG_COL.TS + 1, last - 1, 1).getValues();
  tsCol.forEach(function(row) {
    var ts = String(row[0]).trim();
    if (ts) set[ts] = true;
  });
  return set;
}
