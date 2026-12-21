'use strict';

// A meal can show a dismissible reminder. Only the workout header can request screen pinning.
function focusSummary() {
  const d = today(),
    goal = Number(goalFuel()),
    age = Number(state.guide?.age);
  if (!Number.isFinite(goal) || goal <= 0 || recordingOnly(state.guide) || (age > 0 && age < 19)) return null;
  const total = energy(d);
  return { day: d, goal, total, over: total > goal };
}
function focusVisible(d = today()) {
  return (
    state.focusReminder === true &&
    d === today() &&
    state.focusQuietDay !== d &&
    focusSummary()?.over === true
  );
}
function focusNotice(d) {
  if (!focusVisible(d)) return '';
  return `<div class="motion-nudge">${button(markIcon('directions_walk') + brief('今天的记录高于参考值', '核对份量，或选择轻松活动') + ic('chevron_right'), 'focusChoices()', 'sf-row')}${glyph('close', 'quietFocus()', '今天不再提醒')}</div>`;
}
function quietFocus() {
  state.focusQuietDay = today();
  if (!save()) return;
  shut();
  render();
  toast('今天不再提醒');
}
function flipFocus() {
  state.focusReminder = state.focusReminder !== true;
  if (!save()) return;
  render();
  focusChoices(true);
}
function focusChoices(settingsPage = false) {
  const stats = focusSummary();
  const number = stats
    ? `<div class="motion-count"><small>今日已记录</small><div><b>${round(stats.total)}</b> <span>/ ${round(stats.goal)} 千卡</span></div>${linebar(percent(stats.total, stats.goal))}<p>${stats.over ? '今天的记录高于参考值。可以先核对份量，下一餐照常安排。' : '按自己的节奏活动，也可以休息。'}</p></div>`
    : '';
  const choice = currentLive()
    ? sfRow('回到本次运动', '继续查看进度', 'resumeLive()', markIcon('play_arrow'))
    : sfRow(
        '工位坐姿舒展',
        '5 分钟 · 准备一把稳固的椅子',
        `showClass('sitfive',5)`,
        markIcon('self_improvement')
      ) +
      sfRow('出门走一走', '5 分钟 · 可调整时长', `trackSetup('walk',5)`, markIcon('directions_walk', 'blue'));
  const summary = !stats
    ? '请先在日记偏好设置热量参考'
    : state.focusQuietDay === today()
      ? '今天已静音，明天恢复'
      : '只看今天实际记下的饮食';
  const control =
    settingsPage && !recordingOnly(state.guide) && !(state.guide?.age > 0 && state.guide.age < 19)
      ? panel(
          switchRow(
            '超过热量参考时提醒',
            summary,
            'flipFocus()',
            markIcon('notifications_none', 'amber'),
            state.focusReminder
          ) + (!stats ? sfRow('日记偏好', '设置每日参考', 'journalPreferences()', markIcon('tune')) : '')
        )
      : '';
  const help = `<div class="motion-help">${ic('info_outline')}<p>在运动页点「专注」，确认后可固定屏幕 5 分钟。随时点「退出专注」或暂停运动。${bridge ? '' : '网页仅预览倒计时。'}</p></div>`;
  const back = settingsPage ? 'settings()' : 'shut()';
  sfShow(
    '运动专注',
    control +
      number +
      (stats?.over
        ? panel(
            sfRow(
              '核对今日饮食',
              '查看或修改记录',
              `fuelScreen='log';openDietAt(today())`,
              markIcon('restaurant')
            )
          )
        : '') +
      sfTitle(currentLive() ? '正在进行' : '轻松活动') +
      panel(choice) +
      help,
    'sf-motion-focus',
    back,
    focusVisible(today()) ? softTo('今天休息，不再提醒', 'quietFocus()') : '',
    settingsPage ? '' : glyph('settings', 'focusChoices(true)', '运动专注设置')
  );
}

let pinRequested = false,
  pinPreview = 0;
function workoutTools(key, extra = '') {
  if (!['sf-running', 'sf-player', 'sf-timer', 'sf-gym'].includes(key)) return extra;
  const workout = key === 'sf-running' ? activeTrack : indoorLive;
  const active =
    workout &&
    !workout.paused &&
    !workout.finished &&
    !workout.ended &&
    !workout.interrupted &&
    !(key === 'sf-player' && lockedPlayer) &&
    !(key === 'sf-gym' && !currentLift());
  if (!active) {
    releaseWorkoutFocus();
    return extra;
  }
  return `<span class="motion-tools"><button type="button" class="motion-pin" aria-label="固定运动页面 5 分钟" onclick="askWorkoutFocus()">专注</button>${extra}</span>`;
}
function askWorkoutFocus() {
  if (!$('sheet').querySelector('.motion-pin')) return;
  const isTrack = drawer === 'sf-running';
  const item = isTrack ? nativeRun() : indoorLive;
  if (!item || item.paused || item.ended || item.interrupted || item.finished) return;
  if (bridge?.requestWorkoutFocus) {
    pinRequested = true;
    bridge.requestWorkoutFocus();
    return;
  }
  if (pinPreview) return;
  const end = Date.now() + 300000;
  const bar = document.createElement('div');
  bar.className = 'motion-preview';
  bar.id = 'motion-preview';
  bar.innerHTML = '<span>专注预览　<b>05:00</b></span>' + button('退出专注', 'releaseWorkoutFocus()', 'link');
  $('sheet').prepend(bar);
  pinPreview = setInterval(() => {
    const remaining = Math.ceil((end - Date.now()) / 1000);
    if (remaining <= 0 || !bar.isConnected) {
      releaseWorkoutFocus();
      return;
    }
    bar.querySelector('b').textContent = digits(Math.floor(remaining / 60)) + ':' + digits(remaining % 60);
  }, 500);
}
function releaseWorkoutFocus() {
  if (pinRequested) bridge?.endWorkoutFocus?.();
  pinRequested = false;
  if (pinPreview) clearInterval(pinPreview);
  pinPreview = 0;
  $('motion-preview')?.remove();
}
