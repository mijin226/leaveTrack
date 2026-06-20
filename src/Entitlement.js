/**
 * 입사일 기준 오늘까지 발생한 연차 일수를 반환한다.
 *
 * 1년 미만: 매월 만근 시 1일 (월차) — 경과 만 월 수, 최대 11일
 * 1년 이상: 기본 15일 + 매 2년마다 +1일 (3년차부터), 최대 25일
 *   - 근속 연수 n (n >= 1): 15 + floor((n - 1) / 2)
 *
 * @param {Date|string} joinDate  입사일 (YYYY-MM-DD 또는 Date)
 * @param {Date}        [asOf]    기준일 (기본: 오늘)
 * @returns {number}
 */
function calcEntitlement(joinDate, asOf) {
  if (!joinDate) return 0;
  var join = joinDate instanceof Date ? joinDate : new Date(joinDate);
  var today = asOf || new Date();

  if (isNaN(join.getTime())) return 0;

  var years  = _diffYears(join, today);
  var months = _diffMonths(join, today);

  if (years < 1) {
    // 만 1년 미만: 경과 완전 월 수 (최대 11)
    return Math.min(months, 11);
  }

  // 만 1년 이상
  var base  = 15;
  var bonus = Math.floor((years - 1) / 2); // 3년차(years=2)부터 1씩
  return Math.min(base + bonus, 25);
}

function _diffYears(from, to) {
  var years = to.getFullYear() - from.getFullYear();
  var monthDiff = to.getMonth() - from.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && to.getDate() < from.getDate())) years--;
  return Math.max(years, 0);
}

function _diffMonths(from, to) {
  var months = (to.getFullYear() - from.getFullYear()) * 12
             + (to.getMonth() - from.getMonth());
  if (to.getDate() < from.getDate()) months--;
  return Math.max(months, 0);
}
