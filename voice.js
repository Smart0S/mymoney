/* Understands plain Russian phrases about money, on the phone, without internet.
   Voice.parse(text, ctx) -> { ops, rest }
   ctx: { today, main, wallets, savings, credits: [{ id, names, c, v }], budgets: [{ id, names }], bills: [{ id, names, a, c, w, cr }], past: { name: budget }, lastOut, lastIn }
   op: { k: out|in|move|pay|set|debt, a, c, ta, w, to, cr, n, b, d, r, guess, say } */
const Voice = (() => {
  const low = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[’`]/g, "'");
  const LAT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'u', я: 'a', і: 'i', ї: 'i', є: 'e', ґ: 'g' };
  const lat = (s) => [...low(s)].map((x) => LAT[x] ?? x).join('').replace(/ck|c(?!h)/g, 'k').replace(/y/g, 'i').replace(/(.)\1/g, '$1');
  // The same word in another form or alphabet: Монобанк, монобанка, Monobank
  const same = (a, b) => {
    a = lat(a).replace(/^storm$/, 'strom'); b = lat(b).replace(/^storm$/, 'strom'); if (a === b) return true;
    let n = 0; while (n < a.length && a[n] === b[n]) n++;
    const s = Math.min(a.length, b.length), l = Math.max(a.length, b.length);
    return n >= 3 && n >= s - 2 && l - n <= 4 && (s > 3 || n === s);
  };
  const ONE = { ноль: 0, один: 1, одна: 1, одно: 1, одну: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10, одиннадцать: 11, двенадцать: 12, тринадцать: 13, четырнадцать: 14, пятнадцать: 15, шестнадцать: 16, семнадцать: 17, восемнадцать: 18, девятнадцать: 19, двадцать: 20, тридцать: 30, сорок: 40, пятьдесят: 50, шестьдесят: 60, семьдесят: 70, восемьдесят: 80, девяносто: 90, сто: 100, двести: 200, триста: 300, четыреста: 400, пятьсот: 500, шестьсот: 600, семьсот: 700, восемьсот: 800, девятьсот: 900, полтора: 1.5, полторы: 1.5, полтинник: 50, сотня: 100, сотню: 100, сотку: 100 };
  const MON = ['январ', 'феврал', 'март', 'апрел', 'ма[йя]', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'];
  const DAY = [/^воскресень/, /^понедельник/, /^вторник/, /^сред[ауы]$/, /^четверг/, /^пятниц/, /^суббот/];
  const curOf = (w) => /^(евро|евр|eur|euro|euros|€)$/.test(w) ? 'EUR' : /^(гривн[а-я]*|гривен|гривень|грн|uah|₴)$/.test(w) ? 'UAH' : /^(доллар(а|ы|ов|ам)?|бакс(а|ы|ов)?|usd|\$)$/.test(w) ? 'USD' : null;
  // What a word says about an account
  const idea = (w) =>
    /^(евро|евров.*|euro?s?)$/.test(w) ? 'EUR' : /^(грив.*|грн|hryvnia|uah|украинск.*|укр)$/.test(w) ? 'UAH' : /^(доллар.*|бакс.*|usd|dollars?)$/.test(w) ? 'USD' :
    /^(п[еэа]й ?пал.*|paypal|палк[аиуе]|палкой)$/.test(w) ? 'paypal' : /^(нал|налич.*|налик.*|к[еэ]ш.*|cash)$/.test(w) ? 'cash' :
    /^(сбереж.*|накоп.*|копилк.*|отложенн.*|заначк.*|saved|savings?)$/.test(w) ? 'save' : /^(кредитк.*|кредитн.*|кредит(а|у|е|ом|ы)?|credit)$/.test(w) ? 'credit' :
    /^(карт(а|у|ы|е|ой|очк.*)|card)$/.test(w) ? 'card' : /^(сч[её]т(а|у|е|ом)?|bank|банк(а|у|е|овск.*)?|account)$/.test(w) ? 'acc' : null;
  const VERB = [
    ['debt', /^(долж(ен|на)|задолж.*)$/], ['pay', /^(погас.*|погаш.*)$/],
    ['in', /^(получ(ил|ила|или|аю|ена|ено)|приш(ел|ла|ло|ли)|зачисл.*|начисл.*|заработ.*|упал[аио]?|поступил.*|вернул(и|ось|ись)|дал[аи]|прислал[аи]?|скинули|перевели|подарили|занял[а]?|заплатили|капнул.*)$/],
    ['move', /^(перев(ел|ела|ожу|ести|еди)|перекину.*|переслал.*|обменял.*|поменял.*|разменял.*|конверт.*|снял[а]?|положил.*|вне(с|сла)|отложил.*|отклад.*|пополн.*|закинул.*|перене(с|сла))$/],
    ['send', /^(скинул[а]?|отправил[а]?|дал|вернул[а]?|одолжил[а]?|отдал[а]?|подарил[а]?)$/],
    ['out', /^(купи(л|ла|ли)|покупал.*|покупаю|накупил.*|потратил.*|трат(ил|ила|ила|ился)|заплати(л|ла)|плати(л|ла)|оплати(л|ла|ли)|оплачив.*|списал.*|уш(ел|ла|ло|ли)|стоил.*|взял[аи]?|заказа(л|ла|ли)|потрачен.*|проел.*|съел.*|поел.*|пообедал.*|заправил.*|скупил.*)$/]
  ];
  const NOUN = [['debt', /^(долг.*)$/], ['set', /^(остал(ось|ся|ись)|остат(ок|ка|ки)|баланс.*|лежит|лежат|есть|имеется)$/], ['in', /^(доход.*|приход|зарплат.*|пенси.*|пособи.*|возврат.*|джобцентр.*)$/], ['out', /^(расход.*|платеж(а|и|ом)?|трат[аыу]|покупк.*|оплата|списание)$/], ['move', /^(перевод.*|обмен)$/]];
  const find = (L, w) => L.find(([, re]) => re.test(w))?.[0];
  const FILL = new Set('поехал поехала ездил ездила съездил съездила сходил сходила пошел пошла зашел зашла был была я мне мой моя мое мои моей моего моем моем мою свой свою своей своего своем у меня нас ну вот типа короче там тут это эта этот эту было была был были сейчас теперь уже еще также тоже просто где-то примерно около всего сумма сумму сумме деньги денег денежку равно ровно итого будет стало стал надо можешь можно запиши запишите добавь добавил добавила внеси пожалуйста значит так да ага ок окей как бы примерно евро гривен гривны долларов общем общий купюрами себе туда оттуда'.split(' '));
  const PREP = { с: 'from', со: 'from', из: 'from', через: 'via', на: 'to', в: 'to', во: 'to', к: 'to', по: 'by', у: 'by', от: 'who', для: 'x', за: 'x', до: 'x', под: 'x' };
  const JOIN = new Set(['и', 'а', 'потом', 'затем', 'еще', 'также', 'плюс', 'но', 'дальше', 'далее']);
  const UNIT = /^(штук.*|шт|пач.*|кг|кило.*|литр.*|бутыл.*|раз[а]?|банк[иа]|порци.*|билет.*|человек.*|грамм.*|метр.*|мес|месяц.*)$/;
  const KNOWN = [ // what a purchase is about, and how a budget for it may be called
    ['food', /^(еда|еду|еды|едой|food|продукт.*|питани.*|кафе|ресторан.*|groceries)$/, /^(ед[аыуе]|едой|продукт.*|хлеб.*|молок.*|сыр.*|мяс[оа]|куриц.*|рыб[аыу]|овощ.*|фрукт.*|яблок.*|банан.*|картошк.*|картофел.*|вод[аыу]|сок[аи]?|чай|чая|кофе.*|пицц.*|бургер.*|шаурм.*|шаверм.*|кебаб.*|донер.*|дёнер.*|суши|роллы|обед.*|ужин.*|завтрак.*|перекус.*|сладк.*|шоколад.*|морожен.*|магазин.*|супермаркет.*|кафе|ресторан.*|столов.*|макдональдс.*|макдак.*|мак|kfc|кфс|бк|булочк.*|булк.*|яйц[ао]|рис[а]?|макарон.*|lidl|лидл.*|aldi|алди.*|альди.*|rewe|реве|рев[еэ]|edeka|эдек.*|netto|нетто|penny|пенни|kaufland|кауфланд.*|атб|сильпо)$/],
    ['transport', /^(транспорт.*|transport|проезд.*|машин.*|дорог.*|авто)$/, /^(бензин.*|топлив.*|дизел.*|заправ.*|такси|uber|убер.*|bolt|болт|билет.*|поезд.*|автобус.*|трамва.*|метро|проезд.*|парков.*|самокат.*|db|flixbus|мойк.*)$/],
    ['home', /^(дом.*|home|жиль.*|квартир.*|быт.*)$/, /^(аренд.*|квартир.*|коммунал.*|электрич.*|свет|газ|отоплен.*|мебел.*|икеа|ikea|посуд.*|порошок|порошка|уборк.*|ремонт.*|интернет.*)$/],
    ['fun', /^(развлечени.*|fun|отдых.*|досуг.*)$/, /^(кино.*|игр[аыу]?|бар[а]?|клуб.*|пив[оа]|алкогол.*|вин[оа]|steam|стим.*|концерт.*|боулинг.*|кальян.*|сигарет.*|развлечени.*)$/],
    ['subs', /^(подписк.*|subscriptions?)$/, /^(подписк.*|netflix|нетфликс.*|spotify|спотифай.*|icloud|айклауд.*|youtube|ютуб.*|chatgpt|claude|клод|apple|эпл)$/],
    ['health', /^(здоров.*|health|медицин.*|аптек.*|лекарств.*)$/, /^(аптек.*|лекарств.*|таблет.*|врач.*|стоматолог.*|витамин.*|rossmann|россман.*|dm|дм)$/],
    ['clothes', /^(одежд.*|cloth.*|вещи)$/, /^(одежд.*|обув.*|кроссов.*|футболк.*|штан.*|джинс.*|куртк.*|носк.*|zara|зар[аеу]|h&m)$/]
  ];
  const SHOP = [[/^лидл/, 'Lidl'], [/^ал(ь)?ди/, 'Aldi'], [/^рев[еэ]$/, 'Rewe'], [/^эдек/, 'Edeka'], [/^нетто$/, 'Netto'], [/^пенни$/, 'Penny'], [/^кауфланд/, 'Kaufland'], [/^россман/, 'Rossmann'], [/^амазон/, 'Amazon'], [/^нетфликс/, 'Netflix'], [/^спотифа/, 'Spotify'], [/^икее|^икеа/, 'IKEA'], [/^еду$|^еды$/, 'еда'], [/^воду$|^воды$/, 'вода'], [/^пиццу$|^пиццы$/, 'пицца'], [/^аренду$/, 'аренда'], [/^квартиру$/, 'квартира'], [/^магазине$/, 'магазин'], [/^кафе$/, 'кафе'], [/^продуктами$|^продуктов$/, 'продукты'], [/^аптеке$|^аптеку$/, 'аптека'], [/^подписку$/, 'подписка'], [/^заправке$|^заправку$/, 'заправка']];

  const dayAdd = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const p2 = (n) => String(n).padStart(2, '0');

  /* ---- words, numbers with their currency, dates ---- */
  const tokens = (text, now) => {
    const src = text.replace(/[\u00a0\u202f]/g, ' ').replace(/(\d)[ '](?=\d{3}(?!\d))/g, '$1').replace(/(^|[^\d.,])(\d{1,3})[.,](\d{3})(?![\d.,]*\d)/g, '$1$2$3').replace(/([€$₴])(?=\d)/g, ' $1 ').replace(/отложенн[а-я]+\s+(?=плат[её]ж)/gi, '').replace(/пей пал/gi, 'пейпал').replace(/pay pal/gi, 'paypal');
    let T = (src.match(/\d+(?:[.,]\d{1,2}(?!\d))?|[€$₴]|[a-zа-яё]\d(?![\dа-яёa-z])|[a-zа-яёіїєґ][a-zа-яёіїєґ'’&-]*|[.,;!?\n:%]/gi) || []).map((s) => /^\d/.test(s) ? { t: 'n', v: +s.replace(',', '.'), o: s } : /^[.,;!?\n:%]$/.test(s) ? { t: s === '%' ? 'pc' : 'p', o: s } : { t: 'w', w: low(s), o: s });
    // numbers said in words, and thousands
    let R = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i], prev = R.at(-1);
      const k = x.t === 'w' && (/^(тысяч.*|тыс|тыщ.*|косар.*|к)$/.test(x.w) ? 1000 : /^(миллион.*|млн)$/.test(x.w) ? 1e6 : 0);
      if (k && (prev?.t === 'n' || x.w !== 'к')) { if (prev?.t === 'n') { prev.v *= k; prev.big = k; prev.word = 1; } else R.push({ t: 'n', v: k, big: k, word: 1, o: x.o }); continue; }
      const one = x.t === 'w' && Object.hasOwn(ONE, x.w) ? ONE[x.w] : null;
      if (one !== null || x.t === 'n') {
        const v = one ?? x.v, size = v >= 100 ? 1000 : v >= 20 && v % 10 === 0 ? 100 : v >= 10 ? 100 : 10;
        if (prev?.t === 'n' && prev.word && !prev.shut && v > 0 && (prev.big ? v < prev.big && prev.v % prev.big === 0 : prev.v % (v >= 10 ? 100 : 10) === 0 && prev.v >= (v >= 10 ? 100 : 20)) && v < size * 1) { prev.v += v; if (prev.big) prev.big = v >= 100 ? 100 : v >= 20 ? 10 : 1; continue; }
        R.push({ t: 'n', v, o: x.o, word: one !== null }); continue;
      }
      R.push({ ...x });
    }
    // dates
    T = []; const day = (v) => { while (v > now) v = dayAdd(v, 0) === v && v > dayAdd(now, 60) ? (+v.slice(0, 4) - 1) + v.slice(4) : now; return v; };
    for (let i = 0; i < R.length; i++) {
      const x = R[i], y = R[i + 1], z = R[i + 2];
      if (x.t === 'w' && /^(сегодня|вчера|позавчера)$/.test(x.w)) { T.push({ t: 'd', v: dayAdd(now, { сегодня: 0, вчера: -1, позавчера: -2 }[x.w]) }); continue; }
      if (x.t === 'n' && x.v >= 1 && x.v <= 31 && x.v % 1 === 0) {
        const ord = y?.t === 'w' && /^(го|е|ое|ого|числа)$/.test(y.w), m = ord ? z : y, mi = m?.t === 'w' ? MON.findIndex((r) => new RegExp('^' + r).test(m.w)) : -1;
        if (mi >= 0) { let v = now.slice(0, 4) + '-' + p2(mi + 1) + '-' + p2(x.v); if (v > dayAdd(now, 60)) v = (+now.slice(0, 4) - 1) + v.slice(4); T.push({ t: 'd', v: v > now ? now : v }); i += ord ? 2 : 1; continue; }
        if (ord) { let v = now.slice(0, 8) + p2(x.v); if (v > now) { const e = dayAdd(now.slice(0, 8) + '01', -1); v = e.slice(0, 8) + p2(Math.min(x.v, +e.slice(8))); } T.push({ t: 'd', v }); i += z?.w === 'числа' ? 2 : 1; continue; }
        if (y?.t === 'w' && /^(день|дня|дней)$/.test(y.w) && z?.w === 'назад') { T.push({ t: 'd', v: dayAdd(now, -x.v) }); i += 2; continue; }
        if (y?.t === 'w' && /^(час|часа|часов|утра|вечера|ночи)$/.test(y.w)) { i++; if (/^в$/.test(T.at(-1)?.w)) T.pop(); continue; }
      }
      if (x.t === 'w' && /^неделю$/.test(x.w) && y?.w === 'назад') { T.push({ t: 'd', v: dayAdd(now, -7) }); i++; continue; }
      const wd = x.t === 'w' ? DAY.findIndex((r) => r.test(x.w)) : -1;
      if (wd >= 0 && T.at(-1)?.t === 'w' && /^(в|во|прошл.*|эту|этот)$/.test(T.at(-1).w)) { while (/^(в|во|прошл.*|эту|этот)$/.test(T.at(-1)?.w || '')) T.pop(); T.push({ t: 'd', v: dayAdd(now, -((new Date(now + 'T12:00:00Z').getUTCDay() - wd + 7) % 7)) }); continue; }
      T.push(x);
    }
    // amounts with their currency
    R = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i], y = T[i + 1];
      if (x.t === 'n') {
        if (y?.t === 'pc') { i++; continue; }
        if (y?.t === 'w' && UNIT.test(y.w)) { R.push({ t: 'w', w: String(x.v), o: x.o, q: 1 }); continue; }
        const sign = R.at(-1), before = sign?.t === 'w' && /^[€$₴]$/.test(sign.w) ? curOf(R.pop().w) : null, c = before || (y?.t === 'w' && curOf(y.w)); let v = x.v;
        if (c && !before) {
          i++; const n = T[i + 1], u = T[i + 2], cent = u?.t === 'w' && /^(цент.*|копе.*)$/.test(u.w);
          if (n?.t === 'n' && n.v < 100 && n.v % 1 === 0 && v % 1 === 0 && (cent || String(n.o).length === 2 && !(u?.t === 'w' && (curOf(u.w) || !PREP[u.w])))) { v += n.v / 100; i += cent ? 2 : 1; }
        }
        if (!c && y?.t === 'n' && y.v >= 10 && y.v < 100 && y.v % 1 === 0 && v % 1 === 0 && v < 1000) { v += y.v / 100; i++; const k = T[i + 1]; R.push({ t: 'a', v: Math.round(v * 100) / 100, c: k?.t === 'w' ? curOf(k.w) : null, o: x.o }); if (k?.t === 'w' && curOf(k.w)) i++; continue; } // «четыре пятьдесят»
        R.push({ t: 'a', v: Math.round(v * 100) / 100, c, o: x.o }); continue;
      }
      R.push(x);
    }
    return R.filter((x) => x.t !== 'pc' && !(x.t === 'w' && /^[€$₴]$/.test(x.w)));
  };

  // Different words for the same regular payment
  const SAME = [/^(квартир.*|аренд.*|жиль.*|съем.*|rent|miete|wohnung|flat|apartment|дом|home)$/, /^(электр.*|свет|st(r?o|or)m|штром.*|electric.*|энерги.*|power)$/, /^(связь|связи|мобильн.*|телефон.*|сим.*|phone|mobile|handy|sim|тариф.*)$/, /^(интернет.*|internet|wifi|вайфай.*|wlan)$/, /^(проездн.*|deutschland.*|дойчланд.*|дойчленд.*|ticket|dt|дт|тикет.*|билет.*|транспорт.*|проезд.*|transport)$/, /^(обслужив.*|комисси.*|счет[а]?|банк.*|bank|account|fee|konto)$/, /^(кредит.*|credit)$/, /^(apple|эпл.*|music|мьюзик)$/, /^(ед[аыуе]|едой|food|продукт.*)$/, /^(развлеч.*|fun|отдых)$/, /^(подписк.*|subscriptions)$/];
  const long = (y) => y.length > 2 || /^(dt|дт|[oо]2)$/.test(y), nameBits = (n) => low(n).split(/[^a-zа-яіїєґ0-9]+/).filter(long);
  // How well words, and the amount if it was said, fit a regular payment
  const fits = (b, ws, a) => {
    const own = b.names.some((n) => nameBits(n).some((y) => ws.some((w) => same(w, y)))), alike = own || b.names.some((n) => nameBits(n).some((y) => ws.some((w) => SAME.some((g) => g.test(w) && g.test(y)))));
    if (!alike) return 0;
    const whole = own && b.names.some((n) => nameBits(n.replace(/\(.*\)/, '')).every((y) => ws.some((w) => same(w, y)))), off = a > 0 && b.a > 0 ? Math.abs(a - b.a) / b.a : null;
    return (own ? 10 : 5) + (whole ? 3 : 0) + (off === null ? 0 : off < .011 ? 6 : off > .25 ? whole ? -2 : -14 : 0);
  };
  const billFor = (ws, list, a) => list.map((b) => [fits(b, ws, a), b]).filter((x) => x[0] > 0).sort((x, y) => y[0] - x[0])[0]?.[1] || null;
  // «Уже оплачено: квартира, электричество» only ticks the regular payments, no money is taken
  const PAID = /(^|[^а-я])(уже\s+(все\s+)?(оплачен|оплатил|заплачен|заплатил|уплачен|уплатил|погашен|погасил)[а-я]*|(оплачен|уплачен)[оы]\s+(ранее|раньше)|^\s*(оплачен|уплачен)[оы]\s*:)/;
  // «Регулярные платежи, уже оплачены: связь 15 евро» also adds what is not on the list yet
  const LIST = /регулярн[а-я]*\s+плат[а-яё]+|ежемесячн[а-я]*\s+плат[а-яё]+|кажд[а-я]+\s+месяц/;
  const NODATE = /без\s+(даты|числа|срока)/i;
  const settled = (text, ctx) => {
    const ops = [], rest = [], done = ctx.done || []; let skipped = false;
    for (const line of text.replace(/\.(?=\s|$)/g, '\n').split(/[!?;\n]+/)) {
      const l = low(line || ''), m = l.match(PAID), reg = LIST.test(l); if (!m && !reg) { if (l.trim()) rest.push(line.trim()); continue; }
      const colon = l.indexOf(':'), head = colon >= 0 ? l.slice(0, colon) : l, strong = reg || colon >= 0, paid = !!m || /(^|[^а-я])(оплачен|уплачен)/.test(head) && !/не\s*(оплачен|уплачен)/.test(head);
      let body = colon >= 0 ? line.slice(colon + 1) : line;
      if (colon < 0) { if (m) body = body.slice(0, m.index) + ' ' + body.slice(m.index + m[0].length); body = body.replace(/(добавь|запиши|внеси)\s+/i, '').replace(new RegExp(LIST.source, 'i'), ' '); }
      const got = [], free = ctx.bills.filter((b) => !ops.some((o) => o.r === b.id)), left = () => free.filter((b) => !got.some((g) => g.b === b));
      if (m && /(^|\s)все(\s|$|:)/.test(' ' + m[0] + ' ' + low(body)) && !/[а-я]{4}/.test(low(body).replace(/(^|\s)(все|регулярн[а-я]*|платеж[а-я]*)(?=\s|$|[.,])/g, ' '))) free.forEach((b) => got.push({ b }));
      else for (const raw of body.split(/,(?!\d)|\s(?:и|а также|еще|ещё|плюс)\s/i)) {
        const note = raw.match(/\(([^)]*)\)/)?.[1]?.trim() || '', free = NODATE.test(raw), x = raw.replace(/\([^)]*\)/, ' ').replace(NODATE, ' ');
        const t = x.replace(/числ[оу]/gi, 'числа').replace(/кажд[а-я]+/gi, ' '), day = tokens(t, ctx.today).find((y) => y.t === 'd'), o = read('оплатил ' + t, { ...ctx, bills: [] }).ops[0];
        const ws = low(t).split(/[^a-zа-яіїєґ0-9]+/).filter((w) => long(w) && !/^\d/.test(w) && !curOf(w) && !/^(евро|доллар.*|гривн.*|гривен|карт.*|числа|для|это|еще|этот|месяц|январ.*|за)$/.test(w)); if (!ws.length) continue;
        const num = low(t).match(/(?:^|\s)(\d{1,2})(?:\s*-?\s*(?:го|ого|е|ое))?\s*числа/); const a = o?.a ?? null, n = (o?.k === 'out' && o.n || ws[0][0].toUpperCase() + ws.join(' ').slice(1)) + (note ? ' (' + note + ')' : ''), b = billFor(ws, left(), a), old = !b && billFor(ws, done.filter((y) => !got.some((g) => g.old === y)), a);
        if (o?.k === 'pay' && !b && !old) { skipped = true; continue; } // a credit is not a regular payment, its debt is changed by paying it off
        const whole = !b && !old && a > 0 && got.find((g) => { const y = g.b || g.old; return y && fits(y, ws) > 0 && Math.abs(y.a - g.a - a) < .05 * y.a; }); // one payment on the list covers both
        if (whole) { whole.a += a; continue; }
        got.push({ b, n, a, c: o?.c, w: o?.k === 'out' ? o.w : null, guess: o?.guess, day: free ? 0 : num ? +num[1] : day ? +day.v.slice(8) : 1, dated: !!(free || num || day), bud: o?.b || '', old, note, cr: o?.k === 'pay' });
      }
      if (!got.length && skipped) continue;
      if (!got.length || !strong && a_sum(got) && !got.some((g) => g.b || g.old)) { rest.push(line.trim()); continue; }
      const said = got.find((g) => g.w && !g.guess); got.forEach((g) => { if (g.guess && said) { g.w = said.w; g.guess = false; } });
      for (const g of got) {
        const o = { k: 'paid', r: g.b?.id || null, d: ctx.today, say: line.trim(), paid, old: !!g.old, n: g.b ? g.b.names[0] : g.old ? g.old.names[0] : g.n, a: g.b ? g.b.a : g.a, c: g.b ? g.b.c : g.c };
        if (!g.b && !g.old) Object.assign(o, { add: strong && g.a > 0, w: g.w, day: g.day, b: g.bud, guess: g.guess, cr: g.cr });
        if (g.b && !paid) o.old = true; // it is on the list already, nothing to do
        const on = g.b || g.old; // what was said about it now: another amount, account or a note
        if (on && strong) {
          const up = { ...(g.a > 0 && (Math.abs(g.a - on.a) > .004 || g.c !== on.c && on.c) ? { a: g.a, c: g.c } : {}), ...(g.w && !g.guess && on.w && g.w !== on.w ? { w: g.w } : {}), ...(g.dated && on.d !== undefined && g.day !== (on.d || 0) ? { d: g.day } : {}), ...(g.note && !on.names.includes(g.n) ? { n: g.n } : {}) };
          if (g.old?.pre && !paid && /не\s*(оплачен|уплачен)/.test(head)) o.untick = true;
          if (o.untick || Object.keys(up).length) { o.up = up; o.r = on.id; if (up.a) { o.a = up.a; o.c = up.c; } }
        }
        ops.push(o);
      }
    }
    return { ops, rest: rest.join('. ') };
  };
  const a_sum = (got) => got.some((g) => g.a > 0);

  /* ---- orders: change, rename, delete, add ---- */
  const KIND = [['r', /^(регулярн[а-я]*|ежемесячн[а-я]*|платеж[а-я]*|подписк[а-я]*)$/], ['w', /^(счет[а]?|карт[ауы]|кошел[а-я]+|сбережени[а-я]*)$/], ['k', /^(кредит[а]?|кредитк[ауи])$/], ['b', /^(бюджет[а]?|категори[а-я]*|лимит[а]?)$/], ['g', /^цел[ьи]$/], ['rm', /^напомин[а-я]*$/], ['wi', /^желани[а-я]*$/], ['tx', /^(запис[а-я]*|расход[а]?|трат[ауы]|покупк[ауи]|доход[а]?|операци[а-я]*|перевод[а]?)$/]];
  const WORDS = /^(на|с|со|в|во|до|для|по|и|его|ее|мой|мою|мое|теперь|будет|стал[ао]?|сделай|поставь|дат[ауы]|число|числа|сумм[ауы]|сумма|названи[ея]|оплат[аы]?|процент[а-я]*|названием|под|это|уже|пожалуйста|месяц[а]?|нов[а-я]{2}|равн[а-я]*)$/;
  const order = (line, ctx) => {
    const l = low(line).trim(), T = ctx.things || [], out = [];
    // «Последний раз курил сегодня, пил 28 декабря»: a mark in bad habits
    if (/^(последний раз\s+)?(я\s+)?(последний раз\s+)?(покурил|курил|выкурил|пил|выпил)(?=\s|,|$)/.test(l)) {
      const got = [];
      for (const x of l.split(/,(?!\d)|\s(?:и|а)\s/)) {
        const h = /(^|\s)(покурил|курил|выкурил)/.test(x) ? 'cig' : /(^|\s)(пил|выпил)/.test(x) ? 'beer' : null, rest = x.replace(/(^|\s)(последний раз|покурил|курил|выкурил|выпил|пил|тоже|я|сегодня|вчера|позавчера|сигарет[а-я]*|алкоголь|пив[оа]|банк[ауи]|бокал[а]?|вин[оа]|виски|за|на|одн[ау]|один)(?=\s|$)/g, ' ').replace(/(^|\s)(последний раз|покурил|курил|выкурил|выпил|пил|тоже|я|сегодня|вчера|позавчера|сигарет[а-я]*|алкоголь|пив[оа]|банк[ауи]|бокал[а]?|вин[оа]|виски|за|на|одн[ау]|один)(?=\s|$)/g, ' ');
        const t = tokens(x, ctx.today), d = t.find((y) => y.t === 'd')?.v || ctx.today, a = t.find((y) => y.t === 'a');
        if (!h || /[а-яa-z]{3}/.test(rest.replace(/\d+\s+[а-я]+|евро/g, ' '))) return null;
        got.push({ k: 'edit', act: 'add', t: 'hb', h, n: h === 'cig' ? 'Сигареты' : 'Алкоголь', patch: { a: a?.v || 0, date: d }, d, say: line.trim() });
      }
      return got;
    }
    const m = l.match(/^(удали|удалить|убери|убрать|сотри|переименуй|назови|измени|изменить|поменяй|исправь|перенеси|поставь|обнови|установи|добавь|создай|заведи|новый|новая|новое|дат[аы]|лимит|бюджет|курс|основная валюта|откладыва[а-я]+|дни зарплаты|зарплата приходит|цена)(?=\s|:|$)/), now = !m && (/\sтеперь\s/.test(l) || NODATE.test(l) && !LIST.test(l) && !PAID.test(l));
    if (!m && !now) return null;
    const v = m?.[1] || 'измени', body = line.trim().slice(m ? m[0].length : 0).replace(/^[\s:]+/, '');
    const toks = (x) => tokens(x.replace(/числ[оу]/gi, 'числа'), ctx.today), sum = (x) => { const q = low(x).replace(/\d{1,2}(\s*-?\s*(го|ого|е|ое))?\s*числ[аоу]/g, ' '); return toks(q).filter((y) => y.t === 'a').at(-1) || null; }, dayOf = (x) => +(low(x).match(/(?:^|\s)(\d{1,2})(?:\s*-?\s*(?:го|ого|е|ое))?\s*числ[аоу]/)?.[1] || 0) || null;
    const split = (x) => low(x).split(/[^a-zа-яіїєґ0-9]+/).filter(Boolean), typeOf = (x) => { for (const w of split(x).slice(0, 3)) { const k = KIND.find(([, re]) => re.test(w)); if (k) return k[0]; } return null; };
    const core = (x) => split(x).filter((w) => long(w) && !/^\d/.test(w) && !curOf(w) && !WORDS.test(w) && !KIND.some(([, re]) => re.test(w)));
    const seek = (x, type, soft) => {
      let ws = core(x); if (!ws.length && type === 'w') ws = split(x).filter((w) => idea(w)); if (!ws.length) return type ? (T.filter((y) => y.t === type).length === 1 && type !== 'tx' ? T.find((y) => y.t === type) : null) : null;
      let best = null, top = 0;
      for (const y of T) {
        if (type && y.t !== type) continue;
        const ps = y.names.flatMap(nameBits), hit = ws.filter((w) => ps.some((p) => same(p, w))).length, like = ws.filter((w) => ps.some((p) => SAME.some((g) => g.test(w) && g.test(p)) || idea(w) && idea(w) === idea(p))).length;
        const q = (hit * 10 + (hit ? 0 : like * 5)) / ws.length + (hit && ps.length <= hit ? 2 : 0) - (y.t === 'tx' && !type ? 1.5 : 0) + (y.t === 'r' ? .5 : 0);
        if (q > top && (hit || like) && (soft || (hit || like) >= Math.ceil(ws.length / 2))) { top = q; best = y; }
      }
      return best;
    };
    const nice = (x) => { x = x.replace(/[€$₴]/g, ' ').replace(/\d+(?:[.,]\d+)?\s*(евро|гривен|гривны|гривна|грн|доллар[а-я]*|бакс[а-я]*|eur|usd|uah)(?=\s|$|[,)])/gi, ' ').replace(/\d{1,2}(\s*-?\s*(го|ого|е|ое))?\s*числ[аоу]/gi, ' ').replace(/(^|\s)(кажд[а-я]+|на сумму|в гривнах|в долларах|в евро)(?=\s|$)/gi, ' ').replace(/(^|\s)\d+(?:[.,]\d+)?(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(на|под названием|с названием|про)\s+/i, '').replace(/\s+(на|с|в|до)$/i, ''); return x ? x[0].toUpperCase() + x.slice(1, 60) : ''; };
    const push = (o) => out.push({ k: 'edit', say: line.trim(), d: ctx.today, ...o }), miss = (x) => out.push({ k: 'edit', act: 'none', n: x.trim(), d: ctx.today });
    const numbers = (x) => (x.match(/\d+(?:[.,]\d+)?/g) || []).map((y) => +y.replace(',', '.'));

    if (/знач[а-я]+\s+валют/.test(l)) { push({ act: 'set', t: 'cfg', n: 'Главный экран', patch: { hs: /^(удали|удалить|убери|убрать|сотри)$/.test(v) ? 1 : null } }); return out; }
    if (/главн[а-я]+\s+экран/.test(l)) { const c = split(l).map((w) => /^(гривн|грн|доллар|евро)/.test(w) ? idea(w) : null).find(Boolean); if (c) { push({ act: 'set', t: 'cfg', n: 'Главный экран', patch: { hc: c } }); return out; } }
    if (/^(удали|удалить|убери|убрать|сотри)$/.test(v)) {
      if (/^(мой\s+)?лимит(\s+на\s+месяц)?$/.test(low(body))) { push({ act: 'set', t: 'cfg', n: 'Лимит на месяц', patch: { lv: 0 } }); return out; }
      if (/последн/.test(low(body))) { const t = T.filter((y) => y.t === 'tx').sort((a, b) => b.at - a.at)[0]; t ? push({ act: 'del', t: 'tx', id: t.id, n: t.names[0] }) : miss(body); return out; }
      const type = typeOf(body); for (const x of body.split(/,|\s(?:и)\s/)) { const y = seek(x, type); y ? push({ act: 'del', t: y.t, id: y.id, n: y.names[0] }) : miss(x); }
      return out;
    }
    if (/^(переименуй|назови)$/.test(v)) {
      const q = body.match(/^(.+?)\s+(?:в|на|как)\s+(.+)$/i), y = q && seek(q[1], typeOf(q[1])); y ? push({ act: 'set', t: y.t, id: y.id, n: y.names[0], patch: { n: q[2].trim().slice(0, 60) } }) : miss(body); return out;
    }
    const all = low(line);
    if (v === 'курс' || /^(измени|поставь|обнови|установи)$/.test(v) && /^курс/.test(low(body))) {
      const c = /доллар|\$/.test(all) ? 'USD' : 'UAH', q = numbers(all).filter((y) => y > 0 && y !== 1); q.length ? push({ act: 'set', t: 'cfg', n: c === 'USD' ? 'Долларов за 1 евро' : 'Гривен за 1 евро', patch: { rt: { [c]: q[0] } } }) : miss(line); return out;
    }
    if (v === 'цена') { const k = /сигарет|кур/.test(all) ? 'cig' : /алкогол|бокал|виски|вин[оа]|пив|напит/.test(all) ? 'beer' : null, q = sum(body); if (k && q) { push({ act: 'set', t: 'cfg', n: k === 'cig' ? 'Сигарета' : 'Бокал', patch: { hp: { [k]: q.v } } }); return out; } }
    if (/основн[а-я]+ валют/.test(all)) { const c = split(all).map((w) => curOf(w) || (/^(гривн|доллар|евро)/.test(w) ? idea(w) : null)).find(Boolean); c ? push({ act: 'set', t: 'cfg', n: 'Основная валюта', patch: { mc: c } }) : miss(line); return out; }
    if (/откладыва/.test(all) && numbers(all).length) { push({ act: 'set', t: 'cfg', n: 'Откладывать с дохода, %', patch: { sf: Math.min(100, numbers(all)[0]) } }); return out; }
    if (/дни зарплаты|зарплата приходит/.test(all)) { const q = numbers(all).filter((y) => y >= 1 && y <= 31 && y % 1 === 0); q.length ? push({ act: 'set', t: 'cfg', n: 'Дни зарплаты', patch: { pd: q } }) : miss(line); return out; }
    if (/(^|\s)(лимит|бюджет)/.test(all) && /(на|в)\s+(кажд[а-я]+\s+)?месяц/.test(all) && !core(all.replace(/лимит|бюджет|каждый/g, ' ')).filter((w) => w !== v).length) { const a = sum(body); a ? push({ act: 'set', t: 'cfg', n: 'Лимит на месяц', patch: { lv: a.v }, c: a.c }) : miss(line); return out; }
    if (/^(добавь|создай|заведи|новый|новая|новое)$/.test(v)) {
      const type = typeOf(body); if (!type || type === 'tx' || type === 'r') return null;
      let rest = body; for (let i = 0; i < 2; i++) { const w = rest.match(/^[^\s:]+[\s:]*/)?.[0] || ''; if (KIND.some(([, re]) => re.test(low(w).replace(/[\s:]+$/, ''))) || /^(нов[а-я]{2}|накопительн[а-я]+)[\s:]*$/i.test(w)) rest = rest.slice(w.length); }
      const a = sum(rest), n = nice(rest), c = a?.c || split(rest).map((w) => /^(гривн|грн|доллар|евро)/.test(w) ? idea(w) : null).find(Boolean) || (type === 'k' ? 'UAH' : 'EUR');
      if (!n || (type === 'g' || type === 'wi') && !a) { miss(line); return out; }
      push({ act: 'add', t: type, n, c, patch: type === 'w' ? { s: a?.v || 0, c, sv: /сбережен|накопит/.test(low(body)) ? 1 : 0 } : type === 'k' ? { t: a?.v || 0, c } : type === 'b' ? { l: a?.v || 0 } : type === 'g' ? { t: a.v, c } : type === 'wi' ? { a: a.v } : { d: dayOf(rest) || 1 } }); return out;
    }
    // change: «O2 теперь 40 евро», «перенеси O2 на 15 число», «даты: Home 1 числа, Strom 3 числа», «бюджет на еду 200 евро»
    const type = v === 'бюджет' || v === 'лимит' ? 'b' : /^дат/.test(v) ? 'r' : typeOf(body);
    for (const x of body.replace(/^(регулярн[а-я]*\s+)?(оплат[а-я]*|платеж[а-я]*|платёж[а-я]*)\s*:/i, '').split(/,(?!\d)|;/)) {
      if (!x.trim()) continue;
      const day = NODATE.test(x) ? 0 : dayOf(x), a = sum(x), way = low(x).match(/\s(?:с|со|из)\s+(.+?)(?=\s\d|$)/), last = /последн/.test(low(x)), w = way && ctx.pickAcc(way[1]);
      const name = x.replace(way && w ? way[0].trim() : '\u0000', ' ').replace(NODATE, ' '), y = last ? T.filter((q) => q.t === 'tx').sort((p, q) => q.at - p.at)[0] : seek(name, type);
      if (!y) { if (type === 'b' && a && core(name).length) { push({ act: 'add', t: 'b', n: nice(name), patch: { l: a.v } }); continue; } miss(x); continue; }
      const patch = {}; if (a && y.t !== 'rm') patch.a = a.v; if (day !== null && (y.t === 'r' || y.t === 'rm' && day)) patch.d = day; if (w && (y.t === 'r' || y.t === 'tx')) patch.w = w; if (y.t === 'tx') { const q = toks(x).find((z) => z.t === 'd'); if (q) patch.date = q.v; }
      Object.keys(patch).length ? push({ act: 'set', t: y.t, id: y.id, n: y.names[0], patch, c: a?.c || null }) : miss(x);
    }
    return out.length ? out : null;
  };

  const parse = (text, ctx) => {
    const edits = [], stay = [];
    const accs = [...ctx.wallets, ...ctx.savings, ...ctx.credits]; ctx = { ...ctx, pickAcc: (x) => { const o = read('оплатил хлеб 1 с ' + x, { ...ctx, bills: [] }).ops[0]; return o && !o.guess && accs.some((a) => a.id === o.w) ? o.w : null; } };
    for (const line of text.replace(/\.(?=\s|$)/g, '\n').split(/[!?;\n]+/)) { if (!line.trim()) continue; const e = order(line, ctx); if (e) edits.push(...e); else stay.push(line.trim()); }
    const r = records(stay.join('. '), ctx), none = edits.filter((e) => e.act === 'none').map((e) => e.n);
    return { ops: [...r.ops, ...edits.filter((e) => e.act !== 'none')], rest: [...r.rest, ...none] };
  };
  const records = (text, ctx) => {
    const before = settled(text, ctx), r = read(before.rest, { ...ctx, bills: ctx.bills.filter((b) => !before.ops.some((o) => o.r === b.id)) });
    return { ops: [...r.ops, ...before.ops], rest: r.rest };
  };
  const read = (text, ctx) => {
    const T = tokens(text, ctx.today), accs = [...ctx.wallets.map((x) => ({ ...x, kind: 'w' })), ...ctx.savings.map((x) => ({ ...x, kind: 's' })), ...ctx.credits.map((x) => ({ ...x, kind: 'k' }))];
    accs.forEach((a) => { a.words = [...new Set(a.names.flatMap((n) => low(n).split(/[^a-zа-яіїєґ0-9]+/).filter(Boolean)))]; a.ideas = new Set(a.words.map(idea).filter(Boolean)); if (a.kind === 's') a.ideas.add('save'); if (a.kind === 'k') a.ideas.add('credit'); });
    const named = (w) => w.length > 2 && !idea(w) && accs.some((a) => a.words.some((x) => x.length > 2 && !idea(x) && same(x, w)));
    // The account a few words are about; two equally good ones count as not said
    const pick = (ws, list = accs, c = null) => {
      const I = ws.map((w) => idea(w)), has = (i) => I.includes(i); let best = null, top = 0, even = [];
      for (const a of list) {
        let s = 0;
        for (const w of ws) {
          const i = idea(w);
          if (!i) { if (a.words.some((x) => x.length > 2 && !idea(x) && same(x, w))) s += 6; }
          else if (/^[A-Z]/.test(i)) s += a.c === i ? 3 + (a.ideas.has(i) ? 1 : 0) : a.ideas.has(i) ? 2 : -4;
          else if (i === 'acc') s += .5;
          else if (i === 'card') s += a.ideas.has('card') ? 1.5 : a.ideas.has('cash') || a.ideas.has('paypal') ? -2 : .8;
          else s += a.ideas.has(i) ? 4 : -5;
        }
        if (a.kind === 's' && !has('save')) s -= 1.2; if (a.kind === 'k' && !has('credit')) s -= 1.6; if (a.ideas.has('cash') && !has('cash')) s -= .4;
        if (s > top + .01) { best = a; top = s; even = [a]; } else if (best && Math.abs(s - top) <= .01) even.push(a);
      }
      if (!best || top < .7) return null;
      if (even.length > 1) { const l = even.filter((a) => a.c === c); best = c && l.length === 1 ? l[0] : null; }
      return { a: best, tie: !best };
    };
    const verb = (x) => x.t === 'w' ? find(VERB, x.w) : null, noun = (x) => x.t === 'w' ? find(NOUN, x.w) : null;
    const amt = (s) => s.some((x) => x.t === 'a'), ACCISH = (w) => idea(w) || named(w);

    /* ---- one part for each thing that happened ---- */
    let parts = [], cur = [], sent = 0; const flush = (by) => { if (cur.length) parts.push({ T: cur, sent, by }); cur = []; };
    T.forEach((x, i) => {
      if (x.t === 'p') { flush(x.o); if (x.o !== ',' && x.o !== ':') sent++; return; }
      if (x.t === 'w' && JOIN.has(x.w)) { flush(x.w); return; }
      if (verb(x) && amt(cur) && cur.some((y) => verb(y) || noun(y))) flush('');
      cur.push(x);
    });
    flush('');
    // Paid once this month already: the next payment for the same thing still belongs to it
    const done = (ws) => { const b = ws.length ? billFor(ws, (ctx.done || []).filter((y) => y.names.some((n) => nameBits(n.replace(/\(.*\)/, '')).every((p) => ws.some((w) => same(w, p)))))) : null; return b && !b.cr ? b : null; };
    const bill = (s) => s.map((x) => x.t === 'w' && x.w.length > 2 && !idea(x.w) && !verb(x) && ctx.bills.find((b) => b.names.some((n) => low(n).split(/[^a-zа-яіїєґ0-9]+/).some((y) => y.length > 2 && same(y, x.w))))).find(Boolean);
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i], prev = out.at(-1), next = parts[i + 1], v = p.T.some(verb), side = p.T.some((x) => x.t === 'd' || x.t === 'w' && ACCISH(x.w));
      if (amt(p.T)) { out.push(p); continue; }
      if (v && bill(p.T) && !(next && next.sent === p.sent && !next.T.some(verb))) { out.push({ ...p, bill: 1 }); continue; }
      const ahead = next && (next.sent === p.sent || p.sent !== prev?.sent), back = prev && prev.sent === p.sent;
      if (back && (side && !(v && !p.T.every((x) => x.t !== 'w' || verb(x) || ACCISH(x.w) || PREP[x.w] || FILL.has(x.w))) || !ahead || next.T.some(verb) && !v)) { prev.T.push({ t: 'sep', o: p.by }, ...p.T); continue; }
      if (ahead) { next.T = [...p.T, ...(next.T.some(verb) ? [] : [{ t: 'w', w: 'и', o: 'и', j: 1 }]), ...next.T]; continue; }
      if (prev) { prev.T.push({ t: 'sep' }, ...p.T); continue; }
      out.push({ ...p, lost: 1 });
    }

    const ops = [], rest = []; let last = null, date = null;
    const only = (L, c) => { const l = L.filter((a) => a.c === c); return l.length === 1 ? l[0] : null; };
    const words = (s) => s.map((x) => x.o || (x.v ?? '')).join(' ').trim();
    const usual = (c, id) => { const w = ctx.wallets, u = w.find((x) => x.id === id); return (!c || u?.c === c ? u : null) || w.find((x) => x.c === c) || u || w[0] || null; };

    const one = (S, kind, how) => {
      const say = words(S), used = new Set(), role = {}; let vague = false;
      const op = { say, d: null, n: '', b: '' };
      const A = S.filter((x) => x.t === 'a'), D = S.find((x) => x.t === 'd'); if (D) { date = D.v; } op.d = date || ctx.today;
      if (kind === 'out' && S.some((x) => x.t === 'w' && /^кредит(а|у|ы|ов|ам)?$/.test(x.w)) && !S.some((x, i) => x.t === 'w' && /^(с|со|из)$/.test(x.w) && idea(S[i + 1]?.w || '') === 'credit')) kind = 'pay';
      // accounts after a preposition
      S.forEach((x, i) => {
        if (x.t !== 'w' || !PREP[x.w] || PREP[x.w] === 'x' || PREP[x.w] === 'who') return;
        const zone = []; let j = i + 1;
        while (j < S.length && S[j].t === 'w' && !PREP[S[j].w] && !verb(S[j]) && zone.length < 6) { if (ACCISH(S[j].w) || /^(мо[йяею].*|сво[йяею].*|основн.*|обычн.*|перв.*|втор.*)$/.test(S[j].w)) zone.push(j); else break; j++; }
        if (!zone.some((z) => ACCISH(S[z].w))) return;
        const hit = pick(zone.map((z) => S[z].w), accs, A[0]?.c); if (!hit) return;
        if (zone.length === 1 && idea(S[zone[0]].w) && /^[A-Z]/.test(idea(S[zone[0]].w)) && kind === 'out') return; // «потратил на доллары»
        zone.concat(i).forEach((z) => used.add(z)); const r = PREP[x.w]; if (hit.tie) { vague = true; role[r] ??= null; } else role[r] = hit.a;
      });
      // «оплатил картой», «наличкой», «пополнил пейпал»
      const loose = S.map((x, i) => [x, i]).filter(([x, i]) => x.t === 'w' && !used.has(i) && ACCISH(x.w) && (idea(x.w) !== 'card' || /(ой|е)$/.test(x.w)) && idea(x.w) !== 'acc' && !(kind === 'pay' && idea(x.w) === 'credit') && !(kind === 'debt' && idea(x.w) === 'credit'));
      if (loose.length && !(kind === 'out' && loose.every(([x]) => /^(евро|доллар.*|гривн.*)$/.test(x.w)))) { const hit = pick(loose.map(([x]) => x.w), accs, A[0]?.c); if (hit) { loose.forEach(([, i]) => used.add(i)); S.forEach((x, i) => { if (x.t === 'w' && idea(x.w) === 'card') used.add(i); }); if (hit.a) role.it = hit.a; else vague = true; } }
      const verbs = S.filter((x) => verb(x)).map((x) => x.w).join(' ');
      // what is left is the name
      const left = S.map((x, i) => ({ ...x, i })).filter((x) => x.t === 'w' && !used.has(x.i) && !verb(x) && !(noun(x) && !/^(покупк)/.test(x.w)) && !(FILL.has(x.w) && !x.q) && !(kind === 'pay' && idea(x.w) === 'credit'));
      const trim = (l) => { l = [...l]; while (l.length && (PREP[l[0].w] || l[0].j)) l.shift(); while (l.length && (PREP[l.at(-1).w] || l.at(-1).j)) l.pop(); return l.filter((x, i) => !(PREP[x.w] && PREP[l[i + 1]?.w])); };
      const name = trim(left), what = name.filter((x) => !PREP[x.w]);
      const main = A[0], amount = A.length > 1 && kind !== 'move' ? A.find((x) => x.c) || A.at(-1) : main;
      op.a = amount?.v ?? null; op.c = amount?.c || null;

      if (!kind) {
        const income = S.some((x) => noun(x) === 'in');
        if (income) kind = 'in'; else if (!what.length && (role.to || role.by || role.it) && !role.from) kind = how === 'in' && role.to ? 'in' : 'set';
        else if (how && !(/^(in|set|debt)$/.test(how) && what.length)) kind = how; else kind = 'out';
      }
      if (kind === 'set' && !role.to && !role.by && !role.it && !role.from && what.length) kind = 'out';
      if (kind === 'send') { if (role.to || role.it && role.from) kind = 'move'; else kind = 'out'; }
      if (kind === 'move' && S.some((x) => x.t === 'w' && x.w === 'от') && !role.from && !/^(перев|перек|обмен|помен)/.test(verbs)) kind = 'in';
      if (kind === 'in' && role.from && role.to && role.from.id !== role.to.id) kind = 'move';
      if (kind === 'debt' || kind === 'set') {
        const k = role.by || role.to || role.it || role.from || null;
        if (kind === 'debt' || k?.kind === 'k') { op.k = 'debt'; op.cr = (k?.kind === 'k' ? k : null)?.id || (ctx.credits.length === 1 ? ctx.credits[0].id : only(ctx.credits, op.c)?.id) || null; op.c ||= ctx.credits.find((x) => x.id === op.cr)?.c || null; if (kind === 'debt' && !ctx.credits.length) op.cr = null; }
        else { op.k = 'set'; op.w = k?.id || (vague ? null : (only([...ctx.wallets], op.c) || {}).id) || null; op.c ||= accs.find((x) => x.id === op.w)?.c || null; }
        return op;
      }
      if (kind === 'move') {
        let to = role.to || (role.by?.kind === 'k' || S.some((x, i) => x.w === 'по' && idea(S[i + 1]?.w || '') === 'credit') ? role.by || ctx.credits.map((k) => accs.find((a) => a.id === k.id))[0] : null) || null, from = role.from || role.via || null;
        if (role.it) { if (/пополн/.test(verbs)) { if (!to) to = role.it; else from ||= role.it; } else if (!from) from = role.it; else to ||= role.it; }
        if (/снял/.test(verbs)) { if (!from && to && !to.ideas.has('cash')) { from = to; to = null; } to ||= accs.find((a) => a.ideas.has('cash') && (!op.c || a.c === op.c)) || accs.find((a) => a.ideas.has('cash')) || null; if (!to) { op.k = 'move'; } }
        if (/отлож|отклад/.test(verbs) && !to) { const s = ctx.savings; to = only(s, op.c) || (s.length === 1 ? s[0] : null); if (!to && s.length) { vague = true; } }
        if (/обмен|помен|размен|конверт/.test(verbs) && !to && A[1]?.c) to = only(ctx.wallets, A[1].c);
        const person = what.length && !to && !/снял|отлож|отклад|обмен|помен|размен|конверт/.test(verbs);
        if (person) kind = 'out';
        else {
          to = to && accs.find((a) => a.id === to.id); from = from && accs.find((a) => a.id === from.id);
          if (to?.kind === 'k') { kind = 'pay'; role.by = to; role.from = from; }
          else {
            if (from?.kind === 'k') from = null;
            op.k = 'move'; op.to = to?.id || null;
            if (!from) { const l = ctx.wallets.filter((x) => x.id !== to?.id && (!op.c || x.c === op.c)); from = l.length === 1 ? l[0] : l.find((x) => x.id === ctx.lastOut) || l[0] || null; op.guess = l.length !== 1; }
            op.w = from?.id || null; const f = accs.find((x) => x.id === op.w), t = accs.find((x) => x.id === op.to);
            if (A[1] && f && t && f.c !== t.c && (A[1].c === t.c || !A[1].c)) op.ta = A[1].v;
            op.c ||= f?.c || null; return op;
          }
        }
      }
      if (kind === 'pay') {
        const k = [role.by, role.to, role.it].find((x) => x?.kind === 'k') || pick(S.filter((x) => x.t === 'w' && ACCISH(x.w) && idea(x.w) !== 'card').map((x) => x.w).concat('кредит'), accs.filter((a) => a.kind === 'k'))?.a;
        op.k = 'pay'; op.cr = k?.id || (ctx.credits.length === 1 ? ctx.credits[0].id : only(ctx.credits, op.c)?.id) || null;
        let from = [role.from, role.via, role.it, role.to].find((x) => x && x.kind !== 'k'); if (!from) { from = usual(op.c || ctx.credits.find((x) => x.id === op.cr)?.c, ctx.lastOut); op.guess = ctx.wallets.length > 1; }
        op.w = from?.id || null; op.c ||= ctx.credits.find((x) => x.id === op.cr)?.c || null; return op;
      }
      if (kind === 'in') {
        const to = role.to || role.it || role.via || role.by || null, all = S.map((x) => x.w || '').join(' ');
        op.k = 'in'; op.n = /зарплат|зп\b|получк|аванс/.test(all) ? 'Salary' : /джоб|job ?center|пособи/.test(all) ? 'Job center' : 'Other income';
        let t = to?.kind === 'k' ? null : to; if (!t) { t = usual(op.c, ctx.lastIn); op.guess = ctx.wallets.length > 1; }
        op.w = t?.id || null; op.c ||= t?.c || null; return op;
      }
      // a purchase
      op.k = 'out';
      const src = role.from || role.via || role.it || role.by || role.to || null, b = bill(S) || (/оплат|заплат|платил/.test(verbs) && what.length ? billFor(what.map((x) => x.w), ctx.bills) : null) || done(what.map((x) => x.w));
      if (b) { op.r = b.id; if (op.a === null) { op.a = b.a; op.c = b.c; } if (b.cr) { op.k = 'pay'; op.cr = b.cr; } }
      if (src) op.w = src.id; else if (b && !vague) op.w = b.w; else { const m = ctx.wallets.length + ctx.credits.length; const c = op.c || ctx.main, u = usual(c, ctx.lastOut), l = ctx.credits.find((x) => x.id === ctx.lastOut && x.c === c); op.w = (l || u)?.id || null; op.guess = m > 1; }
      op.c ||= src ? src.c : ctx.main;
      const shown = name.map((x) => x.j ? 'и' : SHOP.find(([re]) => re.test(x.w))?.[1] || (x.w === low(x.o) && /[A-Z]/.test(x.o) ? x.o : x.w.length > 1 && x.o !== x.o.toUpperCase() ? x.o : x.o)).join(' ').slice(0, 60);
      op.n = b ? b.names[0] : shown ? shown[0].toUpperCase() + shown.slice(1) : '';
      const mine = (x) => ctx.budgets.find((y) => y.names.some((n) => low(n).split(/\s+/).some((z) => z.length > 2 && same(z, x.w))));
      const topic = what.map((x) => KNOWN.find(([, , re]) => re.test(x.w))).find(Boolean);
      op.b = what.map(mine).find(Boolean)?.id || ctx.past[low(op.n)] || topic && ctx.budgets.find((y) => y.names.some((n) => low(n).split(/\s+/).some((z) => topic[1].test(z))))?.id || '';
      if (b) op.b = b.b || '';
      return op;
    };

    for (const p of out) {
      if (p.lost && !p.T.some(verb)) { const t = words(p.T); if (p.T.some((x) => x.t === 'd')) date = p.T.find((x) => x.t === 'd').v; else if (p.T.some((x) => x.t === 'w' && !FILL.has(x.w) && !PREP[x.w])) rest.push(t); continue; }
      const v = p.T.map(verb).find(Boolean), n = p.T.map(noun).find(Boolean); let kind = v || n || null;
      if (v === 'out' && n === 'debt') kind = 'pay'; if (v === 'move' && n === 'debt') kind = 'pay';
      // the second half of an exchange: «поменял 100 долларов, получил 4800 гривен»
      const before = ops.at(-1), am = p.T.filter((x) => x.t === 'a');
      if (kind === 'in' && before?.k === 'move' && before.ta === undefined && am.length === 1 && /обмен|помен|размен|конверт|перев/.test(low(before.say)) && !n) {
        const l = p.T.filter((x) => x.t === 'w' && ACCISH(x.w)).map((x) => x.w), t = (l.length && pick(l, accs, am[0].c)?.a) || accs.find((a) => a.id === before.to) || only(ctx.wallets, am[0].c);
        if ((am[0].c || t?.c) !== before.c) { before.ta = am[0].v; before.to = t?.id || null; continue; }
      }
      let S = p.T.filter((x) => x.t !== 'sep'), groups = [S];
      if (am.length > 1 && kind !== 'move' && kind !== 'pay' && kind !== 'debt') {
        // «2 кофе за 6 евро»: the first number is how many
        const ix = S.map((x, i) => x.t === 'a' ? i : -1).filter((i) => i >= 0), real = ix.filter((i, j) => !(!S[i].c && ix[j + 1] !== undefined && S.slice(i, ix[j + 1]).some((x) => x.w === 'за')));
        S = S.map((x, i) => x.t === 'a' && !real.includes(i) ? { t: 'w', w: String(x.v), o: x.o, q: 1 } : x); groups = [S];
        if (real.length > 1) {
          const head = S.slice(0, real[0]).some((x) => x.t === 'w' && !verb(x) && !PREP[x.w] && !FILL.has(x.w) || x.t === 'w' && ACCISH(x.w)); groups = []; let at = 0;
          real.forEach((i, j) => { const end = j === real.length - 1 ? S.length : head ? i + 1 : real[j + 1]; groups.push(S.slice(at, end)); at = end; });
        }
      }
      const made = groups.map((g) => { const r = one(g, kind || null, last); last = r.k; return r; });
      // «хлеб 2 евро, молоко 3, всё с гривневой»: the account said once is for all of them
      const said = made.find((o) => o.w && !o.guess); if (said && made.length > 1) made.forEach((o) => { if (o.guess && o.k === said.k) { o.w = said.w; o.guess = false; } });
      if (!v && !n && before && made[0].k === before.k && made[0].guess && !before.guess && (before.k === 'out' || before.k === 'in')) made.forEach((o) => { if (o.guess) { o.w = before.w; o.guess = false; } });
      if (!v && !n && said && said.k === 'out') for (let j = ops.length - 1; j >= 0 && ops[j].k === 'out' && ops[j].guess && ops[j].sent === p.sent; j--) { ops[j].w = said.w; ops[j].guess = false; }
      made.forEach((o) => { o.sent = p.sent; });
      ops.push(...made);
    }
    return { ops, rest };
  };
  return { parse };
})();
if (typeof module !== 'undefined') module.exports = Voice;
