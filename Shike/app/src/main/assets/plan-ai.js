'use strict';
// Calendar weeks of the plan always start on its first day, including across years.
const MAX_CYCLE_WEEKS = 26,
  CYCLE_BATCH = 2;
let planAiSequence = Math.floor(Math.random() * 1000000000),
  planJob = null;
function cycleRecommendation(p) {
  const a = p.assessment || bmiAssessment(p.age, p.height, p.weight, p.goal);
  if (a?.elder || a?.bmi < bmiFloor(p.age) || a?.bmi >= 28)
    return { weeks: 4, why: '先小步建立规律，四周后按体感调整。' };
  if (p.goal === 'steady') return { weeks: 4, why: '观察一个月的活动与饮食规律，再复盘。' };
  if (p.goal === 'gain') return { weeks: 12, why: '分阶段练习力量动作，观察次数和负重变化。' };
  if (p.goal === 'loss' && p.targetWeight) {
    return p.experience === 'regular'
      ? { weeks: 12, why: '兼顾力量与有氧，分阶段回顾体重趋势。' }
      : { weeks: 8, why: '先熟悉动作，再巩固训练和三餐习惯。' };
  }
  return {
    weeks: 8,
    why: p.goal === 'shape' ? '交替练习力量与有氧，观察动作与围度变化。' : '先养成运动习惯，再回顾体能变化。',
  };
}
function cycleStage(w, weeks) {
  if (weeks === 1) return '起步';
  if (w === 0) return '适应';
  if (w === weeks - 1) return '回顾';
  if (w % 4 === 3) return '恢复';
  return ['巩固', '巩固', '提升'][w % 4];
}
function cycleEnd(c) {
  return shift(c.start, 7 * c.weeks - 1);
}
function beyondCycle(p, d) {
  return !!p?.cycle && d > cycleEnd(p.cycle);
}
function planFixedDays(p) {
  const fixed = state.guide?.goal === p.goal ? state.trainingDays : null;
  return Array.isArray(fixed) && fixed.length ? [...fixed] : null;
}
function stepWeek(p, fixed) {
  const sample = { ...p, cycle: null, aiWeek: null };
  const base = Array.from({ length: 7 }, (_, i) => fitnessWorkout(sample, shift(sample.start, i)).focus);
  if (!fixed) return base;
  const selected = base
    .map((_, i) => i)
    .filter((i) => fixed.includes((new Date(p.start + 'T12:00:00').getDay() + i) % 7));
  const preferred = selected
    .slice()
    .sort((a, b) => Number(base[b] === 'strength') - Number(base[a] === 'strength'));
  const strength = [],
    max = base.filter((x) => x === 'strength').length;
  for (const i of preferred)
    if (strength.length < max && strength.every((j) => Math.abs(i - j) > 1 && Math.abs(i - j) < 6))
      strength.push(i);
  return base.map((_, i) => (!selected.includes(i) ? 'rest' : strength.includes(i) ? 'strength' : 'cardio'));
}
function trainingChoices(p, focus, w, total) {
  if (focus === 'rest') return { workouts: ['rest'], durations: [0] };
  const stage = cycleStage(w, total),
    relief = stage === '恢复' || stage === '回顾' || (planFeedback(p.start)?.feel === 'hard' && w === 0);
  const gentle =
    p.age >= 65 ||
    p.weight / (p.height / 100) ** 2 >= 28 ||
    p.weight / (p.height / 100) ** 2 < bmiFloor(p.age);
  const regular = p.experience === 'regular' && !gentle,
    base = clip(+p.duration || 25, 15, 40);
  const cap = gentle ? Math.min(base, 25) : base;
  const high = relief || (!regular && !w) ? Math.max(10, cap - (cap >= 40 ? 10 : 5)) : cap;
  const durations = high > 10 && (!relief || regular) ? [high, high - 5] : [high];
  let ids;
  if (focus === 'strength') {
    ids =
      p.gym === 'gym'
        ? regular && !relief
          ? ['dbbody', 'db', 'dblegs', 'strong', 'dbback', 'dbbasics']
          : ['strong', 'full', 'dbbasics']
        : regular && !relief
          ? ['home', 'mix', 'core', 'lower', 'full', 'upright', 'coreup', 'legquiet']
          : ['full', 'desk', 'home', 'upright', 'coreup', 'legquiet'];
  } else {
    ids =
      regular && !relief
        ? ['light', 'walk', 'quiet', 'tempo', 'softwalk', 'cardiobox', 'easycardio']
        : ['light', 'walk', 'begin', 'softwalk', 'easycardio'];
  }
  const workouts = ids.map((id) => 'lesson:' + id);
  if (focus === 'strength' && p.gym === 'gym') {
    workouts.unshift('lift:0', 'lift:4');
    if (regular && !relief) workouts.push('lift:1', 'lift:2', 'lift:5', 'lift:6', 'lift:7', 'lift:8');
  }
  if (focus === 'cardio') {
    if (p.gym === 'gym') workouts.unshift('inside', 'bike');
    if (p.mode !== 'inside') workouts.push('walk');
    if (p.mode === 'bike' && !workouts.includes('bike')) workouts.push('bike');
    if (regular && !relief && p.mode !== 'inside') workouts.push('run');
  }
  return { workouts, durations };
}
function planAiInputs(p = guideDraft, at = 0, count = 1, done = []) {
  if (!p || recordingOnly(p) || !p.assessment) return null;
  const start = today(),
    total = p.cycleWeeks || count,
    base = { ...p, start },
    pref = mealPrefs(p);
  const menu = slots.map((slot, i) => ({
    slot,
    time: p.times[i],
    choices: rankMeals(p, start, i, pref.modes[i] || 'buy').map((r) => [guideRecipes.indexOf(r) + 1, r.name]),
  }));
  const pattern = stepWeek(base, planFixedDays(p));
  const workoutLabels = {
    rest: '休息',
    inside: '跑步机步行',
    bike: p.gym === 'gym' ? '单车' : '骑行',
    run: '轻松跑',
    walk: '快走',
  };
  const week = Array.from({ length: 7 * count }, (_, i) => {
    const w = at + Math.floor(i / 7),
      focus = pattern[i % 7],
      date = shift(start, at * 7 + i);
    const rule = trainingChoices(base, focus, w, total);
    for (const key of rule.workouts) {
      if (key.startsWith('lesson:')) workoutLabels[key] = getClass(key.slice(7)).title;
      if (key.startsWith('lift:')) workoutLabels[key] = liftPlans[Number(key.slice(5))].name + '（按组练习）';
    }
    return { date, focus, ...rule };
  });
  const prior = done
    .slice(-3)
    .map((row) => [
      row.lift || (row.course ? 'lesson:' + row.course : row.workout),
      row.minutes,
      ...row.meals.map((name) => guideRecipes.findIndex((x) => x.name === name) + 1),
    ]);
  return {
    start: week[0].date,
    totalWeeks: total,
    firstWeek: at + 1,
    stages: Array.from({ length: count }, (_, i) => cycleStage(at + i, total)),
    previousDays: prior,
    goal: guideGoals[p.goal],
    dailyEnergyReference: p.kcalRange || p.kcal,
    experience: p.experience === 'regular' ? '已有习惯' : '刚开始',
    venue: p.gym === 'gym' ? '健身房' : '居家或户外',
    preferredCardio: trainingModes[p.mode],
    workoutLabels,
    diet: { mixed: '家常均衡', veg: '蛋奶素', plant: '纯植物' }[p.diet],
    routine: mealRoutines.find(([k]) => k === p.routine)?.[1],
    dining: pref.modes.map((m) => diningModes[m]),
    outsideBudget: state.dining?.budget || pref.budget,
    menu,
    week,
    flexDay: p.flexDay,
    flexSlot: p.flexSlot,
  };
}
function cycleRow(focus, code, minutes, meals) {
  const course = code.startsWith('lesson:') ? code.slice(7) : '';
  const lift = code.startsWith('lift:') ? code : '';
  const workout = lift ? 'strength-a' : course ? (focus === 'strength' ? 'strength-a' : 'inside') : code;
  return { workout, minutes, meals, course, lift, focus, indoorStyle: course === 'walk' ? 'march' : 'side' };
}
function validateAiWeek(result, inputs) {
  if (!inputs || !Array.isArray(result?.days) || result.days.length !== inputs.week.length) return null;
  const days = [];
  for (const [i, row] of result.days.entries()) {
    const allowed = inputs.week[i];
    if (
      !row ||
      !Array.isArray(row.meals) ||
      row.meals.length !== 4 ||
      (row.date && row.date !== allowed.date) ||
      !allowed.workouts.includes(row.workout) ||
      !allowed.durations.includes(row.minutes)
    )
      return null;
    const names = row.meals.map((id, s) => inputs.menu[s].choices.find((x) => x[0] === id)?.[1]);
    if (names.some((x) => !x)) return null;
    if (names[1] === names[2]) {
      const alt = inputs.menu[2].choices.find((x) => x[1] !== names[1]);
      if (!alt) return null;
      names[2] = alt[1];
    }
    days.push(cycleRow(allowed.focus, row.workout, row.minutes, names));
  }
  return { start: inputs.start, days };
}
function localCycleDays(draft, start, weeks) {
  const p = draftProfile(draft),
    pattern = stepWeek(p, planFixedDays(p));
  const counter = { strength: 0, cardio: 0 },
    rows = [];
  return Array.from({ length: 7 * weeks }, (_, i) => {
    const w = Math.floor(i / 7),
      d = shift(start, i),
      focus = pattern[i % 7];
    const { workouts, durations } = trainingChoices(p, focus, w, weeks);
    const ord = focus === 'rest' ? 0 : counter[focus]++;
    let key = workouts[ord % workouts.length];
    if (focus === 'strength' && p.gym === 'gym' && p.experience !== 'regular')
      key = ord % 2 ? 'lift:4' : 'lift:0';
    if (focus === 'cardio') {
      if (workouts.includes(p.mode) && ord % 2 === 0) key = p.mode;
      else if (p.gym !== 'gym' && !weatherFor(d)) {
        const inside = workouts.filter((k) => k.startsWith('lesson:'));
        key = inside[ord % inside.length];
      }
    }
    const menu = buildLocalMenus(p, d, rows);
    return cycleRow(focus, key, durations[0], menu);
  });
}
function cycleIdentity(p) {
  const { cycle, aiWeek, picks, swaps, assessment, sessionOverride, autoWeeks, ...v } = p;
  // Also invalidate a saved draft if the active profile changed behind it.
  const current = state.guide;
  const scope = current
    ? [
        current.start,
        current.goal,
        current.care,
        current.avoid,
        latestPlanWeight(current),
        current.diet,
        mealPrefs(current),
        state.trainingDays,
      ]
    : null;
  return JSON.stringify([today(), v, mealPrefs(p), planFixedDays(p), scope]);
}
function resetPlanJob() {
  if (planJob) {
    clearTimeout(planJob.timer);
    planJob.pending = false;
  }
  planJob = null;
}
function planConfig() {
  try {
    return bridge?.planAiInfo ? JSON.parse(bridge.planAiInfo()) : mealAiInfo();
  } catch {
    return {};
  }
}
function sendPlanChunk(data, id) {
  bridge.requestPlanReview(data, id);
}
function beginCyclePlan(local = false) {
  if (drawer !== 'sf-cycle' || planJob?.pending || !prepareGuide() || !hasEnoughMeals(guideDraft)) return;
  const p = guideDraft,
    n = p.cycleWeeks;
  if (!Number.isInteger(n) || n < 1 || n > MAX_CYCLE_WEEKS) return;
  const config = planConfig(),
    source = !local && config.endpoint ? 'ai' : 'local';
  const signature = cycleIdentity(p);
  if (planJob?.signature === signature && planJob.complete) {
    showCycleBook();
    return;
  }
  if (!local && recoverJob(p)) {
    if (planJob.complete) return showCycleBook();
    return continuePlanJob();
  }
  resetPlanJob();
  const start = today();
  planJob = {
    signature,
    config: JSON.stringify(config),
    cycle: {
      start,
      weeks: n,
      source,
      days: [],
      fixedDays: planFixedDays(p),
      suggested: cycleRecommendation(p).weeks,
    },
  };
  if (source === 'ai') return continuePlanJob();
  buildOfflinePlan();
}
function buildOfflinePlan() {
  const j = planJob;
  if (!j || j.pending) return;
  delete state.cyclePause;
  const c = j.cycle;
  c.source = 'local';
  c.days = localCycleDays(guideDraft, c.start, c.weeks);
  j.error = '';
  j.complete = true;
  showCycleBook();
}
function isCurrentDraft(c) {
  return (
    !!c &&
    planJob?.complete &&
    c === planJob.cycle &&
    c.days.length === 7 * c.weeks &&
    planJob.signature === cycleIdentity(guideDraft)
  );
}
function continuePlanJob() {
  const j = planJob;
  if (!j || j.pending || j.complete) return;
  if (j.signature !== cycleIdentity(guideDraft) || j.config !== JSON.stringify(planConfig())) {
    resetPlanJob();
    recommendGuide();
    toast('日期、资料或服务有变化，请重新生成');
    return;
  }
  const c = j.cycle,
    at = c.days.length / 7;
  const span = Math.min(CYCLE_BATCH, c.weeks - at);
  j.inputs = planAiInputs(guideDraft, at, span, c.days);
  j.id = ++planAiSequence;
  j.error = '';
  j.pending = true;
  const id = j.id;
  showCycleLoading();
  j.timer = setTimeout(() => {
    if (j === planJob && j.pending && j.id === id) failPlanJob('本次等待超时，可以继续生成。');
  }, 90000);
  try {
    sendPlanChunk(JSON.stringify(j.inputs), id);
  } catch {
    failPlanJob('暂时无法连接 AI 服务。');
  }
}
function failPlanJob(msg) {
  const j = planJob;
  if (!j) return;
  clearTimeout(j.timer);
  j.pending = false;
  j.error = msg;
  if (drawer === 'sf-planning') showCycleLoading();
}
function planAdviceResult(raw) {
  let result;
  try {
    result = JSON.parse(raw);
  } catch {
    return;
  }
  const j = planJob;
  if (!j?.pending || !result || result.id !== j.id) return;
  clearTimeout(j.timer);
  j.pending = false;
  if (drawer !== 'sf-planning') {
    resetPlanJob();
    return;
  }
  if (j.signature !== cycleIdentity(guideDraft) || j.config !== JSON.stringify(planConfig())) {
    resetPlanJob();
    recommendGuide();
    toast('资料、服务或日期已变化，请重新生成');
    return;
  }
  const block = !result.error && validateAiWeek(result.week, j.inputs);
  if (!block) return failPlanJob(result.error || '本段计划不完整或超出了训练与用餐范围。');
  const c = j.cycle;
  c.days.push(...block.days);
  const saved = keepProgress();
  if (c.days.length === c.weeks * 7) {
    j.complete = true;
    showCycleBook();
    if (!saved) toast('请先检查手机空间，计划草稿未能保存');
    return;
  }
  if (!saved) return failPlanJob('草稿保存失败，请检查手机空间后继续。');
  // Finish a request already in flight without issuing more paid requests in the background.
  if (document.hidden) {
    resetPlanJob();
    recommendGuide();
    return;
  }
  continuePlanJob();
}
function abandonPlan() {
  if (planJob && state.cyclePause?.signature === planJob.signature) {
    delete state.cyclePause;
    save();
  }
  resetPlanJob();
  recommendGuide();
}
// Keep food and exercise independent when the user changes training weekdays.
function applyCyclePattern(p, fixed) {
  const c = p?.cycle;
  if (!c) return;
  const pattern = stepWeek(p, fixed);
  if (!c.original) c.original = c.days.map(({ meals, ...row }) => row);
  c.fixedDays = fixed;
  c.adjusted = true;
  for (let w = 0; w < c.weeks; w++) {
    const source = c.original.slice(w * 7, w * 7 + 7);
    const used = new Set();
    pattern.forEach((focus, i) => {
      const index = w * 7 + i;
      if (shift(c.start, index) < today()) return;
      const slot =
        source[i]?.focus === focus && !used.has(i)
          ? i
          : source.findIndex((x, j) => x.focus === focus && !used.has(j));
      const row = c.days[index],
        meals = row.meals;
      if (slot >= 0) {
        used.add(slot);
        c.days[index] = { ...source[slot], meals };
        return;
      }
      const opt = trainingChoices(p, focus, w, c.weeks);
      c.days[index] = cycleRow(focus, opt.workouts[i % opt.workouts.length], opt.durations[0], meals);
    });
  }
}
