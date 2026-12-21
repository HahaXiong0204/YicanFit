'use strict';

let guideSection = 'training';
function recordingOnly(p) {
  return Boolean(p?.care && p.care !== 'standard');
}
function recordingPlanCard() {
  return (
    '<div class="entry-panel"><b>记录模式</b><p class="note">体重、餐饮和活动可照常记录。你的计划以专业人员给的建议为准。</p>' +
    button('修改身体情况', 'guideSetup()', 'secondary') +
    '</div>'
  );
}
function openGuide(offset = 0, view = 'training') {
  calendarMonth = '';
  guideDayOffset = offset;
  guideSection = view;
  visit('plans');
}
function guideIntro() {
  return (
    '<div class="guide-intro"><img src="bento_box.png" alt=""><div><b>给我安排一周</b><p>按你的目标、训练条件和口味，安排每天的训练、菜品和分量。</p>' +
    button('制定我的计划 ' + ic('arrow_forward'), 'guideSetup()', 'primary') +
    '</div></div>'
  );
}
function guideDate() {
  return shift(lastToday, guideDayOffset);
}
function guidePick(offset) {
  guideDayOffset = offset;
  render();
}
function chooseGuideSection(view) {
  guideSection = view;
  render();
}
let openMealContext = null;
function openGuideMeal(slot, showMenu = false) {
  const d = guideDate(),
    p = state.guide;
  if (!canMenu(d) || !slots[slot]) return;
  const m = guideMeal(p, d, slot),
    future = d > today();
  const recorded = meals(d).filter((x) => x.slot === slot);
  openMealContext = { d, slot, items: m.items };
  if (m.flex && !showMenu) {
    fullSheet(
      '弹性餐',
      '<div class="entry-panel weight-reference"><small>' +
        shortDay(d) +
        ' · ' +
        p.times[slot] +
        ' ' +
        slots[slot] +
        '</small><h3>本餐参考约 ' +
        m.kcal +
        ' 千卡</h3><p>用喜欢的菜替换原餐，仍参考这顿的分量。</p></div>' +
        '<h3>怎么选</h3><ol class="guide-steps"><li>先搭配主食、蛋白质和蔬菜，再选最想吃的菜。聚餐时先取适量。</li>' +
        '<li>按实际吃下的分量记餐，调味、饮料也按实际记录。</li><li>下一餐照常吃；无需跳餐或加练补偿。</li></ol>' +
        '<p class="note">参考国家卫健委《成人肥胖食养指南》的均衡与总能量原则，以及 NHS《Eatwell Guide》的整体膳食平衡。每周最多安排一餐是日历选项。</p>' +
        button('看看原来的餐单', 'openGuideMeal(' + slot + ',true)', 'secondary wide') +
        button('改安排', 'editGuideFlex()', 'secondary wide'),
      'guideMeal',
      {
        footer: future
          ? ''
          : button(
              recorded.length ? '查看实际饮食' : '记录实际吃下的食物',
              recorded.length ? 'viewGuideLogged(' + slot + ')' : 'flexLog(' + slot + ')',
              'primary wide'
            ),
      }
    );
    return;
  }
  const already = recorded.length > 0;
  const items = m.items
    .map((x, i) => {
      const hint = portionHint(x);
      const amount =
        future || already
          ? '<b>' + x.g + ' g</b>'
          : '<span class="guide-grams"><input aria-label="' +
            esc(x.name) +
            '的克数" id="guideG' +
            i +
            '" type="number" min="0" max="10000" step="0.1" value="' +
            x.g +
            '" oninput="guideMealTotal(' +
            slot +
            ')"> g</span>';
      return (
        '<div class="listrow"><span><b>' +
        esc(x.name) +
        '</b>' +
        (hint ? '<small class="sub">参考 ' + x.g + ' g，' + hint + '</small>' : '') +
        '</span>' +
        amount +
        '</div>'
      );
    })
    .join('');
  mealDetails(p, d, slot, m, items, already, future);
}
function flexLog(s) {
  day = openMealContext.d;
  newBasket(s);
}
function viewGuideLogged(s) {
  mealLogAt(openMealContext.d, s);
}
function guideEditedItems(s) {
  const context = openMealContext;
  if (!context || s !== context.slot) return [];
  return context.items.map((x, i) => {
    const grams = $('guideG' + i)?.valueAsNumber;
    return estimate(x.idx, grams);
  });
}
function guideMealTotal(s) {
  const items = guideEditedItems(s);
  if (items.some((x) => !Number.isFinite(x.g) || x.g < 0 || x.g > 10000)) {
    $('guideEnergy').textContent = '请核对克数';
    $('guideProtein').textContent = '未吃的食材可填 0';
    return;
  }
  $('guideEnergy').textContent = '约 ' + round(sum(items, 'k')) + ' 千卡';
  $('guideProtein').textContent = '蛋白质约 ' + round(sum(items, 'p')) + ' g';
}
function recordGuideMeal(s) {
  if (drawer !== 'guideMeal' || openMealContext?.slot !== s) return;
  const { d } = openMealContext;
  if (d !== today() || d !== guideDate()) {
    shut();
    openDietAt(d);
    toast('日期变了，请在原日期补记实际饮食');
    return;
  }
  if (meals(d).some((m) => m.slot === s)) {
    viewGuideLogged(s);
    return;
  }
  const items = guideEditedItems(s);
  if (items.some((x) => !Number.isFinite(x.g) || x.g < 0 || x.g > 10000) || !items.some((x) => x.g > 0)) {
    toast('请核对克数，没吃的填 0，至少保留一种食材。');
    return;
  }
  day = d;
  const group = uid();
  for (const item of items.filter((x) => x.g > 0))
    state.meals.push({ ...newMeal(item, s), fromGuide: true, mealGroup: group });
  if (!save()) return;
  shut();
  render();
  offerMealUndo(group, '已记入' + slots[s] + ' · ' + round(sum(items, 'k')) + ' 千卡');
}
function editGuideFlex() {
  const p = state.guide;
  if (!p || recordingOnly(p)) return;
  fullSheet(
    '安排弹性餐',
    '<div class="flow-intro"><h3>为聚餐留出一顿</h3><p>沿用原餐份量参考。没有聚餐时可以照常用原餐单。</p></div>' +
      choices(
        'flexWeekday',
        '每周哪天？',
        [[-1, '暂不安排'], ...[1, 2, 3, 4, 5, 6, 0].map((i) => [i, weekdayNames[i]])],
        p.flexDay,
        'profile-choices'
      ) +
      choices(
        'flexMeal',
        '哪一餐？',
        [
          [0, '早餐'],
          [1, '午餐'],
          [2, '晚餐'],
        ],
        p.flexSlot,
        'trigger-choices'
      ),
    'flexSetup',
    { footer: button('保存安排', 'saveGuideFlex()', 'primary wide') }
  );
}
function saveGuideFlex() {
  state.guide.flexDay = Number(chosen('flexWeekday'));
  state.guide.flexSlot = Number(chosen('flexMeal'));
  if (!save()) return;
  shut();
  render();
}
let shownWorkout = null;
function openGuideWorkout() {
  const d = guideDate(),
    w = guideWorkout(state.guide, d),
    done = state.exercise.some((x) => x.day === d && x.fromGuide);
  shownWorkout = { day: d, workout: w };
  const record = d === today() && w.minutes && !done;
  const form = record
    ? textLabel('我实际完成了多少分钟', 'guideMinutes', w.minutes, 'number', 'min="1" max="1440"')
    : '';
  fullSheet(
    w.title,
    '<div class="recommend-banner"><div><span>' +
      shortDay(d) +
      '</span><h3>' +
      (w.minutes ? w.minutes + ' 分钟' : '恢复日') +
      '</h3></div><span class="plan-icon">' +
      ic('fitness_center') +
      '</span></div>' +
      '<h3>怎么练</h3><ol class="guide-steps plan-steps">' +
      w.steps.map((x) => '<li>' + x + '</li>').join('') +
      '</ol>' +
      form +
      (done ? '<p class="note">这次活动已记入日记。</p>' : ''),
    'guideWorkout',
    {
      footer: record
        ? button('开始跟练', 'beginToday()', 'primary wide') +
          button('手动记录已完成时长', 'recordGuideWorkout()', 'link wide')
        : '',
    }
  );
}
function recordGuideWorkout() {
  if (!shownWorkout || drawer !== 'guideWorkout') return;
  const { day: d, workout: w } = shownWorkout,
    n = Number($('guideMinutes')?.value);
  if (d !== today() || !w.minutes || state.exercise.some((x) => x.day === d && x.fromGuide)) return;
  if (!Number.isFinite(n) || n <= 0 || n > 1440) {
    toast('请核对实际活动时间。');
    return;
  }
  state.exercise.push({
    id: uid(),
    day: d,
    time: clock(),
    name: w.type,
    title: w.title,
    minutes: n,
    fromGuide: true,
  });
  if (!save()) return;
  shut();
  render();
  toast('活动已记入日记');
}
function guideReview(p) {
  const earliest = [p.start, shift(today(), -6)].sort().pop();
  const recorded = state.meals.filter((x) => x.day >= earliest && x.day <= today());
  const exercise = state.exercise.filter((x) => x.day >= earliest && x.day <= today());
  const start = Number(p.startWeight || p.weight),
    latest = Number(latestPlanWeight(p)),
    target = Number(p.targetWeight);
  const assessment = bmiAssessment(p.age, p.height, latest, p.goal);
  const progress =
    p.goal === 'loss' && target > 0 && start > target && latest > 0
      ? Math.max(0, Math.min(100, Math.round(((start - latest) / (start - target)) * 100)))
      : null;
  const weights = [['起始', start], ['最近', latest], ...(target > 0 ? [['阶段目标', target]] : [])];
  const note = p.reviewedTarget
    ? '原阶段目标需重新设置。'
    : target > 0 && p.goal === 'loss' && latest > 0 && latest <= target
      ? '已达到本阶段目标'
      : !target
        ? p.milestone || assessment?.proposal || ''
        : '';
  const weightContext =
    latest !== Number(p.weight) && latest > 0 && Number(p.weight) > 0
      ? '配餐参考体重 ' + Number(p.weight) + ' kg'
      : '';
  return (
    '<div class="sec"><h2>我的进度</h2></div><section class="entry-panel plan-progress"><div class="split">' +
    '<b>体重与目标</b>' +
    button(ic('add') + ' 记体重', "day=today();logSheet('body')", 'secondary') +
    '</div>' +
    '<div class="weight-stats">' +
    weights
      .map(
        ([label, value]) =>
          '<div><span>' +
          label +
          '</span><b>' +
          (value > 0 ? round(value, 1) + ' <small>kg</small>' : '—') +
          '</b></div>'
      )
      .join('') +
    '</div>' +
    (progress == null
      ? ''
      : '<div class="goal-meter" role="progressbar" aria-label="阶段体重目标完成度" aria-valuenow="' +
        progress +
        '"><i style="--progress:' +
        progress +
        '%"></i></div>') +
    (assessment
      ? '<div class="progress-caption"><span>BMI ' +
        assessment.bmi.toFixed(1) +
        ' · ' +
        esc(assessment.category) +
        '</span>' +
        (progress == null ? '' : '<span>完成 ' + progress + '%</span>') +
        '</div>'
      : '') +
    (note || weightContext
      ? '<div class="progress-caption"><span>' +
        esc([note, weightContext].filter(Boolean).join(' · ')) +
        '</span></div>'
      : '') +
    '</section>' +
    '<section class="entry-panel weekly-summary"><b>最近 7 天</b><div class="progress-stats">' +
    '<div>' +
    ic('restaurant') +
    '<b>' +
    new Set(recorded.map((x) => x.day)).size +
    ' <small>天</small></b><span>已记餐</span></div>' +
    '<div>' +
    ic('directions_run') +
    '<b>' +
    round(sum(exercise, 'minutes'), 1) +
    ' <small>分钟</small></b><span>已活动</span></div></div></section>'
  );
}
