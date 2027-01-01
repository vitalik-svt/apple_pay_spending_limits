// Apple Pay spending limits: a widget for Scriptable
// ---------- SETTINGS: change these ----------
let DAY_LIMIT = 100;   // how much you want to spend per day
let CURRENCY = "USD";  // your currency
let BUTTONS = ["USD", "EUR"];  // currencies for payments you add by hand. Your currency is always first
// All codes and countries: https://www.exchangerate-api.com/docs/supported-currencies
// --------------------------------------------

const VERSION = 7;
// The short script downloads this file and gives it your settings. If you copied the full code, there are no updates
const CAN_UPDATE = typeof settings !== "undefined";
if (CAN_UPDATE) ({ DAY_LIMIT, CURRENCY, BUTTONS } = settings);

// Currencies with exchange rates: code and sign. You do not need to change this list
const CURRENCIES = {
  AED: "AED", AFN: "؋", ALL: "ALL", AMD: "֏", ANG: "ANG", AOA: "Kz", ARS: "$", AUD: "$",
  AWG: "AWG", AZN: "₼", BAM: "KM", BBD: "$", BDT: "৳", BGN: "лв", BHD: "BHD", BIF: "BIF",
  BMD: "$", BND: "$", BOB: "Bs", BRL: "R$", BSD: "$", BTN: "BTN", BWP: "P", BYN: "Br",
  BZD: "$", CAD: "$", CDF: "CDF", CHF: "CHF", CLF: "CLF", CLP: "$", CNH: "CNH", CNY: "¥",
  COP: "$", CRC: "₡", CUP: "$", CVE: "CVE", CZK: "Kč", DJF: "DJF", DKK: "kr", DOP: "$",
  DZD: "DZD", EGP: "E£", ERN: "ERN", ETB: "ETB", EUR: "€", FJD: "$", FKP: "£", FOK: "kr",
  GBP: "£", GEL: "₾", GGP: "£", GHS: "GH₵", GIP: "£", GMD: "GMD", GNF: "FG", GTQ: "Q",
  GYD: "$", HKD: "$", HNL: "L", HRK: "kn", HTG: "HTG", HUF: "Ft", IDR: "Rp", ILS: "₪",
  IMP: "£", INR: "₹", IQD: "IQD", IRR: "IRR", ISK: "kr", JEP: "£", JMD: "$", JOD: "JOD",
  JPY: "¥", KES: "KES", KGS: "сом", KHR: "៛", KID: "$", KMF: "CF", KRW: "₩", KWD: "KWD",
  KYD: "$", KZT: "₸", LAK: "₭", LBP: "L£", LKR: "Rs", LRD: "$", LSL: "LSL", LYD: "LYD",
  MAD: "MAD", MDL: "L", MGA: "Ar", MKD: "MKD", MMK: "K", MNT: "₮", MOP: "MOP$", MRU: "MRU",
  MUR: "Rs", MVR: "MVR", MWK: "MWK", MXN: "$", MYR: "RM", MZN: "MZN", NAD: "$", NGN: "₦",
  NIO: "C$", NOK: "kr", NPR: "Rs", NZD: "$", OMR: "OMR", PAB: "PAB", PEN: "S/", PGK: "PGK",
  PHP: "₱", PKR: "Rs", PLN: "zł", PYG: "₲", QAR: "QAR", RON: "lei", RSD: "RSD", RUB: "₽",
  RWF: "RF", SAR: "SAR", SBD: "$", SCR: "SCR", SDG: "SDG", SEK: "kr", SGD: "$", SHP: "£",
  SLE: "SLE", SLL: "SLL", SOS: "SOS", SRD: "$", SSP: "£", STN: "Db", SYP: "£", SZL: "SZL",
  THB: "฿", TJS: "TJS", TMT: "TMT", TND: "TND", TOP: "T$", TRY: "₺", TTD: "$", TVD: "$",
  TWD: "$", TZS: "TZS", UAH: "₴", UGX: "UGX", USD: "$", UYU: "$", UZS: "soʻm", VES: "VES",
  VND: "₫", VUV: "VUV", WST: "WST", XAF: "FCFA", XCD: "$", XCG: "Cg.", XDR: "XDR",
  XOF: "F CFA", XPF: "CFPF", YER: "YER", ZAR: "R", ZMW: "ZK", ZWG: "ZWG", ZWL: "ZWL",
};
// Your currency is always the first button
const ADD_IN = [...new Set([CURRENCY, ...BUTTONS])];

const SIGN = CURRENCIES[CURRENCY] || CURRENCY;
const today = new Date();
const LIMITS = {
  day: DAY_LIMIT,
  week: DAY_LIMIT * 7,
  month: DAY_LIMIT * new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate(),
};

const fm = FileManager.local();
const FILE = fm.joinPath(fm.documentsDirectory(), "apple-pay-limits.json");
const RATES = fm.joinPath(fm.documentsDirectory(), "apple-pay-rates.json");

// ---------- Updates ----------
const SITE = "https://vitalik-svt.github.io/apple_pay_spending_limits/";
const UPDATE = fm.joinPath(fm.documentsDirectory(), "apple-pay-update.json");
const CODE = fm.joinPath(fm.documentsDirectory(), "apple-pay-widget.txt");
const OLD_CODE = fm.joinPath(fm.documentsDirectory(), "apple-pay-widget-old.txt");

// The last answer from the site: { t, version }
function readUpdate() {
  try {
    return JSON.parse(fm.readString(UPDATE)) || {};
  } catch (e) {
    return {};
  }
}
const hasUpdate = () => CAN_UPDATE && readUpdate().version > VERSION;

// Ask the site for the number of the last version. Nothing about you or your payments is sent
async function checkUpdate(hours) {
  if (!CAN_UPDATE) return;
  const saved = readUpdate();
  if (saved.t && Date.now() - saved.t < hours * 3600000) return;
  try {
    const request = new Request(SITE + "version.json?t=" + Date.now());
    request.timeoutInterval = 5;
    const { version } = await request.loadJSON();
    if (!(version > 0)) throw new Error("Wrong answer");
    fm.writeString(UPDATE, JSON.stringify({ t: Date.now(), version }));
  } catch (e) {
    // No internet: ask again in an hour
    fm.writeString(UPDATE, JSON.stringify(Object.assign(saved, { t: Date.now() - 23 * 3600000 })));
  }
}

// Download the new code, check it, and only then replace the old code
async function installUpdate() {
  try {
    const { version } = readUpdate();
    const request = new Request(SITE + "widget.js?t=" + Date.now());
    request.timeoutInterval = 15;
    const code = await request.loadString();
    if (!code.includes("const VERSION = " + version + ";") || !code.trim().endsWith("// The end")) return false;
    eval("(async settings => {" + code + "\n})"); // does not run it, only stops here if the code is broken
    const now = fm.fileExists(CODE) ? fm.readString(CODE) : "";
    if (now.includes("const VERSION = " + VERSION + ";")) fm.writeString(OLD_CODE, now);
    fm.writeString(CODE, code);
    return true;
  } catch (e) {
    return false;
  }
}

// Shortcuts saves the amount as text (raw). The number and currency are read here
function readAll() {
  const items = fm.fileExists(FILE) ? JSON.parse(fm.readString(FILE)) : [];
  return items.map(x => {
    if (x.raw == null) return x;
    const c = parseCurrency(x.raw);
    return Object.assign({}, x, { a: parseAmount(x.raw, c) || 0, c });
  });
}

// "12,50 ₾", "GEL 1,234.50", "1 234,50" -> number
const THREE_DECIMALS = ["KWD", "BHD", "OMR", "JOD", "TND"];
function parseAmount(text, currency) {
  const m = String(text).match(/\d[\d.,\s'’]*/);
  if (!m) return null;
  const s = m[0].replace(/[\s'’]/g, "").replace(/[.,]+$/, "");
  const d = s.match(THREE_DECIMALS.includes(currency) ? /[.,](\d{1,3})$/ : /[.,](\d{1,2})$/);
  const whole = (d ? s.slice(0, -d[0].length) : s).replace(/[.,]/g, "");
  const n = Number(whole + (d ? "." + d[1] : ""));
  return n > 0 ? n : null;
}

// Signs that belong to one currency, and the first choice for signs that many share
const EXACT = {
  "US$": "USD", "CA$": "CAD", "A$": "AUD", "AU$": "AUD", "NZ$": "NZD", "HK$": "HKD", "MX$": "MXN",
  "NT$": "TWD", "S$": "SGD", "R$": "BRL", "CN¥": "CNY", "JP¥": "JPY",
  "$": "USD", "£": "GBP", "¥": "JPY", "€": "EUR",
};
const cleanSign = text => text.replace(/[\d\s.,'’+\-\u200e\u200f\u061c]/g, "");

function parseCurrency(text) {
  const t = String(text);
  const code = (t.match(/[A-Z]{3}/g) || []).find(c => CURRENCIES[c]);
  if (code) return code;
  const sign = cleanSign(t);
  if (!sign || sign === cleanSign(SIGN)) return CURRENCY; // no sign, or your own sign
  if (EXACT[sign]) return EXACT[sign];
  const same = Object.keys(CURRENCIES).filter(c => cleanSign(CURRENCIES[c]) === sign);
  return same.length === 1 ? same[0] : "?"; // many currencies share this sign: do not guess
}

// A converted amount is valid only for the current currency
const isConverted = x => x.g > 0 && (x.b || "GEL") === CURRENCY;

// Exchange rates (how many GEL for 1 unit). Your spending is never sent
async function loadRates() {
  const saved = fm.fileExists(RATES) ? JSON.parse(fm.readString(RATES)) : null;
  if (saved && saved.v === 2 && Date.now() - saved.t < 12 * 3600000) return saved.r;
  const sources = [
    ["https://open.er-api.com/v6/latest/GEL", // almost all currencies
      j => Object.fromEntries(Object.entries(j.rates).map(([k, v]) => [k, 1 / v]))],
    ["https://nbg.gov.ge/gw/api/ct/monetarypolicy/currencies/en/json", // National Bank of Georgia
      j => Object.fromEntries(j[0].currencies.map(x => [x.code, x.rate / x.quantity]))],
  ];
  const rates = {};
  for (const [url, read] of sources) {
    try {
      const q = new Request(url);
      q.timeoutInterval = 8;
      Object.assign(rates, read(await q.loadJSON()));
    } catch (e) {}
  }
  if (!(rates.USD > 0)) return saved ? saved.r : {};
  fm.writeString(RATES, JSON.stringify({ t: Date.now(), v: 2, r: rates }));
  return rates;
}

// Convert each payment once. No internet: try again next time
async function convertPending() {
  const pending = readAll().some(x => x.c !== CURRENCY && x.c !== "?" && !isConverted(x));
  if (!pending) return;
  const rates = Object.assign({}, await loadRates(), { GEL: 1 });
  const items = readAll();
  for (const x of items) {
    if (x.c === CURRENCY || isConverted(x) || !(rates[x.c] > 0) || !(rates[CURRENCY] > 0)) continue;
    x.g = (x.a * rates[x.c]) / rates[CURRENCY];
    x.b = CURRENCY;
  }
  fm.writeString(FILE, JSON.stringify(items));
}

// Line for today: how much you can spend today and still end the month within the limit.
// It moves left when you spent too much before. It never goes above the daily limit.
function planForToday(spentBefore, now) {
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - now.getDate() + 1;
  return Math.max(0, Math.min(DAY_LIMIT, (LIMITS.month - spentBefore) / daysLeft));
}

// Amount in your currency. 0 = no exchange rate yet
const value = x => (x.c === CURRENCY ? x.a : isConverted(x) ? x.g : 0);

function totals(now) {
  const y = now.getFullYear(), mo = now.getMonth(), d = now.getDate();
  const from = {
    day: new Date(y, mo, d).getTime(),
    week: new Date(y, mo, d - ((now.getDay() + 6) % 7)).getTime(), // from Monday
    month: new Date(y, mo, 1).getTime(),
  };
  const items = readAll();
  const sum = k => items.filter(x => x.t >= from[k]).reduce((s, x) => s + value(x), 0);
  const day = sum("day"), month = sum("month");
  return {
    day, week: sum("week"), month, dayPlan: planForToday(month - day, now),
    other: items.filter(x => !value(x) && x.t >= from.month).length,
  };
}

// Lines for week and month: where you would be with the same amount every day
const PLAN = {
  week: DAY_LIMIT * (((today.getDay() + 6) % 7) + 1),
  month: DAY_LIMIT * today.getDate(),
};
const statusOf = (spent, plan, limit) => (spent > limit ? "over" : spent > plan ? "fast" : "ok");
const statusColor = { ok: () => Color.green(), fast: () => Color.orange(), over: () => Color.red() };
const statusSign = { ok: "✓", fast: "↑", over: "!" };
function statusText(spent, plan, limit) {
  const st = statusOf(spent, plan, limit);
  if (st === "over") return "Over limit by " + fmt(spent - limit) + " " + SIGN;
  if (st === "fast") return "Ahead of plan by " + fmt(spent - plan) + " " + SIGN;
  return "On track";
}

const fmt = n => String(Math.round(n));
const left = (spent, limit) =>
  spent > limit ? "Over by " + fmt(spent - limit) + " " + SIGN : fmt(fmt(limit) - fmt(spent)) + " " + SIGN + " left";
function dayText(s) {
  if (s.month >= LIMITS.month) return "Monthly limit reached";
  // Near the end of the month there can be less left for the month than for the day
  const monthLeft = LIMITS.month - s.month;
  if (s.day <= LIMITS.day && monthLeft < LIMITS.day - s.day) return fmt(monthLeft) + " " + SIGN + " left this month";
  return left(s.day, LIMITS.day);
}

function label(parent, text, font, color) {
  const t = parent.addText(text);
  t.font = font;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  if (color) t.textColor = color;
  return t;
}

// Slider: color = spent, vertical line on top = do not go past it today
function slider(parent, spent, plan, limit, width) {
  const height = 11, thick = 6, mark = 3, top = (height - thick) / 2;
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const pill = (w, color) => {
    const path = new Path();
    path.addRoundedRect(new Rect(0, top, w, thick), thick / 2, thick / 2);
    ctx.addPath(path);
    ctx.setFillColor(color);
    ctx.fillPath();
  };
  pill(width, new Color("#8E8E93", 0.3));
  if (spent > 0) pill(Math.max(thick, Math.min(spent / limit, 1) * width), statusColor[statusOf(spent, plan, limit)]());

  const box = parent.addStack();
  box.size = new Size(width, height);
  box.backgroundImage = ctx.getImage();
  const x = Math.min(plan / limit, 1) * (width - mark);
  if (x >= 1) box.addSpacer(x);
  const line = box.addStack();
  line.size = new Size(mark, height);
  line.cornerRadius = mark / 2;
  line.backgroundColor = Color.dynamic(Color.black(), Color.white());
  box.addSpacer();
}

function row(parent, name, spent, plan, limit, width, size) {
  const st = statusOf(spent, plan, limit);
  const line = parent.addStack();
  line.size = new Size(width, 0);
  label(line, name, Font.systemFont(size), Color.gray());
  line.addSpacer();
  label(line, fmt(spent) + "/" + fmt(limit), Font.semiboldSystemFont(size), st === "ok" ? null : statusColor[st]());
  parent.addSpacer(1);
  slider(parent, spent, plan, limit, width);
}

function ring(spent, limit) {
  const S = 180, R = 78, W = 15;
  const ctx = new DrawContext();
  ctx.size = new Size(S, S);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const share = Math.min(spent / limit, 1);
  const dots = 180;
  for (let i = 0; i < dots; i++) {
    const a = (i / dots) * 2 * Math.PI - Math.PI / 2;
    ctx.setFillColor(new Color("#FFFFFF", i / dots < share ? 1 : 0.25));
    ctx.fillEllipse(new Rect(S / 2 + R * Math.cos(a) - W / 2, S / 2 + R * Math.sin(a) - W / 2, W, W));
  }
  ctx.setTextAlignedCenter();
  ctx.setTextColor(Color.white());
  const text = fmt(spent);
  const size = text.length > 4 ? 36 : 52;
  ctx.setFont(Font.boldSystemFont(size));
  ctx.drawTextInRect(text, new Rect(20, S / 2 - size * 0.62, S - 40, size * 1.3));
  return ctx.getImage();
}

// Check the settings: is there a rate for each currency?
async function checkCurrency() {
  const rates = await loadRates();
  if (!(rates.USD > 0)) return ""; // no internet, cannot check
  const unknown = ADD_IN.filter(c => c !== "GEL" && !(rates[c] > 0));
  return unknown.length ? "No rate found. Check the currency code: " + unknown.join(", ") : "";
}

// Show the new numbers now. The widget on the Home Screen changes later, when iOS updates it
async function showWidget() {
  Script.setWidget(build("small"));
  await build("medium").presentMedium();
}

// How much you spent each month, the newest month first.
// Returns true if you tap the last row, to delete the last payment
async function showHistory(deleteText) {
  const months = {};
  let notCounted = 0;
  for (const x of readAll()) {
    const date = new Date(x.t);
    const month = date.getFullYear() * 12 + date.getMonth();
    months[month] = (months[month] || 0) + value(x);
    if (!value(x)) notCounted++;
  }
  const table = new UITable();
  table.showSeparators = true;
  const addRow = (name, sum, isHeader) => {
    const line = new UITableRow();
    line.isHeader = isHeader;
    line.addText(name).widthWeight = 65;
    const right = line.addText(sum);
    right.widthWeight = 35;
    right.rightAligned();
    table.addRow(line);
  };
  addRow("Month", "Spent", true);
  for (const month of Object.keys(months).map(Number).sort((a, b) => b - a)) {
    const name = new Date(Math.floor(month / 12), month % 12, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    addRow(name, fmt(months[month]) + " " + SIGN, false);
  }
  if (notCounted) addRow("Not counted (no rate)", String(notCounted), false);
  let wantsDelete = false;
  const deleteRow = new UITableRow();
  const cell = deleteRow.addText(deleteText);
  cell.titleColor = Color.red();
  cell.centerAligned();
  deleteRow.onSelect = () => { wantsDelete = true; };
  table.addRow(deleteRow);
  await table.present();
  return wantsDelete;
}

// Opens when you tap the widget: add a payment or delete the last one
async function openAddDialog() {
  let hint = await checkCurrency();
  while (true) {
    const items = readAll();
    const last = items[items.length - 1];
    const lastText = last ? last.a + " " + last.c : "";
    const alert = new Alert();
    const update = hasUpdate();
    alert.message = hint || "\u00A0"; // with a second line iOS makes the title bold and puts it on the left
    alert.title = "Enter amount";
    const field = alert.addTextField("0", "");
    if (field && field.setDecimalPadKeyboard) field.setDecimalPadKeyboard();
    const currencies = ADD_IN;
    for (const c of currencies) alert.addAction("Add in " + (CURRENCIES[c] || c) + " (" + c + ")");
    if (update) alert.addAction("🔄 Update the widget!");
    if (last) alert.addAction("Show history");
    alert.addCancelAction("Close");

    const choice = await alert.presentAlert();
    if (choice === -1) return;

    if (update && choice === currencies.length) {
      if (await installUpdate()) {
        const done = new Alert();
        done.title = "The widget is updated";
        done.message = "Your settings and payments are the same. The widget on your screen can take a few minutes to change.";
        done.addAction("OK");
        await done.presentAlert();
        return;
      }
      hint = "Could not update. Please try again later";
      continue;
    }

    if (choice === currencies.length + (update ? 1 : 0)) {
      hint = "";
      if (!(await showHistory("Delete last: " + lastText))) continue;
      const confirm = new Alert();
      confirm.title = "Delete " + lastText + "?";
      confirm.message = new Date(last.t).toLocaleString();
      confirm.addDestructiveAction("Delete");
      confirm.addCancelAction("Cancel");
      if ((await confirm.presentAlert()) === 0) {
        fm.writeString(FILE, JSON.stringify(readAll().filter(x => !(x.t === last.t && x.a === last.a))));
        await showWidget();
        return;
      }
      continue;
    }

    const amount = parseAmount(alert.textFieldValue(0), currencies[choice]);
    if (amount === null) {
      hint = ""; // no number: just show the window again
      continue;
    }
    fm.writeString(FILE, JSON.stringify(readAll().concat({ t: Date.now(), a: amount, c: currencies[choice], m: "" })));
    await convertPending();
    await showWidget();
    return;
  }
}

function build(family) {
  const now = new Date();
  const s = totals(now);
  const w = new ListWidget();
  w.url = "scriptable:///run?scriptName=" + encodeURIComponent(Script.name());

  // Refresh in 5 minutes, and at midnight for the new day
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  w.refreshAfterDate = new Date(Math.min(now.getTime() + 5 * 60000, midnight));

  if (family === "accessoryInline") {
    w.addText("Today " + fmt(s.day) + " of " + fmt(LIMITS.day));
    return w;
  }
  if (family === "accessoryCircular") {
    w.setPadding(0, 0, 0, 0);
    const img = w.addImage(ring(s.day, LIMITS.day));
    img.centerAlignImage();
    return w;
  }
  if (family === "accessoryRectangular") {
    label(w, "Today " + fmt(s.day) + " of " + fmt(LIMITS.day), Font.semiboldSystemFont(15));
    label(w, dayText(s), Font.systemFont(14));
    label(w, "Week " + fmt(s.week) + "/" + fmt(LIMITS.week) + " " + statusSign[statusOf(s.week, PLAN.week, LIMITS.week)], Font.systemFont(14));
    return w;
  }

  // All content stands in one column in the middle, so left and right margins are always equal
  const small = family === "small";
  const size = Device.screenSize();
  const screen = Math.min(size.width, size.height);
  const phone = screen <= 500;
  const width = small ? (phone ? Math.round(screen * 0.313) : 126) : (phone ? Math.round(screen * 0.77) : 280);
  const low = screen < 390; // a small iPhone has less height
  w.backgroundColor = Color.dynamic(Color.white(), new Color("#1C1C1E"));
  w.setPadding(low ? 11 : 13, 0, low ? 12 : 16, 0);
  const middle = w.addStack();
  middle.addSpacer();
  const c = middle.addStack();
  c.layoutVertically();
  c.size = new Size(width, 0);
  middle.addSpacer();

  const head = c.addStack();
  head.size = new Size(width, 0);
  label(head, "Today", Font.mediumSystemFont(12), Color.gray());
  head.addSpacer();
  if (hasUpdate()) label(head, "Tap to update!", Font.semiboldSystemFont(11), Color.blue());
  label(c, fmt(s.day) + " " + SIGN, Font.boldSystemFont(small ? 24 : 26), s.day > LIMITS.day ? Color.red() : null);
  slider(c, s.day, s.dayPlan, LIMITS.day, width);
  c.addSpacer(1);
  const other = s.other > 0 ? " · no rate: " + s.other : "";
  label(c, dayText(s) + other, Font.systemFont(12), Color.gray());
  c.addSpacer();
  if (small) {
    row(c, "Week", s.week, PLAN.week, LIMITS.week, width, 11);
    c.addSpacer(3);
    row(c, "Month", s.month, PLAN.month, LIMITS.month, width, 11);
  } else {
    const cols = c.addStack();
    const column = (name, key) => {
      const col = cols.addStack();
      col.layoutVertically();
      row(col, name, s[key], PLAN[key], LIMITS[key], (width - 16) / 2, 13);
      col.addSpacer(2);
      label(col, statusText(s[key], PLAN[key], LIMITS[key]), Font.systemFont(11), Color.gray());
    };
    column("Week", "week");
    cols.addSpacer(16);
    column("Month", "month");
  }
  return w;
}

if (config.runsInWidget) {
  await convertPending();
  await checkUpdate(24);
  Script.setWidget(build(config.widgetFamily));
} else {
  await convertPending();
  await checkUpdate(0);
  await openAddDialog();
}
Script.complete();
// The end
