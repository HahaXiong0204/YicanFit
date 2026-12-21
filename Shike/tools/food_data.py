"""Build the bundled offline food table from the USDA SR Legacy April 2018 CSV archive."""
import csv, io, zipfile, sys, json
from pathlib import Path
z = zipfile.ZipFile(sys.argv[1])
def rows(filename):
    key = next(k for k in z.namelist() if k.endswith('/'+filename))
    return csv.DictReader(io.TextIOWrapper(z.open(key),encoding='utf8'))
foods = {r['fdc_id']:r['description'] for r in rows('food.csv')}
nutr = {}
for r in rows('food_nutrient.csv'):
    if r['nutrient_id'] in ('1008','1003','1005','1004') and r['amount']:
        nutr.setdefault(r['fdc_id'],{})[r['nutrient_id']] = float(r['amount'])
items=[]
def add(name, prefix, portion):
    matches = [i for i,d in foods.items() if d.lower().startswith(prefix) and len(nutr.get(i,{}))==4]
    if matches:
        i=matches[0]; items.append([name,*[nutr[i][n] for n in ('1008','1003','1005','1004')],portion,foods[i],i])
    else: print('No match:',prefix)
for line in """白米饭|rice, white, medium-grain, cooked, unenriched|150
水煮鸡蛋|egg, whole, cooked, hard-boiled|50
鸡胸肉|chicken, broilers or fryers, breast, meat only, cooked, roasted|100
西兰花|broccoli, cooked, boiled, drained, without salt|100
香蕉|bananas, raw|118
苹果|apples, raw, with skin|180
纯牛奶|milk, whole, 3.25% milkfat, with added vitamin d|250
原味酸奶|yogurt, plain, whole milk|150
糙米饭|rice, brown, long-grain, cooked|150
燕麦片（干）|cereals, oats, regular and quick, not fortified, dry|40
熟燕麦粥|cereals, oats, regular and quick, not fortified, cooked with water|200
全麦面包|bread, whole-wheat, commercially prepared|35
白面包|bread, white, commercially prepared|30
番茄|tomatoes, red, ripe, raw, year round average|120
黄瓜|cucumber, with peel, raw|100
生菜|lettuce, green leaf, raw|75
胡萝卜|carrots, raw|80
嫩豆腐|tofu, soft, prepared|120
北豆腐|tofu, raw, firm, prepared with calcium sulfate|120
毛豆|edamame, frozen, prepared|100
玉米|corn, sweet, yellow, cooked, boiled, drained, without salt|100
红薯|sweet potato, cooked, baked in skin, flesh, without salt|130
土豆|potatoes, boiled, cooked in skin, flesh, without salt|150
意大利面|spaghetti, cooked, unenriched, without added salt|150
三文鱼|fish, salmon, atlantic, farmed, cooked, dry heat|100
虾仁|crustaceans, shrimp, mixed species, cooked, moist heat|100
金枪鱼|fish, tuna, light, canned in water, drained solids|100
花生|peanuts, all types, raw|20
杏仁|nuts, almonds|20
核桃|nuts, walnuts, english|20
橙子|oranges, raw, all commercial varieties|130
梨|pears, raw|170
草莓|strawberries, raw|100
蓝莓|blueberries, raw|80
西瓜|watermelon, raw|200
葡萄|grapes, red or green|100
牛油果|avocados, raw, all commercial varieties|80
芒果|mangos, raw|150
猕猴桃|kiwifruit, green, raw|90
菠菜|spinach, raw|80
花菜|cauliflower, raw|100
香菇|mushrooms, shiitake, cooked, without salt|80
黑咖啡|beverages, coffee, brewed, prepared with tap water|240
绿茶|beverages, tea, green, brewed, regular|240
蜂蜜|honey|10
橄榄油|oil, olive, salad or cooking|5
切达奶酪|cheese, cheddar|25
炒鸡蛋|egg, whole, cooked, scrambled|100
煎蛋|egg, whole, cooked, fried|50
荞麦面|noodles, japanese, soba, cooked|150
米粉|rice noodles, cooked|150
豆芽|mung beans, mature seeds, sprouted, raw|100
油桃|nectarines, raw|140
黄油|butter, salted|5
菠萝|pineapple, raw, all varieties|120""".splitlines():
    a,b,c=line.split('|');add(a,b,int(c))
# Common prepared dishes vary by recipe. Separate approximate reference values from USDA entries.
for row in """蛋炒饭|174|5.3|25.4|5.4|220|fried rice,chahan,egg fried rice
番茄炒蛋|93|5|4|6|150|tomato and egg,stir-fried tomato and scrambled eggs
饺子|205|8|26|8|180|jiaozi,dumpling,mandu,gyoza
小笼包|220|9|25|9|120|xiaolongbao,baozi
馒头|223|7|47|1|80|mantou
杂粮粥|60|2|12|0.5|240|congee,rice porridge,teochew porridge
牛肉面|117|6|16|3.2|400|beef noodle soup,beef noodles,lamian
煎饼果子|207|7|25|8.5|250|jianbing,jianbing guozi
宫保鸡丁|165|13|6|10|150|kung pao chicken
麻婆豆腐|109|7|4|7|180|mapo tofu
番茄意面|124|4|21|2.7|220|spaghetti with tomato sauce,spaghetti
蔬菜沙拉（无酱）|26|1.4|4|0.3|150|green salad,salad,garden salad
三明治|225|10|24|10|140|sandwich,club sandwich
肉包|233|9|31|8|100|meat bun,steamed bun
豆浆（无糖）|32|3|1.3|1.8|250|soy milk,soymilk
酸辣汤|42|2.5|4|1.7|250|hot and sour soup
馄饨汤|73|4|9|2.3|300|wonton,wonton soup
寿司|145|5|27|2|150|sushi,nigiri,makizushi
咖喱鸡饭|145|6|20|4.5|320|chicken curry,curry rice,hainanese curry rice
汉堡|255|12|25|12|150|hamburger,cheeseburger
披萨（参考做法）|245|10|32|9|120|pizza,pizza margherita,margherita pizza
奶茶|62|1.2|10|2|350|milk tea,bubble tea
海南鸡饭|167|9|19|6|320|hainanese chicken rice
烤鸭|281|19|2|22|100|peking duck,roast duck
春卷|215|5|25|10|60|spring roll,egg roll
炸酱面|146|6|23|3.4|280|zhajiangmian
扬州炒饭|174|6|25|5.4|220|yangzhou fried rice
炒面|170|5.5|24|5.6|200|chow mein,stir fried noodles
牛肉青菜盖饭|150|8|19|4.7|300|beef rice bowl
鱼香茄子|120|2|12|7|150|fried eggplant
蔬菜汤|32|1.4|5|0.8|250|vegetable soup
橙汁|45|0.7|10|0.2|200|orange juice""".splitlines():
    n,k,p,c,f,g,s=row.split('|');items.append([n,float(k),float(p),float(c),float(f),int(g),s,'estimate'])
for i,d in foods.items():
    v=nutr.get(i,{})
    if len(v)==4:items.append([d,*[v[n] for n in ('1008','1003','1005','1004')],100,d,i])
# Append additional Chinese references to keep indices from older diaries stable.
for name,fdc in [('烤牛排','171209'),('烤猪排','167827'),('烤牛肉','168674'),('荷兰豆','170418'),('四季豆','169141'),('烤羊腿','172487')]:
    items.append([name,*[nutr[fdc][n] for n in ('1008','1003','1005','1004')],100,foods[fdc],fdc])
out=Path(__file__).resolve().parents[1]/'app/src/main/assets/foods.js'
out.write_text("const FOODS="+json.dumps(items,ensure_ascii=False,separators=(',',':'))+";",encoding='utf8')
print("Bundled",len(items),"food references")

