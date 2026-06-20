function _deleteTrigger(funcName) {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === funcName) ScriptApp.deleteTrigger(t);
  });
}

/**
 * 트리거에서 호출되는 진입점 — 수집 후 대시보드 갱신까지 자동 수행.
 */
function dailyCollect() {
  try {
    // ① 직원 명단 먼저 대시보드에 반영
    refreshDashboard();
    refreshMonthlyDashboard();

    // ② Slack 수집 및 파싱
    var messages = fetchSlackMessages();
    if (messages.length === 0) {
      Logger.log('신규 메시지 없음');
      return;
    }
    Logger.log('수집된 메시지: ' + messages.length + '건');
    processMessages(messages);

    // ③ 연차 데이터 반영
    refreshDashboard();
    refreshMonthlyDashboard();
  } catch(e) {
    _logError('시스템오류', e.message, e.stack ? e.stack.substring(0, 300) : 'dailyCollect');
    throw e;
  }
}

/**
 * 트리거 설정 UI를 띄운다.
 */
function showTriggerSetup() {
  var html = HtmlService.createHtmlOutputFromFile('TriggerSetup')
    .setWidth(400)
    .setHeight(320)
    .setTitle('슬랙 정보 수집 예약 설정');
  SpreadsheetApp.getUi().showModalDialog(html, '슬랙 정보 수집 예약 설정');
}

/**
 * TriggerSetup.html에서 호출 — 설정값으로 트리거를 등록한다.
 * @param {Object} config { unit: 'daily'|'weekly'|'monthly', weekDay: 1-7, monthDay: 1-28, hour: 0-23, minute: 0|15|30|45 }
 */
function saveTriggerConfig(config) {
  _deleteTrigger('dailyCollect');

  var builder = ScriptApp.newTrigger('dailyCollect')
    .timeBased()
    .inTimezone('Asia/Seoul')
    .atHour(config.hour)
    .nearMinute(config.minute);

  if (config.unit === 'daily') {
    builder.everyDays(1);
  } else if (config.unit === 'weekly') {
    var days = [
      ScriptApp.WeekDay.SUNDAY,
      ScriptApp.WeekDay.MONDAY,
      ScriptApp.WeekDay.TUESDAY,
      ScriptApp.WeekDay.WEDNESDAY,
      ScriptApp.WeekDay.THURSDAY,
      ScriptApp.WeekDay.FRIDAY,
      ScriptApp.WeekDay.SATURDAY,
    ];
    builder.everyWeeks(1).onWeekDay(days[config.weekDay % 7]);
  } else if (config.unit === 'monthly') {
    builder.onMonthDay(config.monthDay);
  }

  builder.create();

  var label = config.unit === 'daily'   ? '매일'
            : config.unit === 'weekly'  ? '매주'
            : '매월 ' + config.monthDay + '일';
  Logger.log('트리거 등록: ' + label + ' ' + config.hour + '시 ' + config.minute + '분');
  return '등록 완료: ' + label + ' ' + config.hour + '시 ' + config.minute + '분';
}

/**
 * DB(휴가사용DB)와 대시보드의 사용일수가 일치하는지 검증한다.
 * 불일치 항목을 UI 알림으로 표시한다.
 */
function validateData() {
  var ss      = SpreadsheetApp.getActiveSpreadsheet();
  var dash    = ss.getSheetByName(SHEET.DASHBOARD);
  var dashMon = ss.getSheetByName(SHEET.DASHBOARD_MONTHLY);
  var ui      = SpreadsheetApp.getUi();

  if (!dash || !dashMon) {
    ui.alert('대시보드 시트가 없습니다. 먼저 초기화를 실행하세요.');
    return;
  }

  // 대시보드(월별): 사번(A=0) → 연간합계(P=15)
  var monData  = dashMon.getDataRange().getValues().slice(2); // 3행부터
  var monIndex = {};
  monData.forEach(function(row) {
    var empId = String(row[0]).trim();
    if (empId) monIndex[empId] = parseFloat(row[15]) || 0;
  });

  // 대시보드(직원별): 사번(A=0), 사용일수(E=4)
  var empData = dash.getDataRange().getValues().slice(2); // 3행부터
  var errors  = [];

  empData.forEach(function(row) {
    var empId    = String(row[0]).trim();
    if (!empId) return;
    var empUsed  = parseFloat(row[4]) || 0;  // E열 사용일수
    var monUsed  = monIndex[empId] !== undefined ? monIndex[empId] : null;

    if (monUsed === null) {
      errors.push('사번 ' + empId + ': 월별 대시보드에 없음');
    } else if (Math.abs(empUsed - monUsed) > 0.001) {
      errors.push('사번 ' + empId + ': 직원별=' + empUsed + '일, 월별=' + monUsed + '일');
    }
  });

  if (errors.length === 0) {
    ui.alert('✅ 검증 완료', '직원별·월별 대시보드가 모두 일치합니다.', ui.ButtonSet.OK);
  } else {
    ui.alert('⚠️ 불일치 항목 발견', errors.join('\n'), ui.ButtonSet.OK);
  }
}

function onOpen() {
  createCustomMenu();
}

function createCustomMenu() {
  SpreadsheetApp.getUi()
    .createMenu('휴가관리')
    .addItem('직원 명단 · 휴가 정보 가져오기', 'dailyCollect')
    .addItem('DB · 대시보드 정합성 검증', 'validateData')
    .addItem('슬랙 정보 수집 예약 설정', 'showTriggerSetup')
    .addToUi();
}
