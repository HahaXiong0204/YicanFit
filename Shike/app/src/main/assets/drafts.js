'use strict';

// Only keep the last confirmed setup step. Never save the API request, key or photo.
function setupInput(p) {
  const { cycle, aiWeek, assessment, picks, swaps, sessionOverride, ...fields } = p;
  return JSON.parse(JSON.stringify(fields));
}
function rememberSetup(nextField) {
  if (state.guide) return true;
  state.firstSetup = { step: nextField, fields: setupInput(guideDraft) };
  state.useGoal = guideDraft.goal;
  const saved = save();
  if (saved) render();
  return saved;
}
function continueSetup() {
  const draft = state.firstSetup;
  if (state.guide || !draft) return guideSetup();
  initializeGuide(state.useGoal);
  Object.assign(guideDraft, draft.fields);
  guideWizard = false;
  instantGuide = true;
  if (draft.step === 'cycleWeeks') return recommendGuide();
  profileMeasure(measureOrder.includes(draft.step) ? draft.step : 'height');
}
function providerLabel(config) {
  if (config.preview) return 'preview';
  if (!config.endpoint) return '';
  try {
    const { origin, pathname } = new URL(config.endpoint);
    return origin + pathname + ' ' + (config.model || '');
  } catch {
    return '';
  }
}
function keepProgress() {
  const job = planJob;
  if (!job || job.cycle.source !== 'ai' || job.signature !== cycleIdentity(guideDraft)) return true;
  const cycle = job.cycle;
  if (!cycle.days.length) return true;
  // Detach saved rows from the active request. Late callbacks cannot change saved progress.
  state.cyclePause = {
    profile: setupInput(guideDraft),
    cycle: JSON.parse(JSON.stringify(cycle)),
    provider: providerLabel(JSON.parse(job.config)),
    signature: job.signature,
  };
  return save();
}
function pausedFor(p) {
  const draft = state.cyclePause;
  if (!draft || !p || draft.cycle?.start !== today() || draft.signature !== cycleIdentity(p)) return null;
  const { cycle } = draft;
  if (
    !Number.isInteger(cycle.weeks) ||
    cycle.weeks !== p.cycleWeeks ||
    cycle.weeks < 1 ||
    cycle.weeks > MAX_CYCLE_WEEKS
  )
    return null;
  if (
    !Array.isArray(cycle.days) ||
    !cycle.days.length ||
    cycle.days.length % 7 ||
    cycle.days.length > cycle.weeks * 7
  )
    return null;
  const config = planConfig();
  if (cycle.days.length < cycle.weeks * 7 && (!config.endpoint || providerLabel(config) !== draft.provider))
    return null;
  return cycle;
}
function recoverJob(p) {
  const cycle = pausedFor(p);
  if (!cycle) return false;
  resetPlanJob();
  planJob = {
    cycle: JSON.parse(JSON.stringify(cycle)),
    config: JSON.stringify(planConfig()),
    signature: cycleIdentity(p),
    complete: cycle.days.length === cycle.weeks * 7,
  };
  return true;
}
function pausePlanning() {
  if (!keepProgress()) return;
  resetPlanJob();
  recommendGuide();
}
function openSavedDraft() {
  const draft = state.cyclePause;
  if (!draft) return guideSetup();
  initializeGuide();
  guideDraft = JSON.parse(JSON.stringify(draft.profile));
  guideWizard = false;
  instantGuide = !state.guide;
  if (!prepareGuide() || !pausedFor(guideDraft)) {
    delete state.cyclePause;
    save();
    guideSetup();
    toast('条件或日期有变化，请重新编排');
    return;
  }
  recommendGuide();
}
function pendingSetup() {
  const draft = state.cyclePause;
  if (!draft || !pausedFor(draft.profile)) return '';
  const count = draft.cycle.days.length / 7,
    total = draft.cycle.weeks;
  return panel(
    sfRow(
      count === total ? '查看计划草稿' : '继续编排计划',
      `已生成 ${count} / ${total} 周`,
      'openSavedDraft()',
      markIcon('calendar_today', 'violet')
    )
  );
}
// Each validated block is saved as soon as its response arrives.

// One explicit rollback point. Log entries, photos, body and session data stay separate.
const planStateKeys = [
  'guide',
  'motionEdits',
  'trainingDays',
  'series',
  'useGoal',
  'dining',
  'foodPref',
  'goal',
];
function preservePreviousPlan(nextProfile) {
  if (!state.guide || recordingOnly(state.guide) || recordingOnly(nextProfile)) {
    delete state.previousPlan;
    return;
  }
  const snapshot = Object.fromEntries(planStateKeys.map((key) => [key, state[key] ?? null]));
  state.previousPlan = JSON.parse(JSON.stringify(snapshot));
}
function offerRestorePlan() {
  const p = state.previousPlan?.guide;
  if (!p || recordingOnly(state.guide) || recordingOnly(p)) return;
  const label = guideGoals[p.goal] + ' · ' + (p.cycle ? cycleRangeText(p.cycle) : shortDay(p.start) + '开始');
  sheet(
    '恢复上个计划？',
    `<p><b>${esc(label)}</b></p><p class="note">将恢复之前的训练、餐单和相关偏好，替换当前安排。已记的运动、饮食和体重会保留。</p>` +
      callTo('恢复上个计划', 'restorePreviousPlan()') +
      button('保留当前计划', 'planActions()', 'link wide'),
    'restorePlan'
  );
}
function restorePreviousPlan() {
  if (
    drawer !== 'restorePlan' ||
    !state.previousPlan?.guide ||
    recordingOnly(state.guide) ||
    recordingOnly(state.previousPlan.guide)
  )
    return;
  const previous = state.previousPlan;
  for (const key of planStateKeys) state[key] = previous[key];
  if (!state.goal) state.pause = false;
  delete state.previousPlan;
  delete state.cyclePause;
  if (!save()) return;
  resetPlanJob();
  dateToPlan(today());
  toast('已恢复上个计划');
}
