function eerSheet() {
  sheet(
    '估算每日维持需要量',
    '<p class="note">适用于 19 岁及以上、非孕期和非哺乳期的成人。结果是维持当前体重的群体公式估算值，实际需要量因人而异。</p><div class="row">' +
      textLabel('年龄（岁）', 'age', '', 'number', 'min="19" max="120"') +
      '<label>公式分组<select id="sex"><option value="f">女性</option><option value="m">男性</option></select></label></div><div class="row">' +
      textLabel('身高（cm）', 'height', '', 'number', 'step="0.1"') +
      textLabel('体重（kg）', 'mass', report(30).last?.kg || '', 'number', 'step="0.1"') +
      '</div><label>平时的活动量<select id="act"><option>日常生活活动为主</option><option>轻度活跃</option><option>活跃</option><option>非常活跃</option></select></label>' +
      button('查看估算', 'calcEER()', 'primary wide') +
      '<div id="eerOut"></div><p class="tiny">公式来源：加拿大卫生部 Dietary Reference Intakes，成人能量需要估算表。</p>'
  );
}
function calcEER() {
  const a = Number($('age').value),
    h = Number($('height').value),
    w = Number($('mass').value),
    male = $('sex').value === 'm',
    level = $('act').selectedIndex;
  if (!(a >= 19 && a <= 120 && h >= 100 && h <= 260 && w >= 30 && w <= 350)) {
    toast('请核对年龄、身高和体重。');
    return;
  }
  const v = maintenanceEnergy(a, h, w, male, level);
  $('eerOut').innerHTML =
    '<div class="card"><b>估算维持需要量约 ' +
    v +
    ' 千卡 / 天</b>' +
    button('用作每日参考值', 'useEER(' + v + ')', 'secondary wide') +
    '</div>';
}
function maintenanceEnergy(a, h, w, male, level) {
  const params = male
    ? [
        [753.07, 6.5, 14.1],
        [581.47, 8.3, 14.94],
        [1004.82, 6.52, 15.91],
        [-517.88, 15.61, 19.11],
      ]
    : [
        [584.9, 5.72, 11.71],
        [575.77, 6.6, 12.14],
        [710.25, 6.54, 12.34],
        [511.83, 9.07, 12.56],
      ];
  const [k, b, c] = params[level];
  return Math.round((k - (male ? 10.83 : 7.01) * a + b * h + c * w) / 10) * 10;
}
function useEER(v) {
  state.goal = v;
  if (!save()) return;
  settings();
  render();
  toast('每日参考值已更新');
}
