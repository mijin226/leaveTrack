/**
 * Slack conversations.history를 호출해 신규 메시지를 반환한다.
 * 마지막 수집 ts를 PropertiesService에 저장해 중복을 방지한다.
 */
function fetchSlackMessages() {
  var props   = getProps();
  var token   = props.getProperty(PROP.SLACK_TOKEN);
  var channel = props.getProperty(PROP.SLACK_CHANNEL);
  if (!token || !channel) {
    _logError('설정오류', 'SLACK_BOT_TOKEN 또는 SLACK_CHANNEL_ID 미설정', 'fetchSlackMessages');
    return [];
  }

  var lastTs = props.getProperty(PROP.LAST_TS) || '0';
  var url = 'https://slack.com/api/conversations.history'
    + '?channel=' + encodeURIComponent(channel)
    + '&oldest=' + lastTs
    + '&limit=200'
    + '&inclusive=false';

  var response = UrlFetchApp.fetch(url, {
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true,
  });

  var data;
  try {
    data = JSON.parse(response.getContentText());
  } catch(e) {
    _logError('API오류', 'Slack 응답 파싱 실패: ' + e.message, response.getContentText().substring(0, 200));
    return [];
  }
  if (!data.ok) {
    _logError('API오류', 'Slack API 오류: ' + data.error, 'channel=' + channel);
    return [];
  }

  var messages = (data.messages || []).filter(function(m) {
    return m.type === 'message'
      && m.text
      && m.user
      && !m.bot_id
      && !m.subtype; // subtype 있으면 채널참여·이름변경 등 시스템 메시지
  });

  // 가장 최근 ts 저장 (다음 호출에서 oldest 기준)
  if (messages.length > 0) {
    var maxTs = messages.reduce(function(acc, m) {
      return parseFloat(m.ts) > parseFloat(acc) ? m.ts : acc;
    }, '0');
    props.setProperty(PROP.LAST_TS, maxTs);
  }

  // 오래된 것부터 처리하기 위해 역순 정렬
  messages.reverse();
  return messages;
}
