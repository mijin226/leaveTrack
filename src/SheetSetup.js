function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var oldDash = ss.getSheetByName('대시보드');
  if (oldDash) oldDash.setName(SHEET.DASHBOARD);

  _ensureSheet(ss, SHEET.EMPLOYEE, [
    '사번', '직원명', '입사일', '부서', '재직상태', '슬랙ID'
  ]);

  _ensureSheet(ss, SHEET.LEAVE_LOG, [
    '사번', '휴가종류', '사용일자', '시간대', '차감일수',
    '원문메시지', '메시지타임스탬프', '파싱방식'
  ]);

  _ensureDashboard(ss);
  _ensureMonthlyDashboard(ss);

  _ensureSheet(ss, SHEET.ERROR_LOG, [
    '오류유형', '슬랙ID', '사번', '원문메시지', '메시지타임스탬프', '상황메모', '수집일시', '처리상태', '처리메모'
  ]);

  SpreadsheetApp.flush();
  Logger.log('시트 스키마 생성 완료');
}

function _ensureSheet(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#4472C4')
      .setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function _ensureDashboard(ss) {
  var sheet = ss.getSheetByName(SHEET.DASHBOARD);
  if (!sheet) sheet = ss.insertSheet(SHEET.DASHBOARD);
  if (sheet.getLastRow() > 0) return;

  sheet.getRange('A1').setValue('직원별 휴가 사용 현황').setFontWeight('bold');
  sheet.getRange('A2:F2').setValues([[
    '사번', '직원명', '부서', '발생일수', '사용일수', '잔여일수'
  ]]).setFontWeight('bold').setBackground('#4472C4').setFontColor('#FFFFFF');

  sheet.getRange('H1').setValue('부서별 잔여 연차량 합산').setFontWeight('bold');
  sheet.getRange('H2:J2').setValues([['부서', '재직인원', '잔여일수']])
    .setFontWeight('bold').setBackground('#4472C4').setFontColor('#FFFFFF');

  _refreshFutureLeaves(sheet);

  sheet.setFrozenRows(2);
}

function _ensureMonthlyDashboard(ss) {
  var sheet = ss.getSheetByName(SHEET.DASHBOARD_MONTHLY);
  if (!sheet) sheet = ss.insertSheet(SHEET.DASHBOARD_MONTHLY);
  if (sheet.getLastRow() > 0) return;

  var headers = ['사번','직원명','부서','1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월','연간합계'];
  sheet.getRange(1, 1).setValue('월별 휴가 사용 현황').setFontWeight('bold');
  sheet.getRange(2, 1, 1, headers.length)
    .setValues([headers])
    .setFontWeight('bold')
    .setBackground('#4472C4')
    .setFontColor('#FFFFFF');
  sheet.setFrozenRows(2);
}

// ── 직원별 대시보드 갱신 ──────────────────────────────

function refreshDashboard() {
  var ss       = SpreadsheetApp.getActiveSpreadsheet();
  var empSheet = ss.getSheetByName(SHEET.EMPLOYEE);
  var dash     = ss.getSheetByName(SHEET.DASHBOARD);
  if (!empSheet || !dash) return;

  var dashIndex  = {};
  var lastEmpRow = 2;
  var dashLast   = dash.getLastRow();
  if (dashLast >= 3) {
    var dashIds = dash.getRange(3, 1, dashLast - 2, 1).getValues();
    dashIds.forEach(function(r, i) {
      var id = String(r[0]).trim();
      if (id) {
        dashIndex[id] = i + 3;
        lastEmpRow = i + 3;
      }
    });
  }

  var empData = empSheet.getDataRange().getValues().slice(1);

  empData.forEach(function(emp) {
    var empId    = String(emp[EMP_COL.EMP_ID]).trim();
    var name     = emp[EMP_COL.NAME];
    var dept     = emp[EMP_COL.DEPT];
    var entitled = calcEntitlement(emp[EMP_COL.JOIN_DATE]);
    if (!empId) return;

    var targetRow;
    if (dashIndex[empId] !== undefined) {
      targetRow = dashIndex[empId];
    } else {
      lastEmpRow += 1;
      targetRow = lastEmpRow;
      dashIndex[empId] = targetRow;
    }

    var usedFormula   = '=SUMIF(휴가사용DB!$A:$A,"' + empId + '",휴가사용DB!$E:$E)';
    var remainFormula = '=' + entitled + '-E' + targetRow;
    dash.getRange(targetRow, 1, 1, 6).setValues([[
      empId, name, dept, entitled, usedFormula, remainFormula
    ]]);

    var rule = SpreadsheetApp.newConditionalFormatRule()
      .whenNumberLessThan(0)
      .setBackground('#FF0000')
      .setFontColor('#FFFFFF')
      .setRanges([dash.getRange(targetRow, 6)])
      .build();
    var rules = dash.getConditionalFormatRules();
    rules.push(rule);
    dash.setConditionalFormatRules(rules);
  });

  _refreshDeptSummary(dash, empData);
  _refreshFutureLeaves(dash);
  SpreadsheetApp.flush();
}

function _refreshDeptSummary(dash, empData) {
  var depts = [];
  empData.forEach(function(emp) {
    var dept = emp[EMP_COL.DEPT];
    if (dept && depts.indexOf(dept) === -1) depts.push(dept);
  });

  // 부서 데이터 행만 클리어 (H12 이하 이번달 섹션 보호)
  var clearRows = Math.max(depts.length, 1);
  dash.getRange(3, 8, clearRows, 3).clearContent();

  depts.forEach(function(dept, i) {
    var row = i + 3;
    dash.getRange(row, 8, 1, 3).setValues([[
      dept,
      '=COUNTIF(직원DB!$D:$D,"' + dept + '")',
      '=SUMIF(\'대시보드(직원별)\'!$C$3:$C,$H' + row + ',\'대시보드(직원별)\'!$F$3:$F)',
    ]]);
  });
}

function _refreshFutureLeaves(dash) {
  dash.getRange('H12').setValue('향후 연차 사용 예정자').setFontWeight('bold');
  dash.getRange('H13:J13').setValues([['직원명', '사용일자', '비고']])
    .setFontWeight('bold').setBackground('#4472C4').setFontColor('#FFFFFF');

  // cond: 날짜가 실제 date 값이고 오늘 이후인 행
  var c = 'ISNUMBER(휴가사용DB!C2:C),휴가사용DB!C2:C>=TODAY()';
  // 비고 표시: 시간대가 있으면 그대로, 없고 연차면 "연차", 나머지는 공백
  var timeSlotCol =
    'IF(FILTER(휴가사용DB!D2:D,' + c + ')<>"",' +
      'FILTER(휴가사용DB!D2:D,' + c + '),' +
      'IF(FILTER(휴가사용DB!B2:B,' + c + ')="연차","연차",""))';

  dash.getRange('H14').setFormula(
    '=IFERROR(SORT({' +
      'IFERROR(VLOOKUP(FILTER(휴가사용DB!A2:A,' + c + '),직원DB!A:B,2,0),' +
        'FILTER(휴가사용DB!A2:A,' + c + ')),' +
      'FILTER(휴가사용DB!C2:C,' + c + '),' +
      timeSlotCol +
    '},2,TRUE),"")'
  );
}

// ── 월별 대시보드 갱신 ───────────────────────────────

function _buildMonthFormulas(empId, year, targetRow) {
  var formulas = [];
  for (var m = 1; m <= 12; m++) {
    formulas.push(
      '=IFERROR(SUMPRODUCT(' +
        '(TEXT(휴가사용DB!$A$2:$A$2000,"@")="' + empId + '")' +
        '*IFERROR((MONTH(휴가사용DB!$C$2:$C$2000)=' + m + '),0)' +
        '*IFERROR((YEAR(휴가사용DB!$C$2:$C$2000)=' + year + '),0)' +
        '*IFERROR(휴가사용DB!$E$2:$E$2000,0)),"")'
    );
  }
  formulas.push('=IFERROR(SUM(D' + targetRow + ':O' + targetRow + '),"")');
  return formulas;
}

function refreshMonthlyDashboard() {
  var ss       = SpreadsheetApp.getActiveSpreadsheet();
  var empSheet = ss.getSheetByName(SHEET.EMPLOYEE);
  var sheet    = ss.getSheetByName(SHEET.DASHBOARD_MONTHLY);
  if (!empSheet || !sheet) return;

  var year    = new Date().getFullYear();
  var headers = ['사번','직원명','부서','1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월','연간합계'];

  sheet.getRange(1, 1).setValue('월별 휴가 사용 현황 (' + year + '년)');

  // 기존 행 인덱스 수집
  var usageIndex   = {};
  var lastEmpRow   = 2;
  var sheetLastRow = sheet.getLastRow();
  if (sheetLastRow >= 3) {
    var existIds = sheet.getRange(3, 1, sheetLastRow - 2, 1).getValues();
    existIds.forEach(function(r, i) {
      var id = String(r[0]).trim();
      if (id) {
        usageIndex[id] = i + 3;
        lastEmpRow = i + 3;
      }
    });
  }

  var empData = empSheet.getDataRange().getValues().slice(1);
  if (empData.length === 0) return;

  var newRows    = [];
  var nextNewRow = lastEmpRow + 1;

  empData.forEach(function(emp) {
    var empId = String(emp[EMP_COL.EMP_ID]).trim();
    if (!empId) return;

    if (usageIndex[empId] !== undefined) {
      // 기존 행: 직원명·부서 갱신 + 수식 전체 재작성 (이전 버전 수식 교체)
      var existRow = usageIndex[empId];
      sheet.getRange(existRow, 2, 1, 2).setValues([[emp[EMP_COL.NAME], emp[EMP_COL.DEPT]]]);
      sheet.getRange(existRow, 4, 1, 13).setValues([_buildMonthFormulas(empId, year, existRow)]);
    } else {
      // 신규 행
      var targetRow = nextNewRow;
      nextNewRow++;
      var row = [empId, emp[EMP_COL.NAME], emp[EMP_COL.DEPT]].concat(_buildMonthFormulas(empId, year, targetRow));
      usageIndex[empId] = targetRow;
      newRows.push(row);
    }
  });

  if (newRows.length > 0) {
    sheet.getRange(lastEmpRow + 1, 1, newRows.length, headers.length).setValues(newRows);
    lastEmpRow += newRows.length;
  }

  if (lastEmpRow >= 3) {
    var usageRange = sheet.getRange(3, 4, lastEmpRow - 2, 12);
    sheet.setConditionalFormatRules([
      SpreadsheetApp.newConditionalFormatRule()
        .whenNumberGreaterThan(0)
        .setBackground('#D9D9D9')
        .setRanges([usageRange])
        .build()
    ]);
  }

  SpreadsheetApp.flush();
}

function _colLetter(colIndex) {
  var letter = '';
  while (colIndex > 0) {
    var rem  = (colIndex - 1) % 26;
    letter   = String.fromCharCode(65 + rem) + letter;
    colIndex = Math.floor((colIndex - 1) / 26);
  }
  return letter;
}
