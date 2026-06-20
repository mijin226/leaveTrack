// Sheet names
var SHEET = {
  EMPLOYEE:          '직원DB',
  LEAVE_LOG:         '휴가사용DB',
  DASHBOARD:         '대시보드(직원별)',
  DASHBOARD_MONTHLY: '대시보드(월별)',
  ERROR_LOG:         '오류로그',
};

// Column indices (0-based) for 오류로그
var ERR_COL = {
  ERR_TYPE:  0, // 오류유형 (매칭실패/파싱실패)
  SLACK_ID:  1, // 슬랙ID
  EMP_ID:    2, // 사번
  RAW_MSG:   3, // 원문메시지
  TS:        4, // 메시지타임스탬프
  SITUATION: 5, // 상황메모 (사용자 직접 기재)
  COLLECTED: 6, // 수집일시
  STATUS:    7, // 처리상태 (미처리/완료)
  MEMO:      8, // 처리메모
};

// Column indices (0-based) for 직원DB
var EMP_COL = {
  EMP_ID:     0, // 사번
  NAME:       1, // 직원명
  JOIN_DATE:  2, // 입사일
  DEPT:       3, // 부서
  STATUS:     4, // 재직상태
  SLACK_ID:   5, // 슬랙ID
};

// Column indices (0-based) for 휴가사용DB
var LOG_COL = {
  EMP_ID:     0, // 사번
  LEAVE_TYPE: 1, // 휴가종류
  USE_DATE:   2, // 사용일자
  TIME_SLOT:  3, // 시간대
  DEDUCT:     4, // 차감일수
  RAW_MSG:    5, // 원문메시지
  TS:         6, // 메시지타임스탬프
  PARSE_METHOD: 7, // 파싱방식
};

// PropertiesService keys
var PROP = {
  SLACK_TOKEN:    'SLACK_BOT_TOKEN',
  SLACK_CHANNEL:  'SLACK_CHANNEL_ID',
  GEMINI_KEY:     'GEMINI_API_KEY',
  LAST_TS:        'SLACK_LAST_TS',
};

function getProps() {
  return PropertiesService.getScriptProperties();
}

function _logError(errType, message, situation) {
  try {
    var ss    = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET.ERROR_LOG);
    if (!sheet) return;
    sheet.appendRow([
      errType,
      '', '', // 슬랙ID, 사번
      message,
      '', // 메시지타임스탬프
      situation || '',
      new Date(),
      '미처리',
      '',
    ]);
  } catch(e) {
    Logger.log('오류로그 기록 실패: ' + e.message);
  }
}
