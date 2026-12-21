import type { Issue } from "./types.js";

export type ReportLocale = "en" | "uk";

export interface LocalizedIssueText {
  rule: string;
  message: string;
  remediation: string;
}

function englishRuleLabel(ruleId: string): string {
  if (ruleId === "x-robots-noindex") return "Noindex in X-Robots-Tag";
  if (ruleId === "orphan-sitemap-page") return "Sitemap page without internal links";
  if (ruleId === "description-removed") return "Meta description removed";
  const text = ruleId.replaceAll("-", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const UK_RULE_LABELS: Readonly<Record<string, string>> = {
  "page-unreachable": "Недоступна сторінка",
  "http-error": "HTTP-помилка",
  noindex: "Noindex",
  "x-robots-noindex": "Noindex у X-Robots-Tag",
  "robots-blocked": "Заблоковано robots.txt",
  "missing-canonical": "Відсутній canonical",
  "invalid-canonical": "Некоректний canonical",
  "cross-domain-canonical": "Canonical на іншому домені",
  "canonical-target-error": "Помилка цілі canonical",
  "canonical-target-redirect": "Ціль canonical перенаправляється",
  "redirect-loop": "Цикл перенаправлень",
  "long-redirect-chain": "Довгий ланцюжок перенаправлень",
  "sitemap-unavailable": "Карта сайту недоступна",
  "noindex-in-sitemap": "Noindex у карті сайту",
  "redirect-in-sitemap": "Перенаправлення у карті сайту",
  "missing-title": "Немає заголовка",
  "duplicate-title": "Однакові заголовки",
  "pagination-title-duplicate": "Критичні дублікати заголовків сторінок пагінації",
  "near-duplicate-title": "Схожі заголовки",
  "title-length": "Довжина заголовка",
  "missing-description": "Немає метаопису",
  "duplicate-description": "Однакові метаописи",
  "description-length": "Довжина метаопису",
  "missing-h1": "Відсутній H1",
  "broken-internal-link": "Неробоче внутрішнє посилання",
  "orphan-sitemap-page": "Сторінка без внутрішніх посилань",
  "crawlable-not-in-sitemap": "Сторінка відсутня у карті сайту",
  "invalid-hreflang": "Некоректний hreflang",
  "invalid-faq-structure": "Некоректна структура FAQPage",
  "structured-field-missing": "Відсутнє поле JSON-LD",
  "route-language-mismatch": "Мова не відповідає маршруту",
  "conflicting-hreflang": "Конфлікт hreflang",
  "hreflang-language-mismatch": "Мова цільової сторінки не відповідає hreflang",
  "malformed-json-ld": "Некоректний JSON-LD",
  "http-on-https-site": "HTTP URL на HTTPS-сайті",
  "invalid-language": "Некоректне оголошення мови",
  "duplicate-content": "Дубльований контент",
  "multiple-h1": "Кілька H1",
  "missing-open-graph": "Неповні Open Graph metadata",
  "missing-twitter-metadata": "Неповні Twitter metadata",
  "image-missing-alt": "Зображення без alt",
  "low-word-count": "Мало тексту",
  "robots-changed": "robots.txt змінено",
  "page-missing": "Сторінку не перевірено",
  "status-regression": "Регресія HTTP-статусу",
  "new-noindex": "Новий noindex",
  "title-removed": "Заголовок видалено",
  "title-changed": "Заголовок змінено",
  "description-removed": "Метаопис видалено",
  "canonical-removed": "Canonical видалено",
  "canonical-changed": "Canonical змінено",
  "h1-removed": "H1 видалено",
  "redirect-changed": "Перенаправлення змінено",
  "sitemap-url-count-drop": "Зменшення URL у карті сайту",
};

const UK_REMEDIATIONS: Readonly<Record<string, string>> = {
  "page-unreachable": "Відновіть сторінку або приберіть посилання на неї.",
  "http-error": "Поверніть успішну відповідь або свідоме перенаправлення.",
  noindex: "Приберіть noindex, якщо сторінка має з’являтися в пошуку.",
  "x-robots-noindex": "Приберіть noindex із X-Robots-Tag, якщо сторінка має індексуватися.",
  "robots-blocked": "Дозвольте URL у robots.txt, якщо його потрібно сканувати.",
  "missing-canonical": "Якщо сторінка має кілька адрес, укажіть основну в rel=\"canonical\".",
  "invalid-canonical": "Використайте абсолютний або коректний відносний HTTP(S) canonical URL.",
  "cross-domain-canonical": "Підтвердьте зовнішній canonical або вкажіть потрібний URL цього сайту.",
  "canonical-target-error": "Спрямуйте canonical на доступний URL, дозволений для індексації.",
  "canonical-target-redirect": "Звірте редірект і вкажіть потрібну кінцеву canonical-адресу. Сам редірект не доводить проблеми індексації.",
  "redirect-loop": "Приберіть циклічний маршрут перенаправлень.",
  "long-redirect-chain": "Перенаправляйте одразу на кінцеву адресу.",
  "sitemap-unavailable": "Відновіть доступ до XML-карти сайту.",
  "noindex-in-sitemap": "Приберіть URL із карти сайту або дозвольте його індексацію.",
  "redirect-in-sitemap": "Замініть URL у карті сайту на його кінцеву canonical-адресу.",
  "missing-title": "Додайте заголовок сторінки в тег title.",
  "duplicate-title": "Створіть унікальний заголовок сторінки.",
  "pagination-title-duplicate": "Додайте номер сторінки до заголовка. Збережіть коректні canonical і перевірте причину виключення в Search Console.",
  "near-duplicate-title": "Порівняйте заголовки й призначення сторінок. Схожість не доводить виключення з індексу.",
  "title-length": "Уточніть заголовок сторінки. Орієнтир — 10–60 символів.",
  "missing-description": "Стисло опишіть сторінку в метатегу description.",
  "duplicate-description": "Напишіть унікальний метаопис сторінки.",
  "description-length": "Уточніть метаопис сторінки. Орієнтир — 50–160 символів.",
  "missing-h1": "Додайте один зрозумілий основний заголовок.",
  "broken-internal-link": "Оновіть або приберіть внутрішнє посилання чи відновіть його ціль.",
  "orphan-sitemap-page": "Додайте змістовні внутрішні посилання на сторінку із карти сайту.",
  "crawlable-not-in-sitemap": "Додайте сторінку до карти сайту або свідомо виключіть її.",
  "invalid-hreflang": "Використайте коректні мовні теги та доступні HTTP(S) alternate URL.",
  "invalid-faq-structure": "Перевірте mainEntity, назву Question та acceptedAnswer з текстом Answer за вказаним шляхом.",
  "structured-field-missing": "Заповніть вказане поле або перегляньте вимоги проєкту до JSON-LD.",
  "route-language-mismatch": "Задайте lang відповідно до маршруту або додайте точний виняток. Для сторінки вибору мови вкажіть null.",
  "conflicting-hreflang": "Залиште одну цільову URL-адресу для кожного мовного тегу на сторінці.",
  "hreflang-language-mismatch": "Звірте адресу альтернативної сторінки та її lang зі значенням hreflang.",
  "malformed-json-ld": "Виправте JSON-синтаксис у блоці структурованих даних.",
  "http-on-https-site": "Використовуйте HTTPS для внутрішніх URL і metadata.",
  "invalid-language": "Вкажіть коректний мовний тег BCP 47 в елементі html.",
  "duplicate-content": "Об’єднайте дубльовані сторінки або зробіть їхній основний контент відмінним.",
  "multiple-h1": "Перевірте, чи один основний H1 не зробить ієрархію зрозумілішою.",
  "missing-open-graph": "Додайте Open Graph title, description та image для поширення в соцмережах.",
  "missing-twitter-metadata": "Додайте Twitter card metadata, якщо важливі соціальні прев’ю.",
  "image-missing-alt": "Додайте змістовний alt або порожній alt для декоративних зображень.",
  "low-word-count": "Перевірте, чи сторінка містить достатньо корисного основного контенту.",
  "robots-changed": "Перевірте зміну robots.txt і підтвердьте, що доступ для сканування змінено свідомо.",
  "page-missing": "Додайте сторінку до перевірки або підтвердьте, що її видалено свідомо.",
  "status-regression": "Відновіть попередню успішну HTTP-відповідь.",
  "new-noindex": "Якщо сторінка має бути в пошуку, приберіть noindex.",
  "title-removed": "Відновіть заголовок сторінки.",
  "title-changed": "Перевірте, чи новий заголовок відповідає вмісту сторінки.",
  "description-removed": "Відновіть метаопис сторінки.",
  "canonical-removed": "Відновіть посилання rel=\"canonical\".",
  "canonical-changed": "Підтвердьте, що нова ціль canonical свідома й коректна.",
  "h1-removed": "Відновіть зрозумілий основний заголовок.",
  "redirect-changed": "Підтвердьте, що нова ціль перенаправлення свідома.",
  "sitemap-url-count-drop": "Дослідіть втрату URL у карті сайту і поверніть пропущені сторінки для індексації.",
};

function actual(issue: Partial<Issue>): unknown {
  return issue.evidence?.actual ?? issue.after;
}

function ukrainianMessage(issue: Partial<Issue>, ruleId: string): string {
  const value = actual(issue);
  switch (ruleId) {
    case "page-unreachable":
    case "redirect-loop": return `Запит сторінки завершився помилкою: ${String(value ?? "невідома помилка")}`;
    case "http-error": return `Сторінка повернула HTTP ${String(value ?? "невідомо")}`;
    case "noindex": return "Сторінка містить директиву noindex у meta";
    case "x-robots-noindex": return "Сторінка містить noindex у X-Robots-Tag";
    case "robots-blocked": return issue.before === false ? "Тепер сторінку заблоковано через robots.txt" : "Сторінку заблоковано через robots.txt";
    case "missing-canonical": return "Сторінка не містить canonical URL";
    case "invalid-canonical": return "Canonical URL некоректний";
    case "cross-domain-canonical": return "Canonical вказує на інший домен";
    case "canonical-target-redirect": return "Ціль canonical перенаправляється на інший фактичний URL";
    case "canonical-target-error": return "Ціль canonical недоступна";
    case "long-redirect-chain": return `Сторінка використовує ${String(value ?? 0)} перенаправлень`;
    case "sitemap-unavailable": return "Не вдалося завантажити карту сайту";
    case "noindex-in-sitemap": return "URL із карти сайту позначений noindex";
    case "redirect-in-sitemap": return "URL із карти сайту перенаправляється";
    case "missing-title": return "На сторінці немає тега title";
    case "pagination-title-duplicate": return "Критичне дублювання заголовків сторінок пагінації";
    case "near-duplicate-title": return "Інша сторінка має схожий заголовок";
    case "duplicate-title": return "Кілька сторінок мають однаковий заголовок";
    case "title-length": return `Кількість символів у заголовку — ${String(value ?? 0)}`;
    case "missing-description": return "На сторінці немає метаопису";
    case "duplicate-description": return "Кілька сторінок мають однаковий метаопис";
    case "description-length": return `Кількість символів у метаописі — ${String(value ?? 0)}`;
    case "missing-h1": return "Сторінка не містить заголовка H1";
    case "multiple-h1": return `Сторінка містить H1 у кількості: ${String(value ?? 0)}`;
    case "broken-internal-link": return "Внутрішнє посилання веде на недоступну сторінку";
    case "orphan-sitemap-page": return "На сторінку із карти сайту не знайдено внутрішніх посилань";
    case "crawlable-not-in-sitemap": return "Доступна для сканування сторінка відсутня у карті сайту";
    case "invalid-hreflang": return "Оголошення hreflang некоректне";
    case "invalid-faq-structure": return "Структура FAQPage не відповідає очікуваній формі";
    case "structured-field-missing": return "У JSON-LD бракує поля, передбаченого налаштуваннями проєкту";
    case "route-language-mismatch": return "Атрибут lang відсутній або не відповідає мові маршруту";
    case "conflicting-hreflang": return "Для одного тегу hreflang задано різні URL";
    case "hreflang-language-mismatch": return "Мова завантаженої сторінки не відповідає hreflang";
    case "malformed-json-ld": return "Блок JSON-LD містить некоректний JSON";
    case "http-on-https-site": return "HTTPS-сайт посилається на внутрішній HTTP URL";
    case "invalid-language": return "Оголошення мови HTML некоректне";
    case "duplicate-content": return "Основний текст є точним дублем іншої сторінки";
    case "missing-open-graph": return "Open Graph metadata неповні";
    case "missing-twitter-metadata": return "Twitter card metadata неповні";
    case "image-missing-alt": return `${Array.isArray(value) ? value.length : String(value ?? 0)} зображень не мають атрибута alt`;
    case "low-word-count": return `Сторінка містить приблизно ${String(value ?? 0)} видимих слів`;
    case "robots-changed": return "Вміст robots.txt змінився";
    case "page-missing": return "Сторінку не було перевірено";
    case "status-regression": return `HTTP-статус погіршився з ${String(issue.before ?? "невідомо")} до ${String(issue.after ?? "відсутній")}`;
    case "new-noindex": return "Тепер сторінка містить директиву noindex";
    case "title-removed": return "Заголовок сторінки видалено";
    case "title-changed": return "Заголовок сторінки змінено";
    case "description-removed": return "Метаопис видалено";
    case "canonical-removed": return "Canonical URL видалено";
    case "canonical-changed": return "Canonical URL змінено";
    case "h1-removed": return "Усі заголовки H1 видалено";
    case "redirect-changed": return "Кінцевий URL перенаправлення змінено";
    case "sitemap-url-count-drop": return `Кількість URL у карті сайту зменшилася на ${String((Number(issue.before) || 0) - (Number(issue.after) || 0))}`;
    default: return issue.message ?? "Перевірте проблему та підтвердьте очікувану поведінку.";
  }
}

export function localizeIssue(issue: Partial<Issue>, ruleId: string): Record<ReportLocale, LocalizedIssueText> {
  const englishRemediation = issue.remediation ?? "Review the finding and confirm the intended behavior.";
  return {
    en: {
      rule: englishRuleLabel(ruleId),
      message: issue.message ?? "",
      remediation: englishRemediation,
    },
    uk: {
      rule: UK_RULE_LABELS[ruleId] ?? englishRuleLabel(ruleId),
      message: ukrainianMessage(issue, ruleId),
      remediation: UK_REMEDIATIONS[ruleId] ?? "Перевірте проблему та підтвердьте очікувану поведінку.",
    },
  };
}

export const REPORT_COPY = {
  en: {
    language: "Language",
    titles: { partial: "Partial SEO scan report", check: "SEO regression report", scan: "SEO baseline audit" },
    generated: "Generated",
    engine: "Engine",
    rules: "Rules",
    issueLifecycle: "Issue lifecycle",
    partialTitle: "Partial results.",
    partialMessage: "This report contains the pages saved so far. Run the same scan command again to resume without requesting them twice.",
    incompleteTitle: "Incomplete comparison.",
    incompleteMessage: "Regressions found on checked pages are shown, but unchecked pages are not marked missing or resolved.",
    previewTitle: "Preview deployment comparison.",
    production: "Production",
    preview: "Preview",
    cards: { pages: "Pages checked", error: "Errors", warning: "Warnings", info: "Info", affected: "Affected pages" },
    analytics: {
      title: "Issue statistics",
      hint: "Select a chart item to filter the issue table.",
      severity: "By severity",
      topRules: "Most common issues",
      owners: "By owner",
      lifecycle: "By lifecycle",
      templates: "Affected page templates",
      total: "Total issues",
      noData: "No issues to chart.",
      filterBy: "Filter by",
    },
    history: { title: "Local scan history", hint: "Issue counts across scans saved on this device.", chartLabel: "Issue trend across runs.", runs: "Runs", pages: "Pages in last scan", newIssues: "New issues", resolvedIssues: "Resolved issues", sitemapUrls: "Sitemap URLs", maxDepth: "Maximum crawl depth" },
    tabs: { current: "Current", new: "New", ongoing: "Ongoing", resolved: "Resolved", unchanged: "Unchanged" },
    filters: { search: "URL or text", searchPlaceholder: "URL, check, or message", severity: "Severity", rule: "Check", template: "Page template", owner: "Owner", rows: "Rows" },
    all: { severity: "All severities", rule: "All checks", template: "All templates", owner: "All owners" },
    severities: { error: "Error", warning: "Warning", info: "Info" },
    owners: { seo: "SEO", content: "Content", developer: "Developer" },
    rows: { 100: "100 per page", 250: "250 per page", 500: "500 per page" },
    exportCsv: "Export CSV",
    previous: "Previous",
    next: "Next",
    table: { severity: "Severity", lifecycle: "Lifecycle", ruleOwner: "Check / owner", page: "Page", finding: "What was found", change: "Change", before: "Before", evidence: "Current evidence", remediation: "Remediation", fingerprint: "Fingerprint" },
    empty: { cleanTitle: "No SEO issues found", cleanMessage: "The scanned pages passed all current checks.", filteredTitle: "No matching issues", filteredMessage: "Try a different lifecycle tab or clear the selected filters.", clear: "Clear filters" },
    lifecycle: { current: "Current", new: "New", ongoing: "Ongoing", resolved: "Resolved", unchanged: "Unchanged" },
    notPresent: "Not present",
    page: "Page",
    of: "of",
    counts: {
      error: ["error", "errors"], warning: ["warning", "warnings"], info: ["notice", "notices"],
      page: ["page", "pages"], issue: ["issue", "issues"], metric: ["metric", "metrics"],
    },
    docs: "docs",
    footer: "Last updated",
  },
  uk: {
    language: "Мова",
    titles: { partial: "Звіт про часткове SEO-сканування", check: "Звіт про SEO-регресії", scan: "Базовий SEO-аудит" },
    generated: "Створено",
    engine: "Рушій",
    rules: "Правила",
    issueLifecycle: "Стани проблем",
    partialTitle: "Часткові результати.",
    partialMessage: "Звіт містить уже збережені сторінки. Запустіть ту саму команду ще раз, щоб продовжити без повторних запитів.",
    incompleteTitle: "Неповне порівняння.",
    incompleteMessage: "Показано регресії на перевірених сторінках, але неперевірені сторінки не позначено як відсутні чи виправлені.",
    previewTitle: "Порівняння основної й тестової версій сайту.",
    production: "Основна версія",
    preview: "Тестова версія",
    cards: { pages: "Перевірено сторінок", error: "Помилки", warning: "Попередження", info: "Інформація", affected: "Сторінки з проблемами" },
    analytics: {
      title: "Статистика проблем",
      hint: "Виберіть елемент діаграми, щоб відфільтрувати проблеми.",
      severity: "За важливістю",
      topRules: "Найпоширеніші проблеми",
      owners: "За відповідальними",
      lifecycle: "За станом",
      templates: "Шаблони сторінок із проблемами",
      total: "Усього проблем",
      noData: "Немає проблем для відображення.",
      filterBy: "Фільтрувати за",
    },
    history: { title: "Локальна історія сканувань", hint: "Як змінювалася кількість проблем між скануваннями на цьому пристрої.", chartLabel: "Динаміка проблем за запусками.", runs: "Запуски", pages: "Сторінок за останнє сканування", newIssues: "Нові проблеми", resolvedIssues: "Виправлені проблеми", sitemapUrls: "URL у карті сайту", maxDepth: "Максимальна глибина" },
    tabs: { current: "Поточні", new: "Нові", ongoing: "Невиправлені", resolved: "Виправлені", unchanged: "Без змін" },
    filters: { search: "URL або текст", searchPlaceholder: "URL, перевірка або повідомлення", severity: "Важливість", rule: "Перевірка", template: "Шаблон сторінки", owner: "Відповідальний", rows: "Рядки" },
    all: { severity: "Усі рівні", rule: "Усі перевірки", template: "Усі шаблони", owner: "Усі відповідальні" },
    severities: { error: "Помилка", warning: "Попередження", info: "Інформація" },
    owners: { seo: "SEO", content: "Контент", developer: "Розробник" },
    rows: { 100: "100 на сторінку", 250: "250 на сторінку", 500: "500 на сторінку" },
    exportCsv: "Експорт CSV",
    previous: "Назад",
    next: "Далі",
    table: { severity: "Важливість", lifecycle: "Стан", ruleOwner: "Перевірка / відповідальний", page: "Сторінка", finding: "Що знайдено", change: "Зміна", before: "Було", evidence: "Дані після перевірки", remediation: "Як виправити", fingerprint: "Відбиток" },
    empty: { cleanTitle: "SEO-проблем не знайдено", cleanMessage: "Перевірені сторінки пройшли всі активні перевірки.", filteredTitle: "Збігів не знайдено", filteredMessage: "Оберіть інший стан або очистьте фільтри.", clear: "Очистити фільтри" },
    lifecycle: { current: "Поточна", new: "Нова", ongoing: "Невиправлена", resolved: "Виправлена", unchanged: "Без змін" },
    notPresent: "Відсутнє",
    page: "Сторінка",
    of: "з",
    counts: {
      error: ["помилка", "помилки", "помилок"], warning: ["попередження", "попередження", "попереджень"],
      info: ["повідомлення", "повідомлення", "повідомлень"], page: ["сторінка", "сторінки", "сторінок"],
      issue: ["проблема", "проблеми", "проблем"], metric: ["показник", "показники", "показників"],
    },
    docs: "довідка",
    footer: "Оновлено",
  },
} as const;
