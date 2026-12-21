'use strict';
// Append, never re-index. Hong Kong CFS, Nutrient Values of Chinese Dim Sum, Annex III (per 100 g).
// The editable 200 g reference is a UI unit, not a claimed restaurant portion.
FOODS.push(
  ['牛肉肠粉', 110, 2.8, 16, 3.5, 200, 'Steamed rice roll with beef', 'HK-CFS-17-beef'],
  ['叉烧肠粉', 140, 5.1, 18, 5.7, 200, 'Steamed rice roll with barbecued pork', 'HK-CFS-17-bbq'],
  ['鲜虾肠粉', 110, 3.9, 17, 2.2, 200, 'Steamed rice roll with shrimp', 'HK-CFS-17-shrimp'],
  ['带子肠粉', 100, 4.3, 16, 2.3, 200, 'Steamed rice roll with scallops', 'HK-CFS-17-scallop'],
  ['罗汉斋肠粉', 100, 2.1, 17, 2.8, 200, 'Steamed rice roll with vegetables', 'HK-CFS-17-veg'],
  // Midpoint of the two meat references, only as a proxy when the exact filling is unknown.
  [
    '肉肠粉',
    125,
    3.95,
    17,
    4.6,
    200,
    'Meat rice roll (estimated from two meat fillings)',
    'estimate-meat-roll',
  ]
);
for (const name of ['鲜肉肠粉', '瘦肉肠粉', '猪肉肠粉', '肉末肠粉', '肉碎肠粉', '肉馅肠粉'])
  chineseFoodAliases.set(name, '肉肠粉');
chineseFoodAliases.set('虾仁肠粉', '鲜虾肠粉');
chineseFoodAliases.set('叉燒腸粉', '叉烧肠粉');
