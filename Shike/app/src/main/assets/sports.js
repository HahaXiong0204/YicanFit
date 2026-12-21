'use strict';
const sportOptions = [
  {
    key: 'walk',
    title: '户外快走',
    icon: 'directions_walk',
    type: '散步',
    minutes: 20,
    kind: 'cardio',
    where: '户外',
    steps: ['从轻松步行开始热身。', '在能交谈的强度下快走。', '收尾时放慢速度。'],
  },
  {
    key: 'run',
    title: '跑走交替',
    icon: 'directions_run',
    type: '跑步',
    minutes: 20,
    kind: 'cardio',
    where: '户外',
    steps: ['先快走热身。', '慢跑与步行交替，按体感调整。', '结束前慢走放松。'],
  },
  {
    key: 'bike',
    title: '轻松骑行',
    icon: 'directions_bike',
    type: '骑行',
    minutes: 25,
    kind: 'cardio',
    where: '户外',
    steps: ['戴好头盔，选择熟悉路线。', '用轻阻力热身，再按体感调整速度。', '放慢并逐步结束。'],
  },
  {
    key: 'inside',
    title: '室内低冲击有氧',
    icon: 'home',
    type: '其他',
    minutes: 15,
    kind: 'cardio',
    where: '居家',
    steps: ['在平整防滑的地面热身。', '交替原地踏步与侧向迈步，重量自然转移。', '放慢步频，轻松恢复。'],
  },
  {
    key: 'strength',
    title: '全身基础力量',
    icon: 'fitness_center',
    type: '力量训练',
    minutes: 20,
    kind: 'strength',
    where: '居家',
    steps: [
      '轻松热身，准备稳固的座椅。',
      '依次做椅子坐站、墙面俯卧撑和臀桥，动作保持稳定。',
      '按体感休息，结束时做轻松活动。',
    ],
  },
  {
    key: 'stretch',
    title: '轻松舒展',
    icon: 'spa',
    type: '其他',
    minutes: 10,
    kind: 'recovery',
    where: '居家',
    steps: ['找一个舒适的位置，呼吸自然。', '依次舒展肩背、髋侧和小腿。', '保持轻松，动作幅度以舒适为准。'],
  },
];
let sportFilter = 'all',
  sportSession = null,
  sportTicker = null;
function filterSports(key) {
  sportFilter = key;
  render();
}
function viewSport(key) {
  const x = sportOptions.find((s) => s.key === key);
  if (!x || recordingOnly(state.guide)) return;
  const w = weatherFor(today());
  const alternate = x.where === '户外' && (!w || w.indoor);
  const already = sportSession && sportSession.key !== key;
  fullSheet(
    x.title,
    '<div class="sport-cover ' +
      x.kind +
      '"><span class="polish-icon">' +
      ic(x.icon) +
      '</span><div><b>' +
      x.minutes +
      ' 分钟</b><small>' +
      x.where +
      '</small></div></div>' +
      (alternate
        ? '<div class="entry-panel"><b>' +
          (w ? esc(w.reason) + '，有室内备选' : '暂无本地天气') +
          '</b><p>' +
          button('看室内有氧', "viewSport('inside')", 'secondary') +
          '</p></div>'
        : '') +
      '<h3>训练步骤</h3><ol class="guide-steps">' +
      x.steps.map((s) => '<li>' + s + '</li>').join('') +
      '</ol>' +
      (state.guide && Object.hasOwn(trainingModes, key)
        ? button('同类训练优先用这项', "preferSport('" + key + "')", 'secondary wide')
        : ''),
    'sportDetail',
    {
      footer: button(
        already ? '继续当前运动' : sportSession ? '继续计时' : '开始计时',
        already ? 'showSportSession()' : "beginSport('" + key + "')",
        'primary wide'
      ),
    }
  );
}
function preferSport(key) {
  if (!state.guide || recordingOnly(state.guide) || !Object.hasOwn(trainingModes, key)) return;
  const p = state.guide;
  p.mode = key;
  const plan = p.cycle || p.aiWeek;
  for (const [i, workout] of (plan?.days || []).entries()) {
    if (shift(plan.start, i) >= today() && Object.hasOwn(trainingModes, workout.workout)) {
      workout.workout = key;
      workout.course = '';
    }
  }
  if (!save()) return;
  render();
  toast('已更新计划中的有氧项目');
}
function cancelSportConfirm() {
  sheet(
    '取消这次计时？',
    button('取消计时', 'cancelSport()', 'danger wide') +
      button('返回计时', 'showSportSession()', 'secondary wide'),
    'sportCancel'
  );
}
