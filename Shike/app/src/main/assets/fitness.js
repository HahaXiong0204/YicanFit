'use strict';
const purposeCopy = {
  loss: '减轻体重，调整日常分量',
  gain: '增加肌肉，逐步提升训练负荷',
  shape: '改善体态，兼顾力量与围度',
  fitness: '提升体能，建立运动习惯',
  steady: '保持体重，规律饮食与活动',
};
function needsPurpose() {
  return !state.guide && !state.useGoal;
}
function firstPurpose() {
  return (
    '<div class="brand"><span class="brandmark">' +
    ic('restaurant') +
    '</span>一餐日记</div>' +
    flowProgress(1) +
    '<div class="plan-prompt"><div><h1>从哪个目标开始？</h1><p>选一个你现在最想做到的目标。</p></div>' +
    companion +
    '</div>' +
    planGoalChoices('beginPurpose')
  );
}
function bmiFloor(age) {
  return age >= 80 ? 22 : age >= 65 ? 20 : 18.5;
}
function bmiAssessment(age, height, weight, goal) {
  if (
    !(
      Number.isInteger(age) &&
      age >= 19 &&
      age <= 120 &&
      height >= 100 &&
      height <= 260 &&
      weight >= 30 &&
      weight <= 350
    )
  )
    return null;
  const bmi = weight / (height / 100) ** 2,
    elder = age >= 65,
    lo = bmiFloor(age),
    hi = elder ? 27 : 24;
  const category = elder
    ? bmi < lo
      ? '低于同龄适宜范围'
      : bmi < hi
        ? '处于同龄适宜范围'
        : '高于同龄适宜范围'
    : bmi < 18.5
      ? '体重偏低'
      : bmi < 24
        ? '正常范围'
        : bmi < 28
          ? '超重范围'
          : '肥胖范围';
  const low = round(lo * (height / 100) ** 2, 1),
    high = round(hi * (height / 100) ** 2, 1);
  let proposal = '',
    target = null;
  if (goal === 'loss' && !elder && bmi >= 24 && bmi < 32.5) {
    target = round(weight * 0.95, 1);
    proposal = '第一阶段可先看体重下降约 5%，阶段参考 ' + target + ' kg，约六个月后结合实际情况复盘。';
  } else if (bmi < lo || elder) {
    proposal = '建议先以规律吃饭、保持力量为目标，体重变化目标可与医护人员商定。';
  } else if (goal === 'gain') {
    proposal = '先完成每周至少两次力量训练，连续四周记录动作次数或重量，再看力量变化。';
  } else if (goal === 'shape' || goal === 'loss') {
    proposal = '先以维持体重、每周两次力量和每周一次腰围记录为阶段目标。';
  } else proposal = '先持续四周记录活动，逐步建立固定的训练日，再回顾体能和体重趋势。';
  return { bmi, category, proposal, target, low, high, elder };
}
function fitnessWorkout(profile, date, planned) {
  const index = ((daysBetween(profile.start, date) % 7) + 7) % 7,
    regular = profile.experience === 'regular',
    gym = profile.gym === 'gym';
  const duration = planned?.minutes ?? (Number(profile.duration) || 25);
  const emphasis = profile.goal === 'gain' || profile.goal === 'shape';
  const strength = emphasis ? (regular ? [0, 2, 4] : [0, 3]) : [1, 4];
  const days = daysBetween(profile.start, date);
  const progression =
    days >= 7
      ? '上周能稳定完成时，先增加一两次重复；动作仍轻松后再小幅加阻力。'
      : '先熟悉动作和器械。每组结束时留有余力，组间按需要休息。';
  if (planned ? ['strength-a', 'strength-b'].includes(planned.workout) : strength.includes(index)) {
    const alt = planned?.workout === 'strength-b';
    const movements = gym
      ? alt
        ? ['坐姿腿弯举', '坐姿划船', '器械推胸']
        : ['坐姿腿举', '坐姿划船', '器械推胸']
      : alt
        ? ['扶椅提踵', '墙面俯卧撑', '稳定椅子坐站']
        : ['稳定椅子坐站', '墙面或高台俯卧撑', '仰卧臀桥'];
    return {
      focus: 'strength',
      type: '力量训练',
      minutes: duration,
      title: (gym ? '健身房' : '居家') + (alt ? '基础力量组合' : '全身力量'),
      steps: [
        '轻松热身 3–5 分钟。' +
          (gym ? '首次使用器械时请工作人员协助调节座椅。' : '准备稳固座椅和一块防滑空地。'),
        movements.join('、') +
          '，每个动作 ' +
          (regular && duration >= 25 ? '2–3 组，每组 8–12 次。' : '先从 1 组、每组 5–8 次开始。'),
        progression,
        '按实际可用时间结束；出现不适及时停止。',
      ],
    };
  }
  const recovery =
    index === 6 ||
    (profile.starterSchedule
      ? index === (emphasis ? (regular ? 3 : 2) : 2)
      : profile.goal === 'gain' && index === 5);
  if (planned ? planned.workout === 'rest' : recovery)
    return {
      focus: 'rest',
      type: '休息',
      minutes: 0,
      title: '恢复日',
      steps: ['给身体留出恢复时间。想动一动时，可以轻松散步或舒展几分钟。'],
    };
  const mode = planned?.workout || profile.mode || 'walk',
    outdoors = mode !== 'inside',
    weather = weatherFor(date);
  const indoors = !outdoors || !weather || weather.indoor;
  const reason = !outdoors
    ? '已选择室内有氧。'
    : weather
      ? weather.indoor
        ? weather.reason + '，今天安排室内替代。'
        : weather.summary + '，按出门时的实际情况调整。'
      : '尚无有效的本地预报，先安排室内备选。';
  let title, type, action;
  if (indoors) {
    if (gym) {
      title = mode === 'bike' ? '健身房单车' : '跑步机步行';
      type = mode === 'bike' ? '骑行' : '散步';
      action = '低阻力开始，逐渐调整至还能交谈的强度。';
    } else {
      title = '室内低冲击有氧';
      type = '其他';
      action = '原地踏步与侧向迈步交替，利用家中空地完成，每几分钟按体感调整节奏。';
    }
  } else if (mode === 'bike') {
    title = '户外骑行';
    type = '骑行';
    action = '选择熟悉的平坦路线，戴好头盔，轻阻力热身后再逐步提速。';
  } else if (mode === 'run') {
    title = regular ? '轻松慢跑' : '跑走交替';
    type = '跑步';
    action = regular
      ? '以能说短句的轻松配速慢跑。'
      : '先快走热身，再慢跑 1 分钟、步行 2 分钟交替，按体感减少轮数。';
  } else {
    title = '户外快走';
    type = '散步';
    action = '先慢走，再加快到还能交谈的速度，结束前放慢。';
  }
  return {
    focus: 'cardio',
    title,
    type,
    minutes: duration,
    steps: [reason, action, '总时长约 ' + duration + ' 分钟，包含热身和放松；按实际完成时间记录。'],
  };
}
