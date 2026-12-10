/**
 * Imkon — мини-сервер на Google Apps Script.
 * Отдаёт сайту данные из Google Таблицы и принимает заявки.
 *
 * Как установить: см. README.md, раздел «Google Таблица и Apps Script».
 * 1) Создайте Google Таблицу → Расширения → Apps Script → вставьте этот код.
 * 2) Выполните функцию setup() один раз — она создаст листы с нужными колонками.
 * 3) Развернуть → Новое развёртывание → Веб-приложение,
 *    «Запуск от имени»: я, «Доступ»: все. Скопируйте адрес в config.js (API_URL).
 */

// Листы, которые сайт может читать (всё остальное — закрыто).
var PUBLIC_SHEETS = {
  news:      ['id', 'date', 'category', 'district', 'title', 'summary', 'body', 'source', 'link', 'image', 'pinned', 'digest', 'published'],
  offers:    ['id', 'bank', 'color', 'type', 'rate', 'term_max', 'amount_max', 'features', 'link', 'published'],
  questions: ['id', 'date', 'author', 'topic', 'question', 'answer', 'answered_by', 'published'],
  clinics:   ['id', 'district', 'type', 'name', 'address', 'phone', 'hours', 'map', 'published'],
  places:    ['id', 'category', 'featured', 'name', 'kind', 'address', 'hours', 'price', 'tags', 'phone', 'map', 'photo', 'published'],
  events:    ['id', 'date', 'title', 'place', 'time', 'price', 'published'],
  // Слайдер на главной: 5 главных тем. image — ссылка на фото 1920×1080, image_mobile — 1080×1350 (необязательно)
  slides:    ['order', 'tag', 'title', 'text', 'image', 'image_mobile', 'link', 'button', 'published']
};

// Листы для входящих данных с сайта (их сайт НЕ читает).
var INBOX = {
  application: { sheet: 'inbox_applications', cols: ['sent_at', 'name', 'phone', 'district', 'topic', 'message', 'consent'] },
  question:    { sheet: 'inbox_questions',    cols: ['sent_at', 'name', 'topic', 'question'] },
  place:       { sheet: 'inbox_places',       cols: ['sent_at', 'name', 'category', 'kind', 'address', 'hours', 'phone', 'contact'] }
};

function doGet(e) {
  var name = (e && e.parameter && e.parameter.sheet) || '';
  if (name === 'rates') return json_(rates_());
  if (!PUBLIC_SHEETS[name]) return json_({ error: 'unknown sheet' });

  var cache = CacheService.getScriptCache();
  var hit = cache.get('sheet:' + name);
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);

  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) return json_([]);
  var values = sh.getDataRange().getValues();
  var head = values.shift().map(String);
  var tz = Session.getScriptTimeZone();
  var rows = values
    .filter(function (r) { return r.join('').trim() !== ''; })
    .map(function (r) {
      var o = {};
      head.forEach(function (h, i) {
        var v = r[i];
        if (v instanceof Date) v = Utilities.formatDate(v, tz, 'yyyy-MM-dd');
        o[h] = v;
      });
      return o;
    })
    // На сайт попадают только строки, где в колонке published стоит «да».
    .filter(function (o) { return String(o.published).toLowerCase() === 'да' || o.published === true; })
    .map(function (o) { delete o.published; return o; });

  var text = JSON.stringify(rows);
  cache.put('sheet:' + name, text, 300); // кэш 5 минут
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var cfg = INBOX[data.type];
    if (!cfg) return json_({ ok: false, error: 'unknown type' });

    // Простая защита от спама: не больше 30 сообщений в минуту на весь сайт.
    var cache = CacheService.getScriptCache();
    var n = Number(cache.get('rate') || 0);
    if (n > 30) return json_({ ok: false, error: 'rate limit' });
    cache.put('rate', String(n + 1), 60);

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    var sh = sheet_(cfg.sheet, cfg.cols);
    sh.appendRow(cfg.cols.map(function (c) {
      var v = String(data[c] == null ? '' : data[c]).slice(0, 1000);
      return /^[=+\-@]/.test(v) ? "'" + v : v; // защита от формул в ячейках
    }));
    lock.releaseLock();
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

/** Создаёт недостающие листы с заголовками. Можно запускать повторно — существующие данные не трогает. */
function setup() {
  Object.keys(PUBLIC_SHEETS).forEach(function (name) { sheet_(name, PUBLIC_SHEETS[name]); });
  Object.keys(INBOX).forEach(function (k) { sheet_(INBOX[k].sheet, INBOX[k].cols); });
  var sl = SpreadsheetApp.getActive().getSheetByName('slides');
  if (sl && sl.getLastRow() === 1) {
    [[1, 'Льготы', 'Пенсии и пособия в 2027 году повысят не ниже инфляции', 'Что известно о повышении выплат.', '', '', '#news/n20261210-pens', 'Читать', 'да'],
     [2, 'Здоровье', 'Медикам — помощь с ипотекой, сельским врачам — 50 млн сумов', 'Меры поддержки медиков с 2027 года.', '', '', '#news/n20261209-med', 'Читать', 'да'],
     [3, 'Важно', 'В Нукусе снег и мороз до −11°', 'Утеплите трубы, будьте осторожны на дорогах.', '', '', '#news/n20261210-snow', 'Подробнее', 'да'],
     [4, 'Экономика', 'Малый бизнес на три года освободят от проверок', 'Мораторий с 1 января 2027 года.', '', '', '#news/n20261209-check', 'Читать', 'да'],
     [5, 'Каракалпакстан', 'Под Нукусом создадут дата-парк на 600 гектаров', 'Проекты на $3 млрд и новые рабочие места.', '', '', '#news/n20261203-data', 'Читать', 'да']
    ].forEach(function (r) { sl.appendRow(r); });
  }
  var src = sheet_('sources', SOURCE_COLS);
  if (src.getLastRow() === 1) {
    // Сначала — новости о Каракалпакстане (фильтр по словам), затем полезные общие новости Узбекистана.
    STARTER_SOURCES.forEach(function (r) { src.appendRow(r); });
  }

}

/** Сбросить кэш вручную (если правки в таблице не появились на сайте). */
function clearCache() {
  CacheService.getScriptCache().removeAll(Object.keys(PUBLIC_SHEETS).map(function (n) { return 'sheet:' + n; }).concat(['rates']));
}

/** Сбрасывать кэш при каждой правке таблицы — установите триггер «При изменении» на эту функцию. */
function onEdit() { clearCache(); }

function sheet_(name, cols) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(cols);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#dcf0f1');
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}


/* =====================================================================
   ЕЖЕНЕДЕЛЬНЫЕ НОВОСТИ
   Лист «sources» — откуда собирать новости (RSS или Atom-ленты):
     name      — название источника (покажется на сайте как «Источник»)
     url       — адрес RSS-ленты
     category  — рубрика или «авто» (определится по словам в заголовке)
     district  — район или «Весь регион»
     keywords  — брать только новости, где есть эти слова (через запятую); пусто = все
     active    — «да», чтобы источник работал
   Раз в неделю collectNews() кладёт свежие новости в лист «news» как ЧЕРНОВИКИ
   (колонка published пустая). Вы проверяете их и ставите «да» — новость на сайте.
   ===================================================================== */

var SOURCE_COLS = ['name', 'url', 'category', 'district', 'keywords', 'active'];

// Адрес сайта — нужен, чтобы загрузить стартовые новости (importStarterNews).
var SITE_URL = 'https://imkan-six.vercel.app';

var KK_WORDS = 'Каракалпак, Нукус, Qoraqalpog, Nukus, Қорақалпоғ, Нукус, Мойнак, Муйнак, Кунград, Чимбай, Беруни, Турткуль, Ходжейли, Тахиаташ, Элликкала';
var STARTER_SOURCES = [
  // name, url, category, district, keywords, active
  ['Kun.uz',    'https://kun.uz/news/rss',         'авто', 'Каракалпакстан',   KK_WORDS,    'да'],
  ['Газета.uz', 'https://www.gazeta.uz/ru/rss/',   'авто', 'Каракалпакстан',   KK_WORDS,    'да'],
  ['Upl.uz',    'https://upl.uz/rss.xml',          'авто', 'Каракалпакстан',   KK_WORDS,    'да'],
  ['Газета.uz', 'https://www.gazeta.uz/ru/rss/',   'авто', 'Весь Узбекистан',  'полезное',  'да'],
  ['Kun.uz',    'https://kun.uz/news/rss',         'авто', 'Весь Узбекистан',  'полезное',  'да'],
  ['Upl.uz',    'https://upl.uz/rss.xml',          'авто', 'Весь Узбекистан',  'полезное',  'да'],
  ['UzA',       'https://uza.uz/uz/rss',           'авто', 'Весь Узбекистан',  'полезное',  'да'],
  ['Nuz.uz',    'https://nuz.uz/feed',             'авто', 'Весь Узбекистан',  'полезное',  'да']
];

// Слова для автоопределения рубрики (рус., узб., каракалп.).
var CATEGORY_WORDS = {
  'Здоровье':     ['здравоохран', 'больниц', 'поликлиник', 'врач', 'медик', 'медицин', 'вакцин', 'прививк', 'минздрав', 'лекарств', 'sog\'liq', 'shifokor', 'kasalxona', 'densawl'],
  'Льготы':       ['пособи', 'льгот', 'пенси', 'социальн выплат', 'малообеспеч', 'инвалидност', 'социальный реестр', 'материальн помощ', 'nafaqa', 'pensiya', 'imtiyoz'],
  'Махалля':      ['махалл', 'mahalla', 'хокимият', 'hokimlik', 'сход граждан'],
  'Экономика':    ['кредит', 'налог', 'предприним', 'малый бизнес', 'инвестиц', 'зарплат', 'ипотек', 'tadbirkor', 'soliq', 'kredit'],
  'Обучение':     ['школ', 'школьник', 'обучени', 'образовани', 'студент', 'абитуриент', 'университет', 'вуз', 'каникул', 'ta\'lim', 'maktab', 'talaba'],
  'Работа':       ['ваканс', 'трудоустр', 'занятост', 'безработ', 'рабочих мест', 'ярмарк вакан', 'bandlik', 'ish o\'rni'],
  'Коммунальные': ['газоснаб', 'подач газа', 'электроснаб', 'электроэнерги', 'водоснаб', 'питьев вод', 'отоплени', 'коммунальн', 'тариф', 'elektr', 'gaz ta\'minot'],
  'Безопасность': ['мошенни', 'киберпреступ', 'безопасност', 'пожар', 'гололед', 'угарн газ', 'firibgar', 'xavfsizlik'],
  'Транспорт':    ['автодорог', 'дорожн', 'транспорт', 'автобус', 'поезд', 'железн дорог', 'авиарейс', 'аэропорт', 'avtobus', 'poyezd'],
  'Культура':     ['музей', 'театр', 'фестивал', 'концерт', 'выставк', 'muzey', 'teatr', 'festival']
};

/** Собрать новости за последние 8 дней со всех активных источников в черновики. */
function collectNews() {
  var ss = SpreadsheetApp.getActive();
  var sl = SpreadsheetApp.getActive().getSheetByName('slides');
  if (sl && sl.getLastRow() === 1) {
    [[1, 'Льготы', 'Пенсии и пособия в 2027 году повысят не ниже инфляции', 'Что известно о повышении выплат.', '', '', '#news/n20261210-pens', 'Читать', 'да'],
     [2, 'Здоровье', 'Медикам — помощь с ипотекой, сельским врачам — 50 млн сумов', 'Меры поддержки медиков с 2027 года.', '', '', '#news/n20261209-med', 'Читать', 'да'],
     [3, 'Важно', 'В Нукусе снег и мороз до −11°', 'Утеплите трубы, будьте осторожны на дорогах.', '', '', '#news/n20261210-snow', 'Подробнее', 'да'],
     [4, 'Экономика', 'Малый бизнес на три года освободят от проверок', 'Мораторий с 1 января 2027 года.', '', '', '#news/n20261209-check', 'Читать', 'да'],
     [5, 'Каракалпакстан', 'Под Нукусом создадут дата-парк на 600 гектаров', 'Проекты на $3 млрд и новые рабочие места.', '', '', '#news/n20261203-data', 'Читать', 'да']
    ].forEach(function (r) { sl.appendRow(r); });
  }
  var src = sheet_('sources', SOURCE_COLS);
  var news = sheet_('news', PUBLIC_SHEETS.news);
  var head = news.getRange(1, 1, 1, news.getLastColumn()).getValues()[0].map(String);
  var linkCol = head.indexOf('link');
  var known = {};
  if (news.getLastRow() > 1 && linkCol >= 0) {
    news.getRange(2, linkCol + 1, news.getLastRow() - 1, 1).getValues().forEach(function (r) { if (r[0]) known[String(r[0])] = true; });
  }
  var since = new Date(Date.now() - 8 * 24 * 3600 * 1000);
  var added = 0, errors = [];

  src.getDataRange().getValues().slice(1).forEach(function (row) {
    var s = {}; SOURCE_COLS.forEach(function (c, i) { s[c] = row[i]; });
    if (String(s.active).toLowerCase() !== 'да' || !s.url) return;
    var words = String(s.keywords || '').split(',').map(function (w) { return w.trim().toLowerCase(); }).filter(String);
    try {
      readFeed_(String(s.url)).forEach(function (it) {
        if (!it.link || known[it.link] || (it.date && it.date < since)) return;
        var text = (it.title + ' ' + it.summary).toLowerCase();
        var useful = words.length === 1 && words[0] === 'полезное';
        // «полезное» — берём только новости, которые относятся к одной из рубрик (здоровье, льготы, налоги…)
        if (useful && !scoreCategory_(text).score) return;
        if (!useful && words.length && !words.some(function (w) { return text.indexOf(w) >= 0; })) return;
        var cat = (!s.category || String(s.category).toLowerCase() === 'авто') ? guessCategory_(text) : String(s.category);
        var rec = {
          id: 'a' + Utilities.getUuid().slice(0, 8), date: it.date || new Date(), category: cat,
          district: s.district || 'Весь регион', title: it.title.slice(0, 200),
          summary: it.summary.slice(0, 300), body: '', source: s.name, link: it.link,
          image: '', pinned: '', digest: '', published: '' // черновик
        };
        news.appendRow(head.map(function (h) { return rec[h] == null ? '' : rec[h]; }));
        known[it.link] = true; added++;
      });
    } catch (e) {
      errors.push(s.name + ': ' + e.message);
    }
  });

  clearCache();
  PropertiesService.getScriptProperties().setProperty('lastCollect', JSON.stringify({ at: new Date(), added: added, errors: errors }));
  return { added: added, errors: errors };
}

/** Понедельник: собрать новости и прислать владельцу таблицы письмо-напоминание. */
function weeklyNewsJob() {
  var res = collectNews();
  var ss = SpreadsheetApp.getActive();
  var body = 'Добрый день!\n\n' +
    'Собрано новых черновиков новостей: ' + res.added + '.\n' +
    'Откройте лист «news», проверьте новости и поставьте «да» в колонке published у тех, что публикуем.\n' +
    'Отметьте «да» в колонке digest у 3 главных новостей недели и в pinned — у срочных объявлений.\n\n' +
    (res.errors.length ? 'Не удалось прочитать источники:\n' + res.errors.join('\n') + '\n\n' : '') +
    'Таблица: ' + ss.getUrl();
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Imkon: новости недели ждут проверки (' + res.added + ')', body);
}

/** Выполните один раз: включает еженедельный сбор по понедельникам в 7:00. */
function setupWeeklyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'weeklyNewsJob') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('weeklyNewsJob').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).create();
}

/** Меню «Imkon» в таблице. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Imkon')
    .addItem('Собрать новости сейчас', 'collectNewsMenu_')
    .addItem('Загрузить стартовые новости с сайта', 'importStarterNews')
    .addItem('Обновить сайт (сбросить кэш)', 'clearCache')
    .addToUi();
}
function collectNewsMenu_() {
  var r = collectNews();
  SpreadsheetApp.getUi().alert('Добавлено черновиков: ' + r.added + (r.errors.length ? '\n\nОшибки:\n' + r.errors.join('\n') : ''));
}

function scoreCategory_(text) {
  var best = '', score = 0;
  Object.keys(CATEGORY_WORDS).forEach(function (c) {
    // «социальн выплат» = в тексте есть обе части слова
    var n = CATEGORY_WORDS[c].filter(function (w) { return w.split(' ').every(function (p) { return text.indexOf(p) >= 0; }); }).length;
    if (n > score) { score = n; best = c; }
  });
  return { cat: best, score: score };
}
function guessCategory_(text) {
  var r = scoreCategory_(text);
  return r.score ? r.cat : 'Махалля';
}

/** Выполните один раз после setup(): переносит в таблицу стартовые новости с сайта (уже проверенные, published = да). */
function importStarterNews() {
  var list = JSON.parse(UrlFetchApp.fetch(SITE_URL + '/data/news.json').getContentText());
  var news = sheet_('news', PUBLIC_SHEETS.news);
  var head = news.getRange(1, 1, 1, news.getLastColumn()).getValues()[0].map(String);
  var idCol = head.indexOf('id');
  var have = {};
  if (news.getLastRow() > 1) news.getRange(2, idCol + 1, news.getLastRow() - 1, 1).getValues().forEach(function (r) { have[r[0]] = true; });
  var n = 0;
  list.forEach(function (it) {
    if (have[it.id]) return;
    it.published = 'да';
    news.appendRow(head.map(function (h) { return it[h] == null ? '' : it[h]; }));
    n++;
  });
  clearCache();
  return n;
}

/** Читает RSS 2.0 или Atom. Возвращает [{title, link, summary, date}]. */
function readFeed_(url) {
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  if (res.getResponseCode() >= 400) throw new Error('HTTP ' + res.getResponseCode());
  var root = XmlService.parse(res.getContentText()).getRootElement();
  var out = [];
  var clean = function (s) { return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); };
  var channel = root.getChild('channel');
  if (channel) { // RSS
    channel.getChildren('item').forEach(function (i) {
      var d = new Date(i.getChildText('pubDate') || '');
      out.push({ title: clean(i.getChildText('title')), link: clean(i.getChildText('link')), summary: clean(i.getChildText('description')).slice(0, 300), date: isNaN(d) ? null : d });
    });
  } else { // Atom
    var ns = root.getNamespace();
    root.getChildren('entry', ns).forEach(function (e) {
      var l = e.getChild('link', ns);
      var d = new Date(e.getChildText('updated', ns) || e.getChildText('published', ns) || '');
      out.push({ title: clean(e.getChildText('title', ns)), link: l ? l.getAttribute('href').getValue() : '', summary: clean(e.getChildText('summary', ns)).slice(0, 300), date: isNaN(d) ? null : d });
    });
  }
  return out;
}


/* Курсы валют Центрального банка (cbu.uz), кэш на 1 час. */
function rates_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('rates');
  if (hit) return JSON.parse(hit);
  try {
    var all = JSON.parse(UrlFetchApp.fetch('https://cbu.uz/ru/arkhiv-kursov-valyut/json/').getContentText());
    var want = { USD: 1, EUR: 1, RUB: 1, CNY: 1, KZT: 1 };
    var out = all.filter(function (x) { return want[x.Ccy]; })
      .map(function (x) { return { Ccy: x.Ccy, Rate: x.Rate, Diff: x.Diff, Date: x.Date }; });
    cache.put('rates', JSON.stringify(out), 3600);
    return out;
  } catch (err) {
    return [];
  }
}
