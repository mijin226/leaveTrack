function debugSlack() {
  var props   = getProps();
  var token   = props.getProperty(PROP.SLACK_TOKEN);
  var channel = props.getProperty(PROP.SLACK_CHANNEL);

  Logger.log('TOKEN 앞 10자: ' + (token ? token.substring(0, 10) : '없음'));
  Logger.log('CHANNEL: ' + channel);

  var url = 'https://slack.com/api/conversations.history'
    + '?channel=' + encodeURIComponent(channel)
    + '&limit=1';

  var response = UrlFetchApp.fetch(url, {
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true,
  });

  Logger.log('HTTP 상태코드: ' + response.getResponseCode());
  Logger.log('응답 내용: ' + response.getContentText());
}
