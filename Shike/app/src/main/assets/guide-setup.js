'use strict';

let guideDraft;
let guideDayOffset = 0;
let guideWizard = false;
let instantGuide = false;
let weightUnit = 'kg';
let targetFromWeight = false;
let planRulerCleanup;
const weightScale = { min: 30, max: 350, pxPerKg: 60 };
const trainingModes = { walk: '快走', run: '跑走交替', bike: '骑车', inside: '室内有氧' };
const goalIcons = {
  loss: 'trending_down',
  gain: 'fitness_center',
  shape: 'accessibility_new',
  fitness: 'directions_run',
  steady: 'balance',
};
const companion = '<img class="plan-companion" src="plan-companion.webp" alt="">';
const careChoices = [
  ['standard', '普通成人'],
  ['pregnancy', '孕期'],
  ['recovery', '产后恢复'],
  ['nursing', '哺乳期'],
  ['clinical', '遵医嘱饮食或运动'],
];
const mealRoutines = [
  ['home', '家里做饭', 'home'],
  ['office', '上班带饭', 'work_outline'],
  ['takeout', '食堂或外卖', 'restaurant'],
  ['parent', '带娃快手餐', 'schedule'],
  ['shift', '倒班或夜班', 'nightlight_round'],
];
const routineHints = {
  home: '可以轮换主食、蛋白质和蔬菜，按单餐分量备菜。',
  office: '优先安排适合带饭的主食、蛋白质和蔬菜；按可用的冷藏和加热条件选。',
  takeout: '优先用食堂或外卖能单点的组合，按实际分量记录。',
  parent: '优先选少步骤、能分开准备的餐。带娃餐单用于成人。',
  shift: '按工作时段安排餐次。若示例时间不合适，在下方改成你的时间。',
};

function latestPlanWeight(p) {
  const recent = state.body
    .filter((x) => x.kg > 0 && x.day <= today() && (!p || x.day >= p.start))
    .sort((a, b) => b.day.localeCompare(a.day))[0];
  return recent?.kg || p?.weight || '';
}

function guideCalories(p) {
  const bmi = p.weight / (p.height / 100) ** 2;
  let change = 0;
  if (p.goal === 'loss' && p.age < 65 && bmi >= 24 && bmi < 32.5)
    change = -Math.min(250, p.maintenance * 0.1, Math.max(0, p.maintenance - 1500));
  if (p.goal === 'gain' && p.age < 65 && bmi >= 18.5 && bmi < 24) change = Math.min(250, p.maintenance * 0.1);
  return Math.round((p.maintenance + change) / 10) * 10;
}

function updateOlderGuide() {
  const p = state.guide;
  if (!p || p.age < 65 || p.rulesVersion === 2) return;
  const previous = p.kcal;
  p.kcal = guideCalories(p);
  if (state.goal === previous) state.goal = p.kcal;
  if (p.goal === 'loss' && p.targetWeight && p.targetWeight / (p.height / 100) ** 2 < bmiFloor(p.age)) {
    p.reviewedTarget = p.targetWeight;
    p.targetWeight = '';
  }
  p.rulesVersion = 2;
  save();
}

function selectBox(id, label, list, value) {
  return (
    '<label>' +
    label +
    '<select id="' +
    id +
    '">' +
    list
      .map(
        ([k, n]) =>
          '<option value="' +
          esc(k) +
          '" ' +
          (String(value) === String(k) ? 'selected' : '') +
          '>' +
          esc(n) +
          '</option>'
      )
      .join('') +
    '</select></label>'
  );
}

function choices(id, label, options, current, style = '') {
  if (
    ['gymAccess', 'fitnessLevel', 'fitnessTime', 'gRoutine', 'gDiet', 'guideSex', 'guideLevel'].includes(id)
  )
    return expandChoices(id, label, options, current);
  return (
    '<fieldset class="plan-choices ' +
    style +
    '"><legend>' +
    label +
    '</legend><div>' +
    options
      .map(
        ([value, name, icon]) =>
          '<label><input type="radio" name="' +
          id +
          '" value="' +
          esc(value) +
          '" ' +
          (String(value) === String(current) ? 'checked' : '') +
          '><span>' +
          (icon ? ic(icon) : '') +
          esc(name) +
          '</span></label>'
      )
      .join('') +
    '</div></fieldset>'
  );
}
function chosen(id) {
  return document.querySelector('input[name="' + id + '"]:checked')?.value ?? '';
}
function planRow(icon, label, detail, action) {
  return button(
    '<span class="plan-icon">' +
      ic(icon) +
      '</span><span class="grow"><b>' +
      label +
      '</b><small>' +
      esc(detail) +
      '</small></span>' +
      ic('chevron_right'),
    action,
    'listrow plan-row'
  );
}

function initializeGuide(goal) {
  const prev = state.guide;
  guideWizard = !prev;
  instantGuide = false;
  resetPlanJob();
  guideDraft = prev
    ? {
        ...prev,
        times: [...prev.times],
        avoid: [...(prev.avoid || [])],
        manualTraining:
          prev.manualTraining ?? Boolean(prev.mode || prev.duration || prev.gym || prev.experience),
        customPlanTarget: prev.customPlanTarget ?? (Number(prev.targetWeight) || 0),
      }
    : {
        goal: state.useGoal || 'loss',
        age: '',
        height: '',
        sex: '',
        level: 0,
        diet: state.foodPref === '素食' ? 'veg' : 'mixed',
        flexDay: -1,
        flexSlot: 2,
        times: [...defaultGuideTimes],
      };
  guideDraft.routine = guideDraft.routine || 'home';
  guideDraft.care = guideDraft.care || 'standard';
  guideDraft.gym = guideDraft.gym || 'home';
  guideDraft.experience = guideDraft.experience || 'new';
  guideDraft.duration = guideDraft.duration || 25;
  guideDraft.weight = latestPlanWeight(prev);
  guideDraft.goal = goal || guideDraft.goal;
  guideDraft.cycleWeeks = prev?.cycle?.weeks || 0;
  guideDraft.autoWeeks = !guideDraft.cycleWeeks;
}

function guideSetup() {
  initializeGuide();
  if (state.guide) recommendGuide();
  else if (state.firstSetup) continueSetup();
  else if (state.useGoal) guideBodyDetails();
  else guideGoalStep();
}
function beginPurpose(goal) {
  if (!Object.hasOwn(guideGoals, goal)) return;
  state.useGoal = goal;
  delete state.firstSetup;
  delete state.cyclePause;
  if (!save()) return;
  initializeGuide(goal);
  render();
  guideBodyDetails();
}
function planGoalChoices(handler) {
  return (
    '<div class="goal-choices leaf-goals">' +
    Object.entries(guideGoals)
      .map(([key, title]) => planRow(goalIcons[key], title, purposeCopy[key], handler + "('" + key + "')"))
      .join('') +
    '</div>'
  );
}
function guideGoalStep() {
  fullSheet(
    '选择目标',
    '<div class="plan-prompt"><div><h3>从哪个目标开始？</h3><p>选一个你现在最想做到的目标。</p></div>' +
      companion +
      '</div>' +
      planGoalChoices('pickGuideGoal'),
    'guideGoal',
    { step: 1, back: 'shut()' }
  );
}
function pickGuideGoal(goal) {
  if (guideDraft.goal !== goal) {
    guideDraft.customPlanTarget = 0;
    guideDraft.autoWeeks = true;
  }
  guideDraft.goal = goal;
  guideBodyDetails();
}

function displayWeight(kg) {
  return (Number(kg) * (weightUnit === 'jin' ? 2 : 1)).toFixed(1);
}
function weightUnitName() {
  return weightUnit === 'jin' ? '斤' : 'kg';
}
function switchWeightUnit(unit) {
  if ($('guideRuler')) window.measureUnit(unit);
  else {
    weightUnit = unit;
    guideBodyStep();
  }
}
function weightReference() {
  const p = guideDraft,
    a = bmiAssessment(p.age, p.height, p.weight, p.goal);
  if (p.care !== 'standard')
    return '<section class="weight-reference"><b>记录模式</b><p>保留你的体重记录。阶段目标由你和专业人员商定。</p></section>';
  if (!a)
    return '<section class="weight-reference"><b>体重参考</b><p>记录当前体重后，查看 BMI 和阶段建议。</p></section>';
  const unit = weightUnitName();
  return (
    '<section class="weight-reference"><div class="split"><span><b>当前 BMI</b><small class="sub">' +
    a.category +
    '</small></span><strong>' +
    a.bmi.toFixed(1) +
    '</strong></div>' +
    '<p>按身高换算的参考范围 <b>' +
    displayWeight(a.low) +
    '–' +
    displayWeight(a.high) +
    ' ' +
    unit +
    '</b></p>' +
    (p.goal === 'loss' && a.bmi >= 24 && !a.elder && a.bmi < 32.5
      ? '<p>阶段目标 <b>' +
        displayWeight(p.customPlanTarget || a.target) +
        ' ' +
        unit +
        '</b> ' +
        button('调整', 'guideTargetOptions()', 'link') +
        '</p>'
      : '') +
    '</section>'
  );
}
const measureOrder = ['height', 'age', 'weight'];
let profileField = 'height';
function bodyConfig(k = profileField) {
  const jin = weightUnit === 'jin';
  return {
    cycleWeeks: {
      name: '期望周期',
      unit: '周',
      min: 1,
      max: MAX_CYCLE_WEEKS,
      base: 8,
      step: 1,
      major: 1,
      space: 56,
      id: 'cycleWeeks',
    },
    minutes: {
      name: '运动时长',
      unit: '分钟',
      min: 1,
      max: 1440,
      base: 30,
      step: 1,
      major: 10,
      space: 78,
      id: 'minutes',
    },
    height: {
      name: '你的身高',
      unit: 'cm',
      min: 100,
      max: 260,
      base: 165,
      step: 0.1,
      major: 1,
      space: 72,
      id: 'guideHeight',
    },
    age: {
      name: '你的年龄',
      unit: '岁',
      min: 19,
      max: 120,
      base: 30,
      step: 1,
      major: 5,
      space: 95,
      id: 'guideAge',
    },
    weight: {
      name: '当前体重',
      unit: weightUnitName(),
      min: weightScale.min,
      max: weightScale.max,
      base: 65,
      step: 0.1,
      major: 1,
      space: 72,
      id: 'guideWeightNumber',
      ratio: jin ? 2 : 1,
    },
  }[k];
}
function guideBodyDetails() {
  profileMeasure('height');
}
function guideBodyStep() {
  profileMeasure('weight');
}
function validGuideDetails(height, age) {
  return height >= 100 && height <= 260 && Number.isInteger(age) && age >= 19 && age <= 120;
}
function backProfile() {
  if (profileField === 'weight') profileMeasure('age');
  else if (profileField === 'age') profileMeasure('height');
  else if (state.guide && prepareGuide()) recommendGuide();
  else guideGoalStep();
}
function chooseCare() {
  const p = guideDraft;
  sheet(
    '选择当前情况',
    `<div class="group">${careChoices.map(([k, title]) => button(`<span>${esc(title)}</span>${ic(k === p.care ? 'check_circle' : 'radio_button_unchecked')}`, `selectCare('${k}')`, 'listrow')).join('')}</div>` +
      '<p class="note">孕期、产后恢复、哺乳期和需要遵医嘱时，仅记录日常数据，不自动安排饮食和训练。</p><button hidden data-go-back onclick="profileMeasure(\'age\')"></button>',
    'sf-choosecare'
  );
}
function selectCare(k) {
  guideDraft.care = k;
  profileMeasure('age');
}
function profileMeasure(k, record = null) {
  profileField = k;
  const p = record || guideDraft,
    m = bodyConfig(),
    index = measureOrder.indexOf(k),
    age = k === 'age',
    weight = k === 'weight',
    ratio = m.ratio || 1;
  const valueText = () => (!p[k] ? '' : weight ? displayWeight(p[k]) : String(p[k]));
  if (record && record.base >= m.min && record.base <= m.max) m.base = record.base;
  const activity = k === 'minutes',
    cycle = k === 'cycleWeeks';
  const next = activity
    ? '保存运动'
    : record
      ? '保存体重'
      : weight
        ? p.care !== 'standard'
          ? '进入记录模式'
          : '选择计划周期'
        : '下一步';
  const ruler = Array.from({ length: m.max - m.min + 1 }, (_, i) => i + m.min)
    .filter((n) => !(n % m.major))
    .map((n) => `<span style="left:${((n - m.min) * m.space) / m.major}px">${n * ratio}</span>`)
    .join('');
  const tabs = measureOrder
    .map((key, i) => {
      const v = p[key],
        title = ['身高', '年龄', '体重'][i],
        txt =
          v && i !== index ? (key === 'weight' ? displayWeight(v) : v) + ' ' + bodyConfig(key).unit : title;
      return `<button type="button" aria-pressed="${i === index}" aria-label="${title}" class="${i === index ? 'on' : v ? 'set' : ''}" ${i > index && !measureOrder.slice(0, i).every((key) => p[key]) ? 'disabled' : ''} onclick="profileMeasure('${key}')">${txt}<i></i></button>`;
    })
    .join('');
  const units = weight
    ? `<div class="plan-tabs weight-units">${[
        ['kg', '公斤'],
        ['jin', '斤'],
      ]
        .map(
          ([unit, name]) =>
            `<button type="button" aria-pressed="${weightUnit === unit}" onclick="measureUnit('${unit}')">${name}</button>`
        )
        .join('')}</div>`
    : '';
  const care = p.care === 'standard';
  const context = age
    ? `<button class="sf-carepick" onclick="chooseCare()">${care ? '孕产、哺乳期或需要遵医嘱？' : esc(careChoices.find((r) => r[0] === p.care)?.[1] || '特殊情况') + ' · 记录模式'} ${ic('chevron_right')}</button>`
    : '';
  window.measureUnit = (unit) => {
    weightUnit = unit;
    profileMeasure(k, record);
  };
  sfShow(
    cycle
      ? '计划周期'
      : activity
        ? '补记运动'
        : record
          ? '记录体重'
          : state.guide
            ? '修改身体数据'
            : '身体数据',
    `${cycle ? cycleIntro(p) : record ? '<small>' + shortLabel(record.date) + '</small>' : '<div class="sf-meter-tabs">' + tabs + '</div>'}
 <section class="sf-measure-face">
  ${activity ? activityLabel(record) : '<b>' + m.name + '</b>'}
  <div class="sf-measure-value">
   ${glyph('remove', 'adjustMeasure(-1)', '减少')}
   <label><input id="${m.id}" type="text" placeholder="—" inputmode="${age || activity || cycle ? 'numeric' : 'decimal'}" maxlength="6" autocomplete="off" enterkeyhint="${weight || cycle ? 'done' : 'next'}" aria-label="${m.name}（${m.unit}）" value="${valueText()}"><span>${m.unit}</span></label>
   ${glyph('add', 'adjustMeasure(1)', '增加')}
  </div>
  <div class="plan-scale"><div id="guideRuler" class="plan-ruler" role="slider" tabindex="0" aria-label="${m.name}" aria-valuemin="${m.min * ratio}" aria-valuemax="${m.max * ratio}">
    <div class="plan-ruler-track" style="--ruler-span:${((m.max - m.min) * m.space) / m.major}px">
     <div class="plan-ruler-markings" aria-hidden="true" style="--space:${m.space}px;--minor:${m.space / (m.major / m.step)}px;--offset:${(-(m.min % m.major) * m.space) / m.major}px">${ruler}</div>
    </div>
  </div><div class="plan-ruler-needle" aria-hidden="true"></div></div>
  <small class="sf-measure-hint">左右滑动，或点数字输入</small>
  ${units}${cycle ? '<div id="cycleRange"></div>' : ''}
  <div id="planWeightError" class="guide-error" role="alert"></div>
 </section>
 <div class="sf-measure-extra">${context}${cycle ? cycleHints(p) : ''}${activity ? logShortcuts(record) : ''}${weight ? '<div id="guideWeightReference"></div>' : ''}</div>`,
    cycle
      ? 'sf-cycle'
      : activity
        ? 'sf-manualtime'
        : record
          ? 'sf-quickweight'
          : weight
            ? 'guideBody'
            : 'guideDetails',
    cycle ? 'backFromSummary()' : record ? record.back : 'backProfile()',
    cycle ? cycleFooter() : callTo(next, 'nextMeasure()'),
    cycle ? glyph('tune', 'cycleOptions()', '修改偏好') : '',
    'sf-measure' + (cycle ? ' sf-length' : '')
  );
  const input = $(m.id),
    el = $('guideRuler'),
    error = $('planWeightError');
  const px = m.space / m.major;
  const value = () => Number(p[k]) || m.base;
  const clamp = (n) => Math.max(m.min, Math.min(m.max, round(n / m.step, 0) * m.step));
  let dragging,
    settle,
    engaged = false;
  function position() {
    el.style.setProperty('--ruler-half', el.clientWidth / 2 + 'px');
    el.scrollLeft = (value() - m.min) * px;
  }
  function syncLabel() {
    input.style.width =
      Math.max(1.25, input.value.length - (input.value.includes('.') ? 0.31 : 0) + 0.16) + 'ch';
    el.setAttribute('aria-valuenow', String(round(value() * ratio, 1)));
    el.setAttribute('aria-valuetext', p[k] ? valueText() + ' ' + m.unit : '尚未设置');
    if (cycle) reflectLength(p);
    if (weight)
      $('guideWeightReference').innerHTML = record
        ? quickWeightInfo(record)
        : p.weight
          ? weightReference()
          : '';
  }
  function show(n, move = false) {
    if (!el.isConnected) return;
    p[k] = round(clamp(n), 1);
    if (cycle) p.autoWeeks = false;
    input.value = valueText();
    error.textContent = '';
    if (move) {
      engaged = false;
      position();
    }
    syncLabel();
  }
  const read = () => {
    let raw = input.value.trim().replace(/[，,。]/g, '.'),
      num = Number(raw) / ratio;
    if (
      !/^\d+(\.\d*)?$/.test(raw) ||
      num < m.min ||
      num > m.max ||
      ((age || activity || cycle) && !Number.isInteger(num))
    )
      p[k] = '';
    else p[k] = round(num, 1);
    error.textContent = '';
    engaged = false;
    if (p[k]) position();
    syncLabel();
    return !!p[k];
  };
  input.addEventListener('input', () => {
    if (cycle) p.autoWeeks = false;
    read();
  });
  input.onfocus = () => {
    input.select();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      window.nextMeasure();
    }
  });
  input.onblur = () => {
    if (p[k]) {
      input.value = valueText();
      syncLabel();
    }
  };
  window.adjustMeasure = (dir) => show(value() + dir * m.step, true);
  if (activity) window.selectMinutes = (n) => show(n, true);
  if (cycle)
    window.useSuggestedWeeks = () => {
      show(cycleRecommendation(p).weeks, true);
      p.autoWeeks = true;
    };
  window.nextMeasure = () => {
    if (!read()) {
      error.textContent = age
        ? '适用于 19 至 120 岁的成人，请填写周岁。'
        : `请输入 ${m.min * ratio} 至 ${m.max * ratio} ${m.unit} 之间的数值。`;
      return;
    }
    if (cycle) {
      if (p.cycleWeeks !== cycleRecommendation(p).weeks) p.autoWeeks = false;
      beginCyclePlan();
      return;
    }
    if (activity) {
      day = record.date;
      addLog('exercise');
      return;
    }
    if (record) {
      commitWeight(record);
      return;
    }
    if (!weight && !rememberSetup(measureOrder[index + 1])) return;
    if (weight) advanceGuideWeight(true);
    else profileMeasure(measureOrder[index + 1]);
  };
  position();
  syncLabel();
  const resize = new ResizeObserver(() => {
    if (!dragging && !engaged) position();
  });
  resize.observe(el);
  el.addEventListener(
    'scroll',
    () => {
      if (!engaged) return;
      show(m.min + el.scrollLeft / px);
      clearTimeout(settle);
      settle = setTimeout(() => {
        if (!dragging) {
          engaged = false;
          position();
        }
      }, 120);
    },
    { passive: true }
  );
  el.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.ctrlKey) {
        e.preventDefault();
        show(value() + Math.sign(e.deltaY) * m.step, true);
      } else engaged = true;
    },
    { passive: false }
  );
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    engaged = true;
    dragging = {
      id: e.pointerId,
      x: e.clientX,
      left: el.scrollLeft,
      start: performance.now(),
      touch: e.pointerType === 'touch',
    };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (dragging?.id === e.pointerId && !dragging.touch)
      el.scrollLeft = dragging.left + dragging.x - e.clientX;
  });
  el.addEventListener('pointerup', (e) => {
    if (dragging?.id !== e.pointerId) return;
    if (Math.abs(e.clientX - dragging.x) < 5 && performance.now() - dragging.start < 600) {
      show(value() + (e.clientX - el.getBoundingClientRect().left - el.clientWidth / 2) / px, true);
    } else if (!dragging.touch) show(m.min + el.scrollLeft / px, true);
    dragging = null;
  });
  el.addEventListener('lostpointercapture', () => {
    dragging = null;
  });
  el.addEventListener('keydown', (e) => {
    const shift = {
      ArrowLeft: -m.step,
      ArrowDown: -m.step,
      ArrowRight: m.step,
      ArrowUp: m.step,
      PageDown: -m.major,
      PageUp: m.major,
    };
    const n = e.key === 'Home' ? m.min : e.key === 'End' ? m.max : value() + shift[e.key];
    if (!Number.isFinite(n)) return;
    e.preventDefault();
    show(n, true);
  });
  planRulerCleanup = () => {
    resize.disconnect();
    clearTimeout(settle);
  };
}
function advanceGuideWeight(fast = false) {
  if (!guideDraft.weight) {
    $('planWeightError').textContent = '请滑动刻度或点数字填写当前体重。';
    return;
  }
  if (!state.guide) {
    instantGuide = fast;
    guideWizard = !fast;
    if (fast) {
      recommendGuide();
      return;
    }
    const p = guideDraft,
      a = bmiAssessment(p.age, p.height, p.weight, p.goal);
    if (a && !p.manualTraining) p.duration = a.elder || a.bmi >= 28 || a.bmi < bmiFloor(p.age) ? 15 : 25;
    equipmentStep();
  } else recommendGuide();
}
function clearPlanRuler() {
  planRulerCleanup?.();
  planRulerCleanup = null;
}
function prepareGuide() {
  const p = guideDraft;
  const assessment = bmiAssessment(p.age, p.height, p.weight, p.goal);
  if (!assessment) return false;
  p.assessment = assessment;
  if (p.care !== 'standard') {
    Object.assign(p, {
      maintenance: null,
      kcal: null,
      kcalRange: null,
      targetWeight: '',
      flexDay: -1,
      starterSchedule: true,
    });
    return true;
  }
  if (p.goal === 'loss' && assessment.bmi < bmiFloor(p.age)) return false;
  const estimates = ['f', 'm'].map((sex) =>
    maintenanceEnergy(p.age, p.height, p.weight, sex === 'm', p.level)
  );
  const group = ['f', 'm'].indexOf(p.sex);
  p.maintenance = group < 0 ? Math.round((estimates[0] + estimates[1]) / 20) * 10 : estimates[group];
  p.kcalRange = group < 0 ? estimates.sort((a, b) => a - b) : null;
  p.kcal = group < 0 ? p.maintenance : guideCalories(p);
  if (
    p.customPlanTarget &&
    p.customPlanTarget < p.weight &&
    p.customPlanTarget / (p.height / 100) ** 2 >= bmiFloor(p.age)
  ) {
    p.targetWeight = p.goal === 'loss' ? Number(p.customPlanTarget) : '';
  } else p.targetWeight = assessment.target ?? '';
  p.gym = p.gym || 'home';
  p.experience = p.experience || 'new';
  const gentle = assessment.elder || assessment.bmi >= 28 || assessment.bmi < bmiFloor(p.age);
  p.mode = p.mode || (gentle ? 'inside' : 'walk');
  p.duration = p.manualTraining ? Number(p.duration) || 25 : gentle ? 15 : 25;
  p.starterSchedule = true;
  p.assessment = assessment;
  return true;
}
function recommendGuide() {
  const p = guideDraft;
  if (!p.weight || p.weight < weightScale.min || p.weight > weightScale.max) {
    if (drawer !== 'guideBody') guideBodyStep();
    $('planWeightError').textContent = '请滑动刻度或点数字填写当前体重。';
    return;
  }
  if (!validGuideDetails(p.height, p.age)) {
    guideBodyDetails();
    return;
  }
  if (!prepareGuide()) {
    guideBodyStep();
    $('planWeightError').innerHTML =
      '当前体重低于同龄参考范围。' + button('更换目标', 'guideGoalStep()', 'link');
    return;
  }
  if (p.care !== 'standard') {
    fullSheet(
      '核对计划',
      '<div class="flow-intro"><h3>使用记录模式</h3><p>保留记餐、饮水和活动记录。运动、体重和饮食目标按专业人员给你的建议来填。</p></div>' +
        '<div class="group">' +
        planRow('badge', '修改身体情况', '更换记录或起步计划模式', 'guideBodyDetails()') +
        '</div>',
      'guideSummary',
      { step: 6, back: 'backFromSummary()', footer: button('使用记录模式', 'saveGuide()', 'primary wide') }
    );
    return;
  }
  if (p.autoWeeks || !p.cycleWeeks) p.cycleWeeks = cycleRecommendation(p).weeks;
  if (!state.guide && !rememberSetup('cycleWeeks')) return;
  profileMeasure('cycleWeeks');
}
function guideOptions() {
  sheet(
    '计划偏好',
    '<div class="group">' +
      planRow(
        'badge',
        '身体数据',
        guideDraft.height + ' cm · ' + guideDraft.age + ' 岁 · ' + guideDraft.weight + ' kg',
        'guideBodyDetails()'
      ) +
      planRow('fitness_center', '调整训练', '训练地点、时长和天气', 'equipmentStep()') +
      planRow('restaurant', '调整饮食', '用餐场景、饮食方式和时间', 'guidePrefsStep()') +
      planRow('tune', '细化配餐估算', '可选公式分组与日常活动量', 'guideEstimateOptions()') +
      (guideDraft.goal === 'loss'
        ? planRow('flag', '修改阶段体重目标', '也可以继续使用阶段建议', 'guideTargetOptions()')
        : '') +
      planRow('flag', '更换目标', guideGoals[guideDraft.goal], 'guideGoalStep()') +
      planRow(
        'auto_awesome',
        'AI 服务',
        planConfig().fromChat
          ? '使用已设置的问答服务'
          : planConfig().endpoint
            ? '已设置，生成时默认使用'
            : '设置后自动用于编排计划',
        "openMealAiSettings('plan')"
      ) +
      '</div>' +
      button('返回周期选择', 'recommendGuide()', 'secondary wide'),
    'guideOptions'
  );
}
function guideEstimateOptions() {
  fullSheet(
    '细化配餐估算',
    choices(
      'guideSex',
      '能量公式分组',
      [
        ['', '暂不选择'],
        ['f', '女性'],
        ['m', '男性'],
      ],
      guideDraft.sex
    ) +
      choices(
        'guideLevel',
        '平时的活动量',
        [
          [0, '久坐为主'],
          [1, '常走动'],
          [2, '经常运动'],
          [3, '高活动量'],
        ],
        guideDraft.level
      ),
    'guideEstimate',
    { back: 'guideOptions()', footer: button('确定', 'saveGuideEstimate()', 'primary wide') }
  );
}
function saveGuideEstimate() {
  guideDraft.sex = chosen('guideSex');
  guideDraft.level = Number(chosen('guideLevel'));
  recommendGuide();
}
function guideTargetOptions() {
  targetFromWeight = drawer === 'guideBody';
  sheet(
    '阶段体重目标',
    textLabel(
      '自定目标（' + weightUnitName() + '，可留空）',
      'guideCustomTarget',
      guideDraft.customPlanTarget ? displayWeight(guideDraft.customPlanTarget) : '',
      'number',
      'inputmode="decimal" step="0.1"'
    ) +
      '<div id="guideTargetError" class="guide-error" role="alert"></div>' +
      button('确定', 'saveGuideTarget()', 'primary wide'),
    'guideTarget'
  );
}
function saveGuideTarget() {
  const raw = $('guideCustomTarget').value;
  const goal = Number(raw) / (weightUnit === 'jin' ? 2 : 1);
  const p = guideDraft;
  if (raw && !(goal < p.weight && goal / (p.height / 100) ** 2 >= bmiFloor(p.age))) {
    $('guideTargetError').textContent = '目标应低于当前体重，并符合你的年龄参考范围。';
    return;
  }
  p.customPlanTarget = raw ? round(goal, 1) : 0;
  if (targetFromWeight) guideBodyStep();
  else recommendGuide();
}

function equipmentStep() {
  const p = guideDraft;
  fullSheet(
    '训练条件',
    '' +
      choices(
        'gymAccess',
        '训练地点',
        [
          ['home', '居家或户外', 'home'],
          ['gym', '健身房', 'fitness_center'],
        ],
        p.gym,
        'place-choices'
      ) +
      choices(
        'fitnessLevel',
        '训练经验',
        [
          ['new', '刚开始'],
          ['regular', '已有习惯'],
        ],
        p.experience
      ) +
      choices(
        'fitnessTime',
        '每次可用时间',
        [
          [15, '15 分钟'],
          [25, '25 分钟'],
          [40, '40 分钟'],
        ],
        p.duration
      ) +
      '<div class="group">' +
      planRow(
        'my_location',
        '训练天气',
        state.weatherPlace?.name || '使用手机精确位置',
        "useTrainingLocation('guideEquipment')"
      ) +
      '</div>' +
      '<div class="split"><small class="sub" id="trainingLocationNote" role="status">' +
      esc(state.followWeather ? positionStatus() : '使用前台精确位置查询天气') +
      '</small>' +
      button('手动选城市', 'readEquipment();weatherPlaceSheet(true)', 'link') +
      '</div>',
    'guideEquipment',
    {
      step: 4,
      back: guideWizard ? 'guideBodyStep()' : 'recommendGuide()',
      footer: button(guideWizard ? '继续 · 用餐偏好' : '确定', 'applyGuideEquipment()', 'primary wide'),
    }
  );
}
function readEquipment() {
  Object.assign(guideDraft, {
    gym: chosen('gymAccess'),
    experience: chosen('fitnessLevel'),
    duration: Number(chosen('fitnessTime')) || 25,
    manualTraining: true,
  });
}
function applyGuideEquipment() {
  readEquipment();
  if (guideWizard) guidePrefsStep();
  else recommendGuide();
}

let guideAvoidDraft;
function guidePrefsStep() {
  const p = guideDraft;
  guideAvoidDraft = { avoid: [...(p.avoid || [])] };
  fullSheet(
    '用餐偏好',
    choices('gRoutine', '日常场景', mealRoutines, p.routine, 'profile-choices') +
      '<p id="gRoutineHint" class="note">' +
      routineHints[p.routine] +
      '</p>' +
      choices(
        'gDiet',
        '饮食方式',
        [
          ['mixed', '家常均衡'],
          ['veg', '蛋奶素'],
          ['plant', '纯植物'],
        ],
        p.diet,
        'trigger-choices'
      ) +
      avoidChoices(p.avoid, 'guideAvoidDraft') +
      '<details class="sf-toexpand"><summary>用餐时间</summary><div class="guide-times">' +
      [0, 1, 3, 2].map((s) => textLabel(slots[s], 'gTime' + s, p.times[s], 'time')).join('') +
      '</div></details>' +
      '',
    'guidePrefs',
    {
      step: 5,
      back: guideWizard ? 'equipmentStep()' : 'recommendGuide()',
      footer: button(guideWizard ? '继续 · 选择周期' : '确定', 'applyGuidePrefs()', 'primary wide'),
    }
  );
  document.querySelectorAll('[name=gRoutine]').forEach(
    (el) =>
      (el.onchange = () => {
        $('gRoutineHint').textContent = routineHints[el.value];
      })
  );
}
function applyGuidePrefs() {
  const times = slots.map((s, i) => $('gTime' + i).value);
  if (times.some((t) => !/^\d{2}:\d{2}$/.test(t))) {
    toast('请填写各餐时间。');
    return;
  }
  if (!hasEnoughMeals({ ...guideDraft, ...guideAvoidDraft, diet: chosen('gDiet') })) return;
  Object.assign(guideDraft, guideAvoidDraft, { times, diet: chosen('gDiet'), routine: chosen('gRoutine') });
  recommendGuide();
}

function draftProfile(p, cycle = null) {
  const prev = state.guide,
    renew = prev?.goal === p.goal;
  const { assessment, cycleWeeks, autoWeeks, cycle: oldCycle, aiWeek, sessionOverride, ...profile } = p;
  const start = cycle?.start || today();
  // Replacing a plan never removes meals, measurements or workout records.
  const priorEntries = (obj) =>
    Object.fromEntries(Object.entries(obj || {}).filter(([key]) => key.slice(0, 10) < start));
  Object.assign(profile, {
    start,
    cycle,
    swaps: priorEntries(prev?.swaps),
    picks: priorEntries(prev?.picks),
    startWeight: renew ? prev.startWeight || p.weight : p.weight,
    rulesVersion: 2,
    reviewedTarget: '',
  });
  return profile;
}
function saveGuide(cycle = null) {
  const p = guideDraft,
    prev = state.guide;
  if (!p || !prepareGuide()) return false;
  if (recordingOnly(p)) {
    if (drawer !== 'guideSummary' || cycle) return false;
  } else if (!['sf-planbook', 'sf-planDay', 'sf-weekbook'].includes(drawer) || !isCurrentDraft(cycle))
    return false;
  const profile = draftProfile(p, cycle);
  preservePreviousPlan(profile);
  delete state.firstSetup;
  delete state.cyclePause;
  if (p.weight !== latestPlanWeight(prev)) {
    const measured = state.body.find((x) => x.day === today());
    if (measured) measured.kg = p.weight;
    else state.body.push({ id: uid(), day: today(), time: clock(), kg: p.weight });
  }
  if (prev && prev.routine !== p.routine && state.dining) {
    const { budget } = state.dining;
    state.dining = { ...mealPrefs(p), budget };
  }
  const wasPersonal = !!(prev?.sex && state.goal === prev.kcal);
  state.guide = profile;
  state.series = null;
  state.motionEdits = Object.fromEntries(
    Object.entries(state.motionEdits || {}).filter(([d]) => d < profile.start)
  );
  state.trainingDays = cycle?.fixedDays || null;
  state.useGoal = p.goal;
  if (recordingOnly(p)) {
    state.goal = 0;
    state.pause = false;
  } else if (!state.goal || wasPersonal) {
    state.goal = p.sex ? p.kcal : 0;
    if (!state.goal) state.pause = false;
  }
  state.foodPref = p.diet === 'mixed' ? '家常' : '素食';
  day = today();
  if (!save()) return false;
  syncCompanionReminder();
  guideDayOffset = 0;
  calendarMonth = '';
  guideSection = 'training';
  resetPlanJob();
  visit('today');
  toast(cycle ? '已将 ' + cycle.weeks + ' 周训练和餐单加入日历' : '已切换到记录模式');
  return true;
}
function backFromSummary() {
  if (instantGuide) guideBodyStep();
  else if (guideWizard) guidePrefsStep();
  else shut();
}
