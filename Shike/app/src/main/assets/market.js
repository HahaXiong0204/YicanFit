'use strict';
const tileRules = [
  [/全麦卷/, 16],
  [/粥.*鸡丝|鸡丝.*粥/, 17],
  [/豆腐番茄热汤粉|番茄豆腐荞麦汤面/, 18],
  [/饭团/, 19],
  [/香菇.*豆腐.*饭|豆腐烧香菇/, 20],
  [/虾仁毛豆|双蔬虾仁盖饭/, 21],
  [/四季豆牛肉/, 22],
  [/鸡(丝|肉).*荞麦/, 23],
  [/红薯鸡蛋/, 24],
  [/牛肉米粉/, 25],
  [/豆腐玉米杂蔬饭|香煎豆腐杂蔬饭|胡萝卜毛豆炒饭|毛豆豆腐米饭便当|西兰花双豆便当/, 26],
  [/毛豆香菇拌荞麦面|香菇鸡蛋荞麦面/, 27],
  [/酸奶菠萝/, 28],
  [/鲜梨花生/, 29],
  [/玉米牛奶全麦餐|玉米鸡蛋豆浆/, 30],
  [/玉米鸡蛋配鲜奶/, 30],
  [/小扁豆双蔬|双豆蔬菜玉米饭|鹰嘴豆南瓜/, 26],
  [/三文鱼藜麦/, 9],
  [/虾仁鸡蛋糙米饭/, 21],
  [/贝果/, 2],
  [/鸡腿.*饭/, 4],
  [/莲藕牛肉/, 22],
  [/清拌鸡丝米粉/, 23],
  [/毛豆配小红薯|红薯毛豆/, 31],
  [/粥|馄饨/, 14],
  [/酸奶|蓝莓/, 12],
  [/燕麦/, 0],
  [/三明治|吐司|煎饼/, 2],
  [/包|馒头|饺子/, 1],
  [/牛肉.*面|牛肉.*粉/, 8],
  [/荞麦|米粉|面/, 11],
  [/三文鱼|金枪鱼/, 9],
  [/虾/, 7],
  [/豆腐/, 5],
  [/牛肉|牛排/, 10],
  [/鸡肉|鸡丝|鸡饭|鸡丁/, 4],
  [/番茄.*蛋|蛋炒饭/, 6],
  [/红薯|双薯|毛豆/, 13],
  [/玉米|鸡蛋/, 3],
  [/苹果|芒果|梨|香蕉|果|橙|西瓜|牛奶|葡萄/, 15],
];
function dishTile(r) {
  if (r.readyTile != null) return r.readyTile;
  const name = r.name || r;
  return tileRules.find(([re]) => re.test(name))?.[1] ?? (r.group === '正' ? 4 : 15);
}
// Keep the highest-ranked dish first. Spread other matched cards so adjacent suggestions vary.
function spreadMenuCards(matches) {
  const remaining = matches.slice(),
    out = [],
    recent = [];
  while (remaining.length) {
    const i = remaining.findIndex(({ r }) => !recent.includes(dishTile(r)));
    const item = remaining.splice(Math.max(0, i), 1)[0];
    out.push(item);
    recent.push(dishTile(item.r));
    if (recent.length > 5) recent.shift();
  }
  return out;
}
function plate(r, badge = false) {
  const name = r.name || r;
  const tile = dishTile(r);
  return `<span class="dishAtlas t${tile % 16}${tile >= 32 ? ' ready' : tile >= 16 ? ' fresh' : ''}" role="img" aria-label="${esc(name)}搭配示意">${badge ? '<small>示意</small>' : ''}</span>`;
}
function shopPhoto(v, r) {
  return `<span class="shopPicture">${plate(r, true)}${v.photo ? `<img loading="lazy" referrerpolicy="no-referrer" alt="${esc(v.name)}" src="${esc(v.photo)}" onerror="this.remove()">` : ''}</span>`;
}
const simpleName = (s) =>
  s
    .trim()
    .toLowerCase()
    .replace(/西红柿/g, '番茄')
    .replace(/炒鸡蛋/g, '炒蛋')
    .replace(/白饭/g, '米饭')
    .replace(/牛乳/g, '牛奶')
    .replace(/鸡排/g, '鸡肉');
const menuText = (r) => r.name + ' ' + r.items.map((x) => FOODS[x.idx][0]).join(' ');
function recipeMeal(r, d, s) {
  return guideMeal({ ...state.guide, picks: { [d + '-' + s]: { name: r.name } } }, d, s);
}
let browsing = null;
function requestChips(opts) {
  const labels = [];
  if (opts?.vegan) labels.push('纯素');
  else if (opts?.vegetarian) labels.push('素食');
  if (opts?.want) labels.push('想吃' + opts.want);
  if (opts?.mild) labels.push('不辣');
  if (opts?.quick) labels.push('快手');
  if (opts?.onlyLiked) labels.push('已收藏');
  if (opts?.protein) labels.push('高蛋白优先');
  if (opts?.budget != null) labels.push('预算 ¥' + opts.budget);
  else if (opts?.cheap) labels.push('实惠优先');
  const avoid = [
    ...pantryAvoid.filter(([id]) => opts?.avoid?.includes(id)).map(([, key]) => key),
    ...(opts?.omit || []),
  ];
  if (avoid.length) labels.push('避开' + avoid.join('、'));
  return labels.join(' · ');
}
function swapMode(s, mode, shop = false, request = null) {
  swapSlot = s;
  const p = state.guide,
    d = guideDate();
  const current = shop ? near.proposal.r.name : guideMeal(p, d, s).recipe.name;
  const context = mealContext(p, d, s);
  const filters = requestChips(request);
  const recipes = rankMeals(p, d, s, mode, {
    ...context,
    ...request,
    skip: shop || mode === mealMode(p, d, s) ? [current] : [],
  });
  if (
    !shop &&
    !filters &&
    context.other &&
    (mode !== 'buy' || readyToBuy(context.other)) &&
    likedMenu(context.other) &&
    context.other.name !== current
  )
    recipes.push(context.other);
  browsing = { s, mode, shop, recipes, category: '全部', d, request };
  swapOptions = recipes.map((r) => ({ name: r.name, mode, scene: diningModes[mode] }));
  fullSheet(
    shop ? '选择点餐搭配' : '换一顿' + slots[s],
    `<div class="menuTools">${shop ? '' : `<div class="menu-modes">${choiceStrip(diningModes, mode, (k) => `swapMode(${s},'${k}',false,browsing.request)`)}</div>`}
 <div class="menuFind">${ic('search')}<input id="findRecipe" type="search" autocomplete="off" aria-label="搜索菜名或食材" placeholder="搜菜名或食材，如鸡蛋、牛肉" oninput="drawRecipes()"></div><div id="dishTags"></div></div>
 ${filters ? `<div class="pick-filters"><span>${esc(filters)}</span>${button('清除本次条件', `swapMode(${s},'${mode}')`, 'link')}</div>` : ''}
 <div class="marketCaption" id="dishCount"></div><div id="dishGrid"></div>`,
    'mealSwap',
    {
      footer:
        !shop && ['out', 'delivery'].includes(mode)
          ? button(ic('place') + ' 去附近挑店', `startNearby(${s},'${mode}')`, 'secondary wide')
          : '',
    }
  );
  drawRecipes();
}
const dishTypes = {
  全部: /./,
  饭类: /饭|米饭/,
  面点: /面|包|馒头|米粉|吐司|饺|馄饨|煎饼/,
  蛋奶: /蛋|奶/,
  肉类: /牛肉|鸡肉|鸡胸|鸡丁|牛排|肉包/,
  鱼虾: /三文鱼|金枪鱼|虾仁|鱼肉/,
  豆类: /豆腐|豆浆|毛豆|鹰嘴豆|红小豆|黑芸豆|绿豆|小扁豆/,
  粥麦: /粥|燕麦/,
  果蔬: /水果|果|香蕉|莓|橙|葡萄|梨|玉米|薯/,
};
function drawRecipes() {
  const { s, category, recipes, d, mode } = browsing,
    query = simpleName($('findRecipe').value).split(/\s+/);
  const filters = {
    全部: () => true,
    收藏: likedMenu,
    ...(!noStove.includes(mode) ? { '10 分钟内': (r) => r.minutes <= 10 } : {}),
    常见食材: (r) => menuProfile(r).simple,
    ...Object.fromEntries(Object.entries(dishTypes).map(([k, re]) => [k, (r) => re.test(menuText(r))])),
  };
  const include = (r, k) => filters[k]?.(r);
  const tags = Object.keys(filters).filter((k) => k === '全部' || recipes.some((r) => include(r, k)));
  const scroll = $('dishTags').querySelector('.hScroll')?.scrollLeft || 0;
  $('dishTags').innerHTML =
    `<div class="hScroll">${choiceStrip(Object.fromEntries(tags.map((k) => [k, k])), category, (k) => `browsing.category='${k}';drawRecipes()`)}</div>`;
  $('dishTags').firstChild.scrollLeft = scroll;
  const matches = recipes
    .map((r, id) => ({ r, id }))
    .filter(
      ({ r }) =>
        include(r, category) &&
        query.every((q) =>
          q === '鱼' || q === '海鲜' ? menuIncludes(menuProfile(r), q) : simpleName(menuText(r)).includes(q)
        )
    );
  $('dishCount').textContent = matches.length + ' 套搭配 · 图片仅作示意';
  $('dishGrid').innerHTML =
    spreadMenuCards(matches)
      .map(({ r, id }) => {
        const m = recipeMeal(r, d, s);
        return button(
          `${plate(r)}<span><b>${esc(r.name)}</b><small>${menuHint(r, mode)}${likedMenu(r) ? ' · 已收藏' : ''}<br>约 ${m.kcal} 千卡 · 蛋白质 ${m.protein} g</small></span>`,
          `selectRecipe(${id})`,
          'recipeTile'
        );
      })
      .join('') ||
    `<div class="noDish">没有匹配的搭配${button('清除筛选', `$('findRecipe').value='';browsing.category='全部';drawRecipes()`, 'link wide')}</div>`;
  document.querySelector('#sheet .flow-scroll').scrollTop = 0;
}
function selectRecipe(id) {
  if (browsing.d !== guideDate()) return toast('日期已变化，请重新选餐');
  if (!browsing.shop) return acceptSwap(id);
  const prop = near.proposal;
  prop.r = browsing.recipes[id];
  prop.ai = false;
  prop.price =
    savedOffers().find((x) => placeId(x.v) === placeId(prop.v) && x.recipe === prop.r.name)?.cost || '';
  drawVenue();
}
function formatDistance(v) {
  return Number.isFinite(v.meters)
    ? v.meters < 1000
      ? '约 ' + Math.max(10, Math.round(v.meters / 10) * 10) + ' 米'
      : '约 ' + round(v.meters / 1000, 1) + ' 公里'
    : '';
}
function route(v) {
  if (!v) return;
  if (!bridge) return toast('请在安卓版中打开高德地图');
  bridge.routeToDining(JSON.stringify({ name: v.name, lat: v.lat, lon: v.lon, system: v.system, id: v.id }));
}
function routeBtn(v, action) {
  const located =
    Number.isFinite(v?.lat) &&
    Math.abs(v.lat) <= 90 &&
    Number.isFinite(v?.lon) &&
    Math.abs(v.lon) <= 180 &&
    (v.lat !== 0 || v.lon !== 0);
  return button(ic('near_me') + (located ? '高德导航' : '高德搜店'), action, 'goShop');
}
function venueFit(v) {
  const meal = near.s === 1 || near.s === 2;
  let grade = 2;
  if (v.meters <= 1000) grade++;
  if (v.meters <= 500) grade += 0.5;
  const price = v.cost || v.avg;
  if (price) grade += price <= mealPrefs().budget ? 1 : -1;
  if (meal && /咖啡|茶社|甜品|奶茶|coffee|dessert/i.test(v.kind + v.name)) grade -= 1;
  if (near.mode === 'delivery' && v.delivery === 'yes') grade += 0.5;
  return Math.min(5, Math.max(1, grade));
}
function scoreTag(v) {
  const score = v.rating || venueFit(v);
  return `<span class="starScore">${ic('star')} ${Number(score).toFixed(1)}<small>${v.rating ? '商户评分' : '推荐度'}</small></span>`;
}
const placeId = (v) =>
  v.id ? `${v.system || 'manual'}|${v.id}` : [v.name, v.address || '', v.lat || '', v.lon || ''].join('|');
function compareKey() {
  return near.d + '_' + near.s + '_' + near.mode;
}
function savedOffers() {
  return state.shopOffers?.[compareKey()] || [];
}
function saveOffers(list) {
  if (!state.shopOffers) state.shopOffers = {};
  for (const k of Object.keys(state.shopOffers)) if (k.slice(0, 10) < today()) delete state.shopOffers[k];
  const key = compareKey();
  if (list.length) state.shopOffers[key] = list;
  else delete state.shopOffers[key];
  return save();
}
function snapshotVenue(v) {
  const { id, name, kind, meters, delivery, avg, rating, address, system, lon, lat } = v;
  return { id, name, kind, meters, delivery, avg, rating, address, system, lon, lat };
}
function saveOffer(v, r, cost) {
  const keep = savedOffers().filter((x) => !(placeId(x.v) === placeId(v) && x.recipe === r.name));
  if (keep.length >= 8) {
    toast('最多对比 8 份，先移除一份');
    return false;
  }
  const next = [{ v: snapshotVenue(v), recipe: r.name, cost }, ...keep];
  if (!saveOffers(next)) return false;
  near.ai = null;
  return true;
}
function offerRecipe(row) {
  return guideCandidates(state.guide, near.s, true).find((r) => r.name === row.recipe);
}
function removeOffer(i) {
  const list = savedOffers().slice();
  list.splice(i, 1);
  if (!saveOffers(list)) return;
  if (!list.length) nearPage();
  else showCompare();
}
function reopenOffer(i) {
  const row = savedOffers()[i],
    r = offerRecipe(row);
  if (!r) return toast('这道餐已不符合当前饮食偏好，请移除');
  near.proposal = { v: { ...row.v, cost: row.cost }, r, ai: false, price: row.cost || '', back: 'compare' };
  drawVenue();
}
function showCompare() {
  const list = savedOffers(),
    limit = mealPrefs().budget;
  const prices = list.filter((x) => x.cost > 0).map((x) => x.cost),
    low = Math.min(...prices),
    high = Math.max(...prices);
  const summary =
    prices.length >= 2 ? `最低 ¥${low} · 相差 ¥${round(high - low, 2)}` : `已填 ${prices.length} 份价格`;
  fullSheet(
    '餐费对比',
    `<div class="compareIntro"><small>${shortDay(near.d)} · ${slots[near.s]} · ${diningModes[near.mode]}　预算 ¥${limit}</small><h2>${summary}</h2><span>${near.mode === 'delivery' ? '按含包装和配送的总价比较' : '按每份餐食总价比较'}，人均价不参与计算。</span></div>` +
      list
        .map((row, i) => ({ row, i }))
        .sort((a, b) => (a.row.cost || Infinity) - (b.row.cost || Infinity))
        .map(({ row: x, i }) => {
          const r = offerRecipe(x),
            m = r && recipeMeal(r, near.d, near.s);
          const gap =
            x.cost === low && prices.length > 1
              ? '最低价'
              : x.cost > low
                ? '贵 ¥' + round(x.cost - low, 2)
                : '';
          return `<div class="compareItem">${button(plate(x.recipe, true) + `<span class="grow"><b>${esc(x.recipe)}</b><small>${esc(x.v.name)}${formatDistance(x.v) ? ' · ' + formatDistance(x.v) : ''}</small><small>${m ? '约 ' + m.kcal + ' 千卡' : '偏好已变化'}</small></span>` + ic('chevron_right'), `reopenOffer(${i})`, 'compareOpen')}<div class="priceMeta"><b class="${x.cost > limit ? 'over' : ''}">${x.cost ? '¥' + x.cost : '待填价格'}</b><span>${x.cost > limit ? '超预算 ¥' + round(x.cost - limit, 2) : gap}</span>${button('移除', `removeOffer(${i})`, 'link')}</div></div>`;
        })
        .join('') +
      `<div class="mapFootnote">点开一份餐可以改价、导航或采用</div>`,
    'compareMeals',
    { footer: button('继续选店', 'nearPage()', 'secondary wide') }
  );
}
function nearRank() {
  const limit = mealPrefs().budget,
    offers = savedOffers(),
    map = new Map();
  for (const v of [...near.manual, ...near.places]) {
    if (near.mode === 'delivery' && v.delivery === 'no') continue;
    const quote = offers.find((x) => placeId(x.v) === placeId(v) && offerRecipe(x));
    if (!map.has(placeId(v)))
      map.set(placeId(v), { ...v, cost: quote?.cost || v.cost || 0, recipe: quote?.recipe });
  }
  const q = simpleName(near.query || '');
  const shops = [...map.values()].filter(
    (v) => !q || simpleName(v.name + (v.kind || '') + (v.address || '')).includes(q)
  );
  const available = shops.filter(
    (v) => near.filter !== 'budget' || ((v.cost || v.avg) > 0 && (v.cost || v.avg) <= limit)
  );
  const fee = (v) => v.cost || v.avg || Infinity;
  return available.sort((a, b) => {
    if (near.filter === 'distance') return (a.meters ?? Infinity) - (b.meters ?? Infinity);
    if (near.filter === 'budget' || near.filter === 'cost') return fee(a) - fee(b);
    return (
      venueFit(b) - venueFit(a) ||
      (b.rating || 0) - (a.rating || 0) ||
      (a.meters ?? Infinity) - (b.meters ?? Infinity)
    );
  });
}
function shopRecipe(v) {
  const p = state.guide,
    { s, d, mode } = near;
  const all = [...new Set([...diningChoices(p, d, s, mode), ...guideCandidates(p, s, true)])];
  const saved = all.find((r) => r.name === v.recipe);
  if (saved) return saved;
  const meal = s === 1 || s === 2,
    tag = v.name + v.kind;
  const preferred = /粥|早餐|早点/.test(tag)
    ? /粥|小笼包/
    : /面馆|面家|拉面|粉店|面庄/.test(tag)
      ? /面|米粉/
      : /素食|素斋/.test(tag)
        ? /豆腐|毛豆/
        : /咖啡|茶社|面包|coffee/i.test(tag)
          ? /三明治|奶|吐司|沙拉/
          : /虾|海鲜|鱼/.test(tag)
            ? /虾|鱼/
            : meal
              ? /饭|鸡肉|盖饭/
              : /玉米|包|燕麦|豆浆/;
  const fit = all.filter((x) => preferred.test(x.name));
  if (!fit.length) return all[0];
  const hash = Array.from(v.name).reduce((n, c) => n + c.codePointAt(0), 0) % fit.length;
  return fit[hash];
}
function priceText(v) {
  return v.cost ? '本餐 ¥' + v.cost : v.avg ? '人均约 ¥' + v.avg : '价格待核实';
}
function nearPage() {
  const n = near;
  if (!n) return;
  const labels = {};
  [0, 1, 2, 3].forEach((s) => {
    if (canPlanSlot(s)) labels[s] = slots[s];
  });
  const place = diningDemo
    ? state.weatherPlace?.name || '示例地点'
    : n.origin
      ? (n.origin.name || '当前位置') + ' · 精度约 ' + Math.max(1, Math.round(n.origin.accuracy)) + ' 米'
      : '使用精确位置';
  const filters = choiceStrip(
    { smart: '推荐', distance: '离我近', cost: '价格低', budget: '预算内' },
    n.filter || 'smart',
    (k) => `near.filter='${k}';nearPage()`
  );
  const top =
    `<div class="locHead">${button(ic('location_on') + `<span>${esc(place)}</span>` + ic('my_location'), 'locateDining()', 'placeTitle')}${button(ic('refresh') + ' 刷新', 'locateDining()', 'link')}</div>` +
    `<div class="mealTabs">${choiceStrip(labels, String(n.s), (k) => `setNearSlot(${k},'${n.mode}')`)}</div>
 <div class="prefHeading">${choiceStrip({ out: '堂食', delivery: '外卖' }, n.mode, (k) => `setNearSlot(${n.s},'${k}')`)}${button('¥' + mealPrefs().budget + ' / 餐 ' + ic('expand_more'), 'editEatLimit()', 'budgetBtn')}</div>
 <div class="menuFind">${ic('search')}<input id="shopQ" aria-label="搜索门店" type="search" value="${esc(n.query || '')}" placeholder="搜店名、类型或街道" oninput="near.query=this.value;drawShops()" ${n.busy ? 'disabled' : ''}></div>
 <div class="hScroll marketFilters">${filters}</div>`;
  const status = n.busy || n.problem || n.status || '';
  const banner = n.ai
    ? `<div class="smartPick">${plate(n.ai.r, true)}<span class="grow"><small>${diningDemo ? '模拟 AI 推荐' : 'AI 推荐'}</small><b>${esc(n.ai.r.name)}</b><small>${esc(n.ai.v.name)}</small></span>${button('查看', 'openAiChoice()', 'link')}</div>`
    : '';
  fullSheet(
    '附近用餐',
    top +
      banner +
      (status
        ? n.permissionError
          ? positionHelp(status)
          : `<p class="note" role="status">${esc(status)}</p>`
        : '') +
      `<div id="shopList"></div><div class="mapFootnote">${diningDemo ? '本页使用示例门店和价格。' : ''}价格和配送请向商家确认。</div>` +
      `<div class="marketOptions">${button(ic('add') + ' 手动加店', 'enterVenue()', 'link')}${button('推荐与地图说明', 'shopHelp()', 'link')}</div>`,
    'nearDining',
    { footer: '<div class="shopFooter" id="shopFooter"></div>' }
  );
  drawShops();
}
function drawShops() {
  const n = near,
    shops = nearRank();
  n.shown = shops;
  const count = savedOffers().length;
  const combo = count ? button(ic('compare_arrows') + ' 对比 ' + count, 'showCompare()', 'secondary') : '';
  $('shopFooter').innerHTML = n.busy
    ? button('停止等待', 'stopNearby()', 'secondary wide')
    : combo +
      (shops.length
        ? button(ic('auto_awesome') + ' AI 搭配', 'askDiningAi()', 'primary')
        : button(ic('place') + ' 查附近门店', 'searchNearby()', 'primary'));
  const empty = n.busy
    ? ''
    : n.places.length || n.manual.length
      ? `<div class="noDish">${n.filter === 'budget' ? '预算内暂无已知价格的门店，可在「推荐」里补价格。' : '没有匹配的店，换个关键词试试。'}</div>`
      : `<div class="emptyShop">${plate('鸡肉饭')}<b>看看附近有什么好吃的</b><span>用精确位置查店，或手动添加备选。</span></div>`;
  $('shopList').innerHTML =
    shops
      .map((v, i) => {
        const r = shopRecipe(v);
        return `<article class="shopCard">${button(
          shopPhoto(v, r) +
            `<span class="grow"><b>${esc(v.name)}</b>
  <span class="vSpecs">${scoreTag(v)}<span>${esc(v.kind)}</span></span>
  <span class="vSpecs"><strong>${priceText(v)}</strong><small>${formatDistance(v)}</small></span></span>`,
          `venuePage(${i})`,
          'shopMain'
        )}
  <div class="shopOps">${button('看搭配', `venuePage(${i})`, 'link')}${button(ic('add') + ' 对比', `venuePage(${i},'price')`, 'link')}${routeBtn(v, `route(near.shown[${i}])`)}</div></article>`;
      })
      .join('') || empty;
}
function stopNearby() {
  if (locationContext === 'nearDining') dropPositionRequest();
  near.busy = '';
  near.id = ++nearId;
  nearPage();
}
function editEatLimit() {
  if (near.busy) return;
  sheet(
    '每餐外食预算',
    priceEditor('eatLimit', mealPrefs().budget, true) + button('更新预算', 'saveEatLimit()', 'primary wide'),
    'eatLimit'
  );
}
function saveEatLimit() {
  const v = readCost('eatLimit');
  if (!Number.isInteger(v) || v < 1 || v > 999) return toast('请填写 1 到 999 的整数');
  state.dining = { ...mealPrefs(), budget: v };
  if (!save()) return;
  near.ai = null;
  render();
  nearPage();
}
function shopHelp() {
  if (near.busy) return;
  sheet(
    '推荐与地图说明',
    `<p>推荐度按距离、餐次、价格和配送信息估算，最高 5 星。商户评分只在地图有评分时展示。显示的是直线距离，步行路线以导航为准。</p><p>人均价仅作参考，标有「示意」的是餐品配图。已加对比的报价按日期、餐次和堂食或外卖分别保存。</p>` +
      (diningDemo
        ? ''
        : `<p>查店使用手机精确位置。点「高德导航」可查看到店步行路线。没有坐标时，可在高德地图里搜店名。</p>${button('地图来源与设置', 'mapSettings()', 'secondary wide')}${button('© OpenStreetMap contributors · Photon', 'bridge.diningMap(0)', 'link wide')}`),
    'shopHelp'
  );
}
function priceEditor(id, cost, budget = false) {
  const values = budget ? [15, 20, 25, 30, 40, 50] : [10, 15, 20, 25, 30, 35];
  return `<div class="priceEditor"><div class="priceChoices">${values.map((v) => `<button type="button" aria-pressed="${Number(cost) === v}" onclick="setOfferPrice('${id}',${v})">¥${v}</button>`).join('')}</div>
 <div class="priceInput"><strong>¥</strong><input aria-label="${budget ? '每餐预算' : '本餐总价'}" id="${id}" inputmode="decimal" type="number" min="0.01" max="9999" step="0.01" placeholder="自填金额" value="${esc(cost || '')}" oninput="syncPrice(this)">${budget ? '' : `<span id="calcCost">${priceHint(cost)}</span>`}</div></div>`;
}
function priceHint(value) {
  if (!value) return '待核价';
  const diff = round(value - mealPrefs().budget, 2);
  return diff > 0 ? '超预算 ¥' + diff : diff < 0 ? '余 ¥' + -diff : '刚好达标';
}
function setOfferPrice(id, n) {
  $(id).value = n;
  syncPrice($(id));
}
function syncPrice(el) {
  el.closest('.priceEditor')
    .querySelectorAll('.priceChoices button')
    .forEach((b) => b.setAttribute('aria-pressed', Number(b.textContent.slice(1)) === Number(el.value)));
  if ($('calcCost')) $('calcCost').textContent = priceHint(Number(el.value));
  if (el.id === 'venueTotal') near.proposal.price = el.value;
}
function venuePage(i, focus) {
  const v = near.shown[i];
  if (!v || near.busy) return;
  near.proposal = { v, r: shopRecipe(v), ai: false, price: v.cost || '' };
  drawVenue();
  if (focus === 'price') document.querySelector('.priceEditor').scrollIntoView({ block: 'center' });
}
function openAiChoice() {
  const { v, r } = near.ai;
  near.proposal = { v, r, ai: true, price: v.recipe && v.recipe !== r.name ? '' : v.cost || '' };
  drawVenue();
}
function drawVenue() {
  const {
    s,
    d,
    mode,
    proposal: { v, r, price, ai },
  } = near;
  const m = recipeMeal(r, d, s),
    delivery = mode === 'delivery';
  const notes = [
    formatDistance(v),
    v.address,
    delivery ? (v.delivery === 'yes' ? '标有配送' : '配送待核实') : '',
  ].filter(Boolean);
  const info = `<div class="shopIdentity">${v.photo ? shopPhoto(v, r) : ''}<div class="grow"><b>${esc(v.name)}</b><div class="vSpecs">${scoreTag(v)}<small>${v.avg ? '人均约 ¥' + v.avg : esc(v.kind)}</small></div><small>${esc(notes.join(' · '))}</small></div>${routeBtn(v, 'route(near.proposal.v)')}</div>`;
  const menu = `<div class="plateHero">${plate(r, true)}<div><small>${ai ? 'AI 推荐' : '点餐参考'} · ${slots[s]}</small><b>${esc(r.name)}</b><span>约 ${m.kcal} 千卡</span>${button(ic('swap_horiz') + ' 换搭配', `swapMode(${s},'${mode}',true)`, 'link')}</div></div>
 <details class="foodFacts"><summary>查看搭配和分量</summary>${m.items.map((x) => `<div class="moneyLine">${esc(x.name)}<b>${x.g} g</b></div>`).join('')}<p class="note">${esc(servingGuide(m, mode))}</p></details>`;
  const choices =
    `<div class="quoteHeader"><b>${delivery ? '含打包配送总价' : '这份餐多少钱'}</b><span>预算 ¥${mealPrefs().budget}</span></div>` +
    priceEditor('venueTotal', price) +
    `<div class="saveQuote">${button(ic('compare_arrows') + ' 加入对比', 'useVenue(false)', 'secondary')}${button('采用这份搭配', 'useVenue(true)', 'primary')}</div>
 <div class="mapFootnote">搭配仅供参考，价格和配送请向商家确认。</div>`;
  fullSheet(shortDay(d) + ' · ' + diningModes[mode], info + menu + choices, 'dineVenue', {
    footer: d === today() ? button(ic('edit') + ' 记录实际购买的餐品', 'actualAtShop()', 'primary wide') : '',
  });
}
function useVenue(apply) {
  const n = near,
    { v, r, ai } = n.proposal,
    cost = readCost('venueTotal');
  if (cost === null) return;
  if (n.d !== guideDate() || !canPlanSlot(n.s)) return toast('餐次已变化，请重新选择');
  if (!apply) {
    if (saveOffer(v, r, cost)) showCompare();
    return;
  }
  swapSlot = n.s;
  swapOptions = [
    {
      name: r.name,
      venue: v.name,
      store: snapshotVenue(v),
      mode: n.mode,
      scene: diningModes[n.mode],
      avg: v.avg || 0,
      ai,
      cost,
    },
  ];
  acceptSwap(0);
}
function actualAtShop() {
  const cost = readCost('venueTotal');
  if (cost === null) return;
  if (near.d !== today()) return toast('当天才能记入实际餐食');
  actualBasket(near.s, near.proposal.v.name, cost);
}
function actualFromPlan(s) {
  const pick = givenPick(state.guide, guideDate(), s);
  actualBasket(s, pick?.venue || '', pick?.cost || 0);
}
let pendingOrder = null;
function actualBasket(s, name, cost) {
  if (guideDate() !== today()) {
    openDietAt(guideDate());
    toast('请选择原日期的实际餐次补记');
    return;
  }
  day = today();
  pendingOrder = { s, name, cost };
  if (!reserveMealEditor()) return;
  beginActualOrder();
}
function beginActualOrder() {
  const { s, name, cost } = pendingOrder;
  mealBatch = {
    day: today(),
    slot: s,
    time: clock(),
    path: '',
    rows: [],
    quote: cost,
    order: { name, cost: '' },
  };
  basketSearch();
}
function orderFields(b) {
  if (!b.order) return '';
  return `<div class="orderFields"><header class="orderHeader"><small>实际购买 · ${slots[b.slot]}</small>${b.quote ? button('填入报价 ¥' + esc(b.quote), 'copyOfferPrice()', 'link') : ''}</header><div><input aria-label="购买门店" placeholder="店名（可选）" maxlength="90" value="${esc(b.order.name)}" oninput="mealBatch.order.name=this.value" onchange="persistBasket()"><label>¥ <input id="paidAmount" aria-label="实际付款" placeholder="实付金额" type="number" inputmode="decimal" min="0" max="9999" step="0.01" value="${esc(b.order.cost)}" oninput="mealBatch.order.cost=this.value" onchange="persistBasket()"></label></div></div>`;
}
function copyOfferPrice() {
  const b = mealBatch;
  if (!b?.order || !b.quote) return;
  $('paidAmount').value = b.order.cost = String(b.quote);
  persistBasket();
}
function orderNotes(list) {
  const seen = new Set();
  return list
    .map((m) => {
      if (!m.order || seen.has(m.mealGroup)) return '';
      seen.add(m.mealGroup);
      return `<div class="orderLine"><b>${esc(m.order.name || '实际购买')}</b><span>${m.order.cost !== '' ? '实付 ¥' + esc(m.order.cost) : ''}</span></div>`;
    })
    .join('');
}
