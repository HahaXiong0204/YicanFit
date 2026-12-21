'use strict';
// Cache only static recipe data. Preferences and actual meals can change while browsing.
const menuProfiles = new WeakMap();
function menuProfile(recipe) {
  if (menuProfiles.has(recipe)) return menuProfiles.get(recipe);
  const items = recipe.items.map((x) => estimate(x.idx, x.grams));
  const foods = items.map((x) => x.name);
  const protein = items.filter((x) => guideProteinFoods.has(x.name)).sort((a, b) => b.p - a.p)[0]?.name || '';
  const greens = foods.some((x) =>
    /白菜|黄瓜|番茄|西兰花|菠菜|生菜|青菜|花菜|胡萝卜|豆芽|香菇|四季豆|卷心菜|莲藕|南瓜/.test(x)
  );
  const base = foods.find((x) => /面|粉|饭|薯|燕麦|粥|土豆|玉米|馒头/.test(x));
  const value = {
    index: guideRecipes.indexOf(recipe),
    protein,
    base,
    greens,
    simple: !foods.some((x) => /三文鱼|虾仁|牛油果|蓝莓|金枪鱼|杏仁|牛排/.test(x)),
    density: sum(items, 'p') / Math.max(1, sum(items, 'k')),
    text: simpleName(menuText(recipe)),
    foods,
  };
  menuProfiles.set(recipe, value);
  return value;
}
const sceneFit = {
  buy: /饭团|玉米|鸡蛋|酸奶|牛奶|三明治|吐司|牛肉面|豆浆|馒头|包子|红薯/,
  pack: /便当|饭团|饭|三明治|红薯|卷/,
  canteen: /饭|米粉|面|粥|鸡蛋|豆浆|玉米|馒头|红薯/,
  out: /饭|面|米粉|粥|鸡蛋|豆浆|玉米|包/,
  delivery: /盖饭|荞麦面|鸡肉|米饭|三明治|豆浆|鸡饭|鸡胸|牛肉饭|馄饨/,
  cook: /豆腐|番茄|燕麦|土豆|玉米|鸡蛋|粥|面/,
};
function readyToBuy(r) {
  if (!r) return false;
  if (r.readyTile != null) return true;
  if (r.group === '点') return !/燕麦|南瓜红豆/.test(r.name);
  return (
    r.group === '早' &&
    /^(?:玉米鸡蛋豆浆|玉米鸡蛋配鲜奶|玉米牛奶全麦餐|生菜鸡肉三明治|豆浆鸡蛋馒头|蒸肉包配牛奶|牛油果鸡蛋三明治|红薯鸡蛋早餐|玉米鸡蛋三明治|红薯毛豆配豆浆|玉米毛豆配香蕉)$/.test(
      r.name
    )
  );
}
function buyScore(r, budget) {
  const profile = menuProfile(r);
  let score = r.readyTile != null ? 6 : 2;
  if (/热柜|三明治|饭团|熟玉米|白煮蛋|纯牛奶/.test(r.method)) score += 4;
  if (budget <= 20) {
    if (!profile.simple || /牛肉|鸡胸|鸡腿/.test(profile.text)) score -= 10;
    if (/玉米|馒头|红薯|豆浆|鸡蛋/.test(r.name)) score += 7;
    if (/鹰嘴豆|黑芸豆|毛豆/.test(profile.text)) score -= 10;
    if (
      /水煮鸡蛋|豆浆/.test(profile.text) &&
      /红薯|馒头|玉米/.test(profile.text) &&
      !/牛肉|金枪鱼|鸡肉/.test(profile.text)
    )
      score += 10;
  }
  return score;
}
function likedMenu(r) {
  return state.savedRecipes?.includes(r.name) || false;
}
function recipePin(r) {
  const saved = likedMenu(r);
  return `<button type="button" class="recipe-pin" aria-pressed="${saved}" onclick="toggleRecipePin(this,${guideRecipes.indexOf(r)})">${ic(saved ? 'star' : 'star_border')}${saved ? '已收藏' : '收藏'}</button>`;
}
function toggleRecipePin(node, index) {
  const r = guideRecipes[index];
  if (!r) return;
  const saved = new Set(state.savedRecipes || []);
  if (saved.has(r.name)) saved.delete(r.name);
  else saved.add(r.name);
  state.savedRecipes = Array.from(saved);
  if (save()) node.outerHTML = recipePin(r);
}
// Use recent dishes and protein sources to vary the next suggestion. Respect explicit dietary exclusions before scoring.
function menuIncludes(profile, query) {
  const want = simpleName(query);
  const family = {
    鱼: /三文鱼|金枪鱼|鱼肉/,
    鸡肉: /鸡胸肉|鸡腿肉|鸡丁|海南鸡饭|咖喱鸡饭/,
    红豆: /红小豆/,
    鸡丝: /鸡胸肉/,
    鸡蛋: /鸡蛋|炒蛋|蛋炒/,
    牛肉: /牛肉|牛排/,
    水果: /苹果|香蕉|梨|葡萄|牛油果|芒果|莓|橙子|西瓜|菠萝/,
    面: /米粉|意面|拉面|荞麦面|牛肉面|炸酱面|炒面/,
    海鲜: /三文鱼|金枪鱼|虾仁/,
  };
  if (Object.hasOwn(family, want)) return profile.foods.some((name) => family[want].test(name));
  return profile.foods.some((name) => simpleName(name).includes(want));
}
function rankMeals(p, d, s, mode, opts = {}) {
  const pref = mealPrefs(p);
  const avoid = [...new Set([...(p.avoid || []), ...(opts.avoid || [])])];
  const diet = p.diet === 'plant' || opts.vegan ? 'plant' : opts.vegetarian ? 'veg' : p.diet;
  const pool = guideCandidates({ ...p, diet, avoid }, s, true);
  const past = opts.recent || [];
  const eaten = new Set(opts.eaten || []);
  const budget = opts.budget ?? pref.budget;
  const cheap = opts.cheap || budget <= 20;
  const dayNumber = Math.floor(Date.parse(d + 'T12:00:00Z') / 86400000);
  const score = (r) => {
    const v = menuProfile(r);
    // Deterministic tie-breaker changes the order by date without random reshuffles.
    let n = ((v.index * 37 + dayNumber * 17 + s * 29) % 101) / 22;
    if (sceneFit[mode]?.test(r.name)) n += 6;
    if (mode === 'buy') n += buyScore(r, cheap ? Math.min(budget, 20) : budget);
    else if (r.readyTile != null && mode !== 'pack') n -= 11;
    if (noStove.includes(mode) && /便当|自制/.test(r.name)) n -= 12;
    if (mode === 'pack' && /汤|粥/.test(r.name)) n -= 5;
    if (mode === 'cook' || mode === 'pack') n += r.minutes <= 10 ? 3 : r.minutes <= 15 ? 1 : 0;
    if (pref.role === 'parent' && /蒸|炖|汤|粥|豆腐|鸡蛋/.test(r.name)) n += 2;
    if (pref.role === 'shift' && /三明治|卷|饭团|牛奶|红薯/.test(r.name)) n += 3;
    if (pref.role === 'office' && mode !== 'cook' && /饭|面|三明治/.test(r.name)) n += 2;
    if (v.greens && r.group === '正') n += 3;
    if (v.base && v.protein) n += 2;
    if (opts.other && v.base && v.base === menuProfile(opts.other).base) n -= 6;
    if ((p.goal === 'gain' || p.goal === 'shape') && v.protein) n += Math.min(5, v.density * 48);
    if (cheap && !v.simple) n -= 12;
    if (likedMenu(r)) n += 3;
    if (eaten.has(v.protein) && v.protein) n -= 10;
    if (eaten.has(v.base) && v.base) n -= 2;
    if (opts.other && v.protein && menuProfile(opts.other).protein === v.protein) n -= 14;

    if (past.includes(r.name)) n -= 32;
    const last = opts.last;
    if (last) {
      const earlier = menuProfile(last);
      if (earlier.base && earlier.base === v.base) n -= 7;
      if (earlier.protein && earlier.protein === v.protein) n -= 5;
      const style = /三明治|盖饭|吐司|饭团|燕麦|粥|卷|面|粉|薯|玉米|奶|酸奶/;
      const previous = last.name.match(style)?.[0];
      if (previous && r.name.includes(previous)) n -= 9;
    }
    if (opts.protein) n += v.density * 180;
    return n;
  };
  return pool
    .filter((r) => {
      const v = menuProfile(r);
      return (
        (mode !== 'buy' || readyToBuy(r)) &&
        !opts.skip?.includes(r.name) &&
        r !== opts.other &&
        (!opts.want || menuIncludes(v, opts.want)) &&
        (!opts.mild || !/麻婆|辣|咖喱|宫保|鱼香|麻辣|回锅/.test(v.text)) &&
        (!opts.omit || !opts.omit.some((x) => menuIncludes(v, x))) &&
        (!opts.onlyLiked || likedMenu(r)) &&
        (!opts.quick || r.minutes <= 10)
      );
    })
    .map((r) => [r, score(r)])
    .sort((a, b) => b[1] - a[1])
    .map(([r]) => r);
}
function recipeByName(name) {
  return guideRecipes.find((r) => r.name === name);
}
function otherMain(p, d, s) {
  if (s !== 1 && s !== 2) return;
  return guideMeal(p, d, 3 - s).recipe;
}
function mealContext(p, d, s) {
  const recent = [];
  for (let i = 1; i <= 3; i++) {
    const row = plannedDay(p, shift(d, -i));
    if (row) recent.push(...row.meals);
  }
  const prior = shift(d, -1);
  const eaten = state.meals.filter((x) => x.day >= prior && x.day <= d).map((x) => x.name);
  return { recent, eaten, other: otherMain(p, d, s) };
}
function buildLocalMenus(p, d, rows) {
  const recent = rows.slice(-9).flat();
  const eaten =
    d <= shift(today(), 1)
      ? state.meals.filter((x) => x.day >= shift(d, -1) && x.day <= d).map((x) => x.name)
      : [];
  const row = [];
  for (let s = 0; s < slots.length; s++) {
    const mode = mealMode(p, d, s);
    const first =
      rankMeals(p, d, s, mode, {
        recent,
        eaten,
        last: recipeByName(rows.at(-1)?.[s]),
        other: s === 2 ? recipeByName(row[1]) : null,
      })[0] || guideCandidates(p, s, true)[0];
    row.push(first.name);
    if (menuProfile(first).protein) eaten.push(menuProfile(first).protein);
  }
  rows.push(row);
  return row;
}
function menuHint(r, mode) {
  const v = menuProfile(r);
  if (mode === 'cook' || mode === 'pack') return `约 ${r.minutes} 分钟`;
  if (mode === 'buy') return /三明治|饭团/.test(r.name) ? '冷藏即食' : '免开火';
  if (mode === 'canteen') return /粥|面|汤|粉/.test(r.name) ? '面点窗口' : '自选窗口';
  return v.greens && v.protein ? '蔬菜配蛋白质' : v.simple ? '家常食材' : '换种口味';
}
function servingLine(x) {
  return x.name.replace('（干）', '') + ' ' + (portionHint(x) || x.g + ' 克');
}
function servingGuide(m, mode) {
  const selection = m.items.filter((x) => x.name !== '橄榄油');
  const list = selection.map((x) => x.name.replace('（干）', '')).join('、');
  if (mode === 'buy') {
    if (m.recipe.readyTile != null) return m.recipe.method;
    return '选择即食的' + list + '。按包装上的净含量核对分量。';
  }
  if (mode === 'canteen') {
    const split = selection.map(servingLine);
    return (
      (menuHint(m.recipe, mode) === '自选窗口' ? '去自选窗口，按这份量搭配' : '去面点窗口，另选需要的配菜') +
      '。' +
      split.join('，') +
      '。'
    );
  }
  if (mode === 'pack') return m.recipe.method + ' 主食和配菜分格装，酱汁另放。';
  if (mode === 'cook') return m.recipe.method;
  const note = m.items.some((x) => x.name === '橄榄油') ? '少油少盐，酱汁另放。' : '';
  return (
    (mode === 'delivery' ? '按关键词搜索' : '在菜单里找') +
    '「' +
    m.recipe.name +
    '」，没有同款就选' +
    list +
    '。' +
    note
  );
}
function copyMenuRequest(slot) {
  const d = guideDate();
  if (!canMenu(d)) return;
  const m = guideMeal(state.guide, d, slot);
  const line = m.items
    .filter((x) => x.name !== '橄榄油')
    .map(servingLine)
    .join('，');
  shareCopy(line + '。' + (m.recipe.group === '正' ? '麻烦少油少盐，酱汁另放。' : ''));
}
