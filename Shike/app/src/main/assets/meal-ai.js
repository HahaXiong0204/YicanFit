'use strict';
let mealAiSequence = 0;
let mealAiSettingsFrom = 'photo';
function mealAiInfo() {
  try {
    return JSON.parse(bridge?.mealAiInfo() || '{}');
  } catch {
    return {};
  }
}
function openMealAiSettings(from = 'photo') {
  mealAiSettingsFrom = from;
  const c = mealAiInfo();
  fullSheet(
    'AI 服务设置',
    '<p class="note">保存后，点生成计划会默认用 AI 按周期编排，发送目标、能量参考、训练和用餐偏好及候选课程与餐单，不发送姓名和定位坐标。搭子默认沿用此服务分析提问、相关饮食和运动摘要及最近两轮在线对话，可单独设置或关闭。附近搭配会用到地区名、天气与门店。餐照单独确认。服务可能计费。</p>' +
      '<div class="entry-panel ai-config">' +
      textLabel(
        'HTTPS 接口地址',
        'aiEndpoint',
        c.endpoint || 'https://api.deepseek.com/chat/completions',
        'url',
        'maxlength="1024" autocomplete="off" placeholder="https://…/v1/chat/completions"'
      ) +
      textLabel(
        '模型名称',
        'aiVisionModel',
        c.model || 'deepseek-flash',
        'text',
        'maxlength="160" autocomplete="off" placeholder="填写服务商的模型 ID"'
      ) +
      textLabel(
        'API 密钥',
        'aiVisionKey',
        '',
        'password',
        'maxlength="2048" autocomplete="new-password" placeholder="' +
          (c.savedKey ? '已保存，更换接口时重新填写' : '按服务商要求填写') +
          '"'
      ) +
      '<div class="pills">' +
      button('DeepSeek', "mealAiExample('deepseek')", 'secondary') +
      button('阿里云百炼（北京）', "mealAiExample('qwen')", 'secondary') +
      button('OpenAI', "mealAiExample('openai')", 'secondary') +
      '</div></div>' +
      (c.unavailable ? '<p class="note">本机无法读取上次保存的服务，请重新配置或移除。</p>' : '') +
      (c.endpoint || c.unavailable ? button('移除配置', 'removeMealAi()', 'danger wide') : ''),
    'mealAiSettings',
    { footer: button('保存设置', 'saveMealAiSettings()', 'primary wide') }
  );
}
function mealAiExample(provider) {
  const qwen = provider === 'qwen';
  const deepseek = provider === 'deepseek';
  $('aiEndpoint').value = deepseek
    ? 'https://api.deepseek.com/chat/completions'
    : qwen
      ? 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';
  $('aiVisionModel').value = deepseek ? 'deepseek-flash' : qwen ? 'qwen3-vl-plus' : 'gpt-4.1-mini';
  $('aiVisionKey').value = '';
}
function returnFromMealAiSettings() {
  if (mealAiSettingsFrom === 'batch' && mealBatch) batchSheet();
  else if (mealAiSettingsFrom === 'dining' && near) nearPage();
  else if (mealAiSettingsFrom === 'plan') recommendGuide();
  else if (mealAiSettingsFrom === 'settings') settings();
  else photoMenu();
}
function saveMealAiSettings() {
  if (!bridge) {
    toast('请在安卓版中配置 AI 服务。');
    return;
  }
  const error = bridge.saveMealAi($('aiEndpoint').value, $('aiVisionModel').value, $('aiVisionKey').value);
  if (error) {
    toast(error);
    return;
  }
  returnFromMealAiSettings();
  toast('AI 设置已保存');
}
function removeMealAi() {
  if (!bridge?.clearMealAi()) {
    toast('暂时无法移除配置。');
    return;
  }
  returnFromMealAiSettings();
  toast('已移除 AI 配置');
}
function requestMealAi() {
  if (!mealBatch?.path || mealBatch.aiRequest || mealBatch.aiRows?.length) return;
  const config = mealAiInfo();
  if (!config.endpoint) {
    openMealAiSettings('batch');
    return;
  }
  const host = new URL(config.endpoint).host;
  sheet(
    '用视觉 AI 复核',
    '<div class="ai-consent"><span class="polish-icon">' +
      ic('auto_awesome') +
      '</span><div><b>' +
      esc(host) +
      '</b>' +
      '<small class="sub">' +
      esc(config.model) +
      '</small></div></div>' +
      '<p class="note">确认后会把这张餐照发给该服务识别多道菜，服务商可能计费。请核对返回的菜名、分量和估算热量。</p>' +
      button('发送本餐照片', 'sendMealAi()', 'primary wide') +
      button('更换视觉服务', "openMealAiSettings('batch')", 'secondary wide'),
    'mealAiConsent'
  );
}
function sendMealAi() {
  const batch = mealBatch;
  if (!bridge || !batch || batch.aiRequest || drawer !== 'mealAiConsent') return;
  batch.aiRequest = ++mealAiSequence;
  bridge.recognizeMealAi(batch.path, batch.aiRequest);
  batchSheet();
}
function aiDish(dish) {
  const idx = foodIndex(dish.name),
    grams = dish.grams;
  const g = grams ?? (idx != null ? FOODS[idx][5] : 100);
  const row = {
    ...regionDraft({ group: 0, labels: [dish.name] }),
    idx,
    name: dish.name,
    g,
    vision: true,
    reference: grams == null,
  };
  if (idx == null && dish.kcal100 != null) {
    Object.assign(row, {
      custom: true,
      k: round((g * dish.kcal100) / 100, 1),
      baseG: 100,
      baseK: dish.kcal100,
      visionKcal: true,
    });
  }
  return row;
}
function mealAiResult(data) {
  const result = JSON.parse(data),
    batch = mealBatch;
  if (!batch || batch.path !== result.path || batch.aiRequest !== result.id) return;
  batch.aiRequest = 0;
  const dishes = Array.isArray(result.dishes) ? result.dishes : [];
  batch.aiMessage = result.error || (!dishes.length ? '没有看清，保留原清单。' : '');
  if (!batch.aiMessage)
    batch.aiRows = dishes.map(aiDish).filter((r, i, a) => a.findIndex((x) => x.name === r.name) === i);
  // A provider response is a proposal. It never overwrites the user's draft, even after blur.
  persistBasket();
  if (drawer === 'batch' && $('aiStrip')) $('aiStrip').innerHTML = aiStrip();
}
