// Bilingual Localization Module (RU + EN) for Riftwater Cove
const LANG_KEY = 'riftwater_lang_v1';

let currentLang = (() => {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'ru' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  return 'ru';
})();

const listeners = new Set();

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  const next = lang === 'en' ? 'en' : 'ru';
  if (next === currentLang) return;
  currentLang = next;
  try {
    localStorage.setItem(LANG_KEY, currentLang);
  } catch {
    // ignore storage errors
  }
  applyDomTranslations();
  listeners.forEach((fn) => {
    try { fn(currentLang); } catch { /* ignore */ }
  });
}

export function toggleLang() {
  setLang(currentLang === 'ru' ? 'en' : 'ru');
  return currentLang;
}

export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const UI_STRINGS = {
  ru: {
    page_title: 'Бухта Разлома — Пиксельная Рыбалка',
    // HUD
    day_n: 'День {n}',
    keys_label: 'Ключи:',
    scrap_label: 'Лом:',
    energy_tag: 'СИЛЫ',
    qa_tester: 'ТЕСТЕР',
    qa_title: 'ПАНЕЛЬ ТЕСТЕРА',
    qa_catches: 'ПРОВЕРКА УЛОВА',
    qa_systems: 'СИСТЕМЫ И ЭФФЕКТЫ',
    qa_play_all: 'Все по очереди',
    qa_minigame: 'Мини-игра',
    qa_levelup: 'Новый ур.',
    qa_fill_chest: 'Наполнить ларь',
    qa_weather: 'Сменить погоду',
    qa_reset: 'Сбросить прогресс',
    qa_reset_confirm: 'Точно сбросить?',
    active_quests: 'Задания',
    hqt_empty: 'Поговори со Старым Барнаби у дома, чтобы взять задания',
    hqt_ready: 'Готово — сдай задание Барнаби',
    // Minigame
    mg_header: 'КАТУШКА · НАТЯЖЕНИЕ ЛЕСКИ',
    mg_pull: 'ТЯНИ!',
    mg_hold: 'ЖМИ!',
    mg_ease: 'ОТПУСТИ!',
    mg_release: 'ОТПУСТИ!',
    mg_danger: 'ОПАСНО!',
    mg_hint: 'ЗАЖМИ ПРОБЕЛ / ЛКМ',
    mg_hint_release: 'ОТПУСТИ ПРОБЕЛ!',
    mg_steady: 'Держи рыбу в зелёной зоне',
    mg_reeling: 'Отлично! Подтягивай рыбу!',
    mg_slipping: 'Рыба уходит — верни её в зелёную зону!',
    mg_thrash: 'РЫВОК! ОТПУСТИ ЛЕСКУ, ЧТОБЫ НЕ ПОРВАТЬ!',
    // Cast zones
    zone_0: 'Мелководье',
    zone_1: 'Средняя глубина',
    zone_2: 'Глубина',
    zone_3: 'Бездна',
    // Cinema
    cinema_continue: 'НАЖМИ ЛКМ ИЛИ ПРОБЕЛ, ЧТОБЫ ПРОДОЛЖИТЬ',
    cinema_catch: 'УЛОВ',
    // Catch Banner Marquee
    marquee_singularity: 'СИНГУЛЯРНОСТЬ',
    marquee_paradox: 'ПАРАДОКС',
    marquee_eldritch: 'ДРЕВНИЙ УЖАС',
    marquee_chrono: 'ВНЕ ВРЕМЕНИ',
    marquee_celestial: 'НЕБЕСНЫЙ УЛОВ',
    marquee_mythic: 'МИФИЧЕСКИЙ УЛОВ',
    marquee_legendary: 'ЛЕГЕНДАРНЫЙ УЛОВ',
    marquee_coastal: 'НАХОДКА СО ДНА',
    marquee_epic: 'ЭПИЧЕСКИЙ УЛОВ',
    marquee_rare: 'РЕДКИЙ УЛОВ',
    marquee_uncommon: 'НЕОБЫЧНЫЙ УЛОВ',
    marquee_common: 'УЛОВ',
    ed_foil: 'БЛЕСК',
    ed_holo: 'ГОЛО',
    ed_polychrome: 'РАДУЖНЫЙ',
    ed_negative: 'ТЕНЕВОЙ',
    ed_eldritch: 'БЕЗДНА',
    ed_paradox: 'ПАРАДОКС',
    ed_singularity: 'СИНГУЛЯРНОСТЬ',
    catch_key: '+1 КЛЮЧ',
    catch_chest: 'ЗАПЕРТЫЙ СУНДУК',
    catch_map: 'КАРТА СОКРОВИЩ!',
    // Shop / Cabin Modal
    shop_title: 'Хижина рыбака — Снасти, Рынок и Бестиарий',
    tab_sell: 'Рынок',
    tab_chest: 'Сундук',
    tab_rods: 'Удочки',
    tab_upgrades: 'Снасти',
    tab_workbench: 'Верстак',
    tab_codex: 'Бестиарий',
    chest_intro: 'Здесь хранятся все твои пойманные рыбы и артефакты. Нажми на замок, чтобы отложить нужную рыбу для Верстака — она не продастся случайно на Рынке.',
    chest_filter_all: 'Всё',
    chest_filter_fish: 'Рыба',
    chest_filter_art: 'Артефакты',
    chest_filter_locked: 'Отложено ★',
    chest_empty: 'Сундук пуст. Закинь удочку с пирса и поймай первую рыбу!',
    chest_lock_btn: 'Отложить',
    chest_unlock_btn: 'Отложено ★',
    lm_cabin_rods: 'Стойка с удочками',
    hud_menu_btn: 'Меню',
    // Main Menu
    mm_title: 'Бухта Разлома',
    mm_subtitle: 'Шесть берегов, сто пятьдесят видов рыб и верстак для снастей',
    mm_continue: 'Продолжить',
    mm_start: 'Начать игру',
    mm_new_game: 'Новая игра',
    mm_new_confirm: 'Сбросить сохранение?',
    mm_guide: 'Как играть',
    mm_sound_on: 'Звук: вкл',
    mm_sound_off: 'Звук: выкл',
    mm_footer: '<kbd>WASD</kbd> ходить · <kbd>ПРОБЕЛ</kbd> / <kbd>ЛКМ</kbd> заброс · <kbd>E</kbd> действие',
    // Interactive Tutorial (4 clear steps)
    tut_badge: 'Обучение {cur}/4',
    tut_skip: 'Пропустить',
    tut_done_btn: 'Понятно',
    tut_step_1_title: 'Забрось удочку',
    tut_step_1_body: 'Подойди к краю пирса (WASD или клик), затем зажми ПРОБЕЛ или ЛКМ по воде.',
    tut_step_2_title: 'Вытяни рыбу',
    tut_step_2_body: 'Держи рыбу в зелёной зоне, зажимая ПРОБЕЛ или ЛКМ. При красной вспышке отпускай леску.',
    tut_step_3_title: 'Зайди в хижину',
    tut_step_3_body: 'Нажми [E] у двери хижины. На Рынке продают улов, на Верстаке крафтят снасти из пойманных рыб.',
    tut_step_4_title: 'Задания и новые берега',
    tut_step_4_body: 'Бери задания у Старого Барнаби у дома. Собери 5 видов рыб, чтобы открыть следующую локацию в Портале.',
    wb_intro: 'Крафт снастей из конкретных рыб и трофеев со дна. Тёмный силуэт — вида пока нет в ларе.',
    wb_cat_rod: 'Удочки',
    wb_cat_reel: 'Катушки',
    wb_cat_line: 'Лески',
    wb_cat_bait: 'Наживки',
    wb_crafted_badge: 'Скрафчено',
    wb_craft_now: 'Скрафтить',
    wb_go_workbench: 'На верстак →',
    wb_need_ing: 'Нужно поймать',
    gear_cat_reel: 'Катушки',
    gear_cat_line: 'Лески',
    gear_cat_bait: 'Наживки',
    gear_intro: 'Выбирай скрафченные катушку, леску и наживку. Новые уровни открываются на Верстаке.',
    gear_craft_btn: 'Скрафтить',
    gear_need_res: 'Не хватает ресурсов',
    gear_equip_btn: 'Выбрать',
    gear_equipped_btn: 'Выбрано ★',
    gear_slot_rod: 'Удочка',
    gear_slot_reel: 'Катушка',
    gear_slot_line: 'Леска',
    gear_slot_bait: 'Наживка',
    stat_cast: 'Заброс',
    stat_bite: 'Клёв',
    stat_luck: 'Удача',
    stat_control: 'Зона / Тяга',
    stat_value: 'Цена / Прочн.',
    unit_sec: 'с',
    unit_m: 'м',
    hud_stats_title: 'Характеристики',
    hud_stats_btn: 'Статы',
    hud_stats_more: 'Подробнее',
    hud_stats_less: 'Кратко',
    hud_stats_hide: 'Скрыть',
    hud_stats_base: 'База',
    hud_stats_specials: 'Спецбонусы сборки',
    hud_stats_none: 'Нет (стартовая сборка)',
    req_fish_any: 'Рыба: {have}/{need}',
    req_fish_tier: 'Рыба ({tier}+): {have}/{need}',
    req_artifact: 'Артефакт: {have}/{need}',
    req_gold: '{need} зол.',
    toast_gear_crafted: 'Скрафчено и выбрано: «{n}»',
    toast_gear_equipped: 'Выбрано: «{n}»',
    rods_intro: '20 удочек: крафт на Верстаке, награды Бестиария, редкий вылов из воды и подарки Барнаби.',
    rods_filter_all: 'Все (20)',
    rods_filter_shop: 'Крафт',
    rods_filter_bestiary: 'Бестиарий',
    rods_filter_drop: 'Вылов из воды',
    rods_filter_npc: 'Задания NPC',
    rod_src_shop: 'Крафт',
    rod_src_bestiary: 'Бестиарий',
    rod_src_drop: 'Из воды',
    rod_src_npc: 'Дар Барнаби',
    rod_buy: 'Скрафтить',
    rod_equip: 'Взять',
    rod_equipped: 'В руках',
    rod_locked_bestiary: 'Бестиарий: {c}/{req} видов',
    rod_locked_drop: 'Вылов из воды',
    rod_locked_npc: 'Дар за задания',
    toast_rod_bought: 'Скрафчена удочка «{n}»',
    toast_rod_equipped: 'В руках «{n}»',
    toast_rod_bestiary: 'Открыта удочка за Бестиарий: «{n}»',
    toast_rod_fished: 'Из воды выловлена редкая удочка «{n}»',
    toast_rod_npc: 'Старый Барнаби подарил удочку «{n}»',
    speech_npc_rod_gift: 'Ты настоящий морской волк! Держи мою старую реликвию «{n}» — в твоих руках она принесёт легендарный улов!',
    ice_title: 'ЛАРЬ СО ЛЬДОМ И ВЕСЫ',
    haul_value: 'Весь улов на:',
    weight_label: 'Общий вес:',
    btn_salvage: 'Разобрать хлам на лом',
    btn_sell_all: 'Продать всё',
    sort_label: 'Сортировка:',
    sort_rarity_desc: 'Редкость ▼',
    sort_rarity_asc: 'Редкость ▲',
    sort_gold_desc: 'Цена ▼',
    sort_weight_desc: 'Вес ▼',
    sort_newest: 'Сначала новые',
    ice_caption: 'УЛОВ НА ЛЬДУ · ВЫБЕРИ РЫБУ ДЛЯ ПРОДАЖИ',
    ice_empty: 'Ларь пуст. Закинь удочку с пирса или выйди в море на лодке!',
    scale_header: 'ВЕСЫ ТОРГОВЦА',
    scale_empty_tier: 'ПУСТО',
    scale_empty_name: 'Ничего не выбрано',
    scale_empty_sub: 'Выбери любую рыбу слева, чтобы взвесить и продать её.',
    scale_offer: 'ЦЕНА ЗА УЛОВ',
    scale_keep: 'Оставить себе',
    scale_unlock: 'Убрать защиту',
    scale_sell: 'Продать',
    scale_locked: 'Отложено',
    scale_sub_junk: 'Хлам со дна — можно продать торговцу за пару монет',
    scale_sub_locked: 'Отложено — не продастся случайно. Убери защиту, чтобы продать.',
    scale_sub_fresh: 'Свежий улов — можно продать торговцу',
    // Workbench & Chests
    wb_chests_head: 'Запертые сундуки со дна',
    wb_recipes_head: 'Крафт на верстаке',
    wb_empty_chests: 'Запертых сундуков пока нет. Их можно выловить на глубине или в золотых водоворотах.',
    wb_keys: 'Ключи:',
    wb_scrap: 'Лом:',
    wb_winch_kits: 'Наборы для автоудочки:',
    wb_junk: 'Хлам в ларе:',
    wb_chest_sub: 'Внутри золото, лом и полезные припасы',
    wb_unlock_key: 'Открыть (1 ключ)',
    wb_need_key: 'Нужен 1 ключ',
    wb_craft: 'Сделать ({n} лома)',
    wb_cost_scrap: 'Нужно: {n} лома',
    // Upgrades
    upg_maxed: 'МАКС. УРОВЕНЬ',
    upg_buy: 'Улучшить ({n} зол.)',
    upg_lvl_prefix: 'Ур. {lvl}/{max}',
    equip_rod: 'Удочка (ур. {n})',
    equip_reel: 'Катушка (ур. {n})',
    equip_hook: 'Крючок (ур. {n})',
    equip_spool: 'Леска (ур. {n})',
    // Bestiary
    codex_kicker: 'АЛЬМАНАХ РЫБАКА · ВСЕ ВИДЫ',
    codex_discovered: 'ОТКРЫТО {c} ИЗ {t}',
    codex_total_caught: 'Поймано всего: {n}',
    codex_record: 'Рекорд веса: {w} кг',
    codex_record_none: 'Рекорд веса: —',
    codex_all: 'Все',
    codex_caught: 'Открытые',
    codex_missing: 'Неоткрытые',
    codex_order_desc: 'Сначала редкие ▼',
    codex_order_asc: 'Сначала обычные ▲',
    codex_all_classes: 'ВСЕ РЕДКОСТИ',
    codex_complete: 'СОБРАНО ★',
    codex_undiscovered: 'Не открыто',
    codex_best: 'Рекорд: {w} кг',
    codex_spot_caught: 'Поймано: {c} шт. • Рекорд: {w} кг • Базовая цена: {g} зол. • Редкость: {t}',
    codex_spot_missing: 'Неоткрытый вид ({t}) • Где искать: {z}',
    codex_empty: 'По этому фильтру пока пусто. Закидывай удочку, чтобы открыть новые виды!',
    // Catch Odds Modal
    odds_title: 'Справочник и шансы поимки',
    odds_tab_fish: 'Рыба в локации',
    odds_tab_chances: 'Шансы и глубина',
    odds_luck: 'Удача: ×{v}',
    odds_bait: 'Наживка: {name} (Ур. {lvl})',
    odds_reel: 'Катушка Ур. {lvl}',
    odds_biome_fish_head: 'Рыбы этой локации · Где и когда ловить ({c} видов)',
    odds_biome_mult: 'Цена улова: ×{m}',
    // Cabin Aquarium
    aq_title: 'Аквариум в хижине',
    aq_hint: 'Выбери до <strong>5</strong> пойманных рыб — они будут плавать в аквариуме твоей хижины.',
    aq_bar_left: 'РЫБ В АКВАРИУМЕ: {c} / 5',
    aq_bar_right: 'НАЖМИ, ЧТОБЫ ПОСЕЛИТЬ ИЛИ УБРАТЬ',
    aq_in_tank: '★ В АКВАРИУМЕ',
    aq_place: '+ ПОСЕЛИТЬ',
    // Cabin TV
    tv_title: 'Телевизор и радио',
    tv_ch1_btn: 'Прогноз погоды',
    tv_ch2_btn: 'Рыба дня',
    tv_radio_btn: 'Звук',
    tv_ch1_tag: 'КАНАЛ 1 · ПОГОДА В БУХТЕ · ДЕНЬ {d}',
    tv_ch1_text: 'За окном сейчас: {w} ({t}). В такую погоду отлично клюёт у берега и на средней глубине. Если нужна ночная рыба — переведи судовые часы на стене.',
    tv_ch2_tag: 'КАНАЛ 2 · РЫБА ДНЯ',
    tv_ch2_text: 'Сегодня рыбаки особенно часто встречают вид «{name}» ({tier}). Бери лучшую наживку и забрасывай подальше от берега — отличный экземпляр для бестиария и аквариума!',
    tv_ch2_fallback: 'Ни хвоста, ни чешуи! Заглядывай к Старому Барнаби у дома за новыми заданиями.',
    // Fisherman Modal
    npc_title: 'Старый Барнаби · Местный рыбак',
    npc_tip_title: 'ЧТО СЕЙЧАС КЛЮЁТ ЛУЧШЕ ВСЕГО',
    npc_to_quests: 'Посмотреть задания →',
    npc_back: '← Назад к разговору',
    npc_quests_hint: 'Бери задания здесь, а когда выполнишь — возвращайся к Барнаби за наградой.',
    npc_accept: 'Взять',
    npc_turnin: 'Забрать награду',
    npc_in_progress: 'В процессе',
    npc_active_badge: 'В РАБОТЕ',
    npc_ready_badge: 'ГОТОВО',
    npc_new_badge: 'НОВОЕ',
    // Weather speeches (natural, lively Russian!)
    speech_sunny: 'Небо чистое, вода спокойная — самое время половить у пирса и на средней глубине. Клёв сегодня ровный.',
    speech_night_rain: 'Ночной ливень поднял рыбу со дна. В такую погоду редкие и ночные виды подходят прямо к пирсу — не упусти момент.',
    speech_rain: 'Тёплый дождик сбил блики с воды. Пугливая рыба со средней глубины сейчас берёт гораздо смелее.',
    speech_night: 'Стемнело, над бухтой высыпали звёзды. После заката из глубины выходят редкие ночные хищники — забрасывай подальше.',
    speech_sunset: 'Закат — лучшее время жора! Косяки со средней глубины сами подходят ближе к берегу.',
    speech_dawn: 'Тихое туманное утро. У самых камышей сейчас кормятся форель и окунь — отличный старт дня.',
    speech_turnin: 'Отличная работа! Держи заслуженное золото и припасы. Заходи, когда захочешь взять новое задание.',
    tip_sunny: 'КЛЮЁТ В ЯСНУЮ ПОГОДУ',
    tip_night_rain: 'КЛЮЁТ В НОЧНОЙ ДОЖДЬ',
    tip_rain: 'КЛЮЁТ В ДОЖДЬ',
    tip_night: 'КЛЮЁТ НОЧЬЮ',
    tip_sunset: 'КЛЮЁТ НА ЗАКАТЕ',
    tip_dawn: 'КЛЮЁТ НА РАССВЕТЕ',
    // Portal Modal
    portal_title: 'Портал Разлома — Выбор локации',
    portal_subtitle: 'Открывай новые виды рыб и находок, чтобы разблокировать следующие локации.',
    portal_current: 'Вы уже здесь',
    portal_shift: 'Перейти: {name}',
    portal_locked: 'Закрыто',
    portal_attuned: 'Открыто ({c}/{t} видов)',
    // Winch Modal (Auto-Rod)
    winch_title: 'Автоудочка у берега',
    winch_construct_title: 'Поставить автоудочку',
    winch_construct_desc: 'Устанавливает механическую удочку у берега. Она сама ловит рыбу, пока ты занят другими делами.',
    winch_tier_title: 'Автоудочка — Уровень {t}/3',
    winch_tier_desc: 'Максимум на 3 ур. — не быстрее 1 рыбы в минуту. Уникальная и эпическая рыба не ловится.',
    winch_spec_rate: 'Скорость ловли: 1 рыба раз в {s} сек (предел: 60 сек)',
    winch_spec_odds: 'Шанс редкой рыбы сильно снижен (−80%). Эпическая и выше — 0% (только вручную).',
    winch_build_kit: 'Построить (1 набор)',
    winch_build_gold: 'Построить ({c} з.)',
    winch_upg_kit: 'Улучшить (1 набор)',
    winch_upg_gold: 'Улучшить ({c} з.)',
    winch_max: 'МАКС. УРОВЕНЬ',
    winch_mode_head: 'Режим работы автоудочки:',
    // Guide Modal
    guide_title: 'Памятка рыбака',
    guide_row_1: '<strong>Управление и лодка:</strong> ходи на <kbd>WASD</kbd> или кликом, взаимодействуй на <kbd>E</kbd>. Заброс и подмотка — <kbd>ПРОБЕЛ</kbd> или <kbd>ЛКМ</kbd>. У южного края пирса можно сесть в <strong>лодку</strong> и заплывать на глубину!',
    guide_row_2: '<strong>Мини-игра:</strong> удерживай рыбу в зелёной зоне. Когда экран вспыхивает красным (рывок босса) — ненадолго <strong>отпусти ПРОБЕЛ</strong>, чтобы не порвать леску.',
    guide_row_3: '<strong>Верстак и 4 слота снастей:</strong> заходи в хижину (<kbd>E</kbd>). <strong>Леска</strong> увеличивает дальность и прочность, <strong>Катушка</strong> — зелёную зону и тягу, <strong>Наживка</strong> — скорость клёва и удачу. Новые снасти и удочки крафтятся на <strong>Верстаке</strong> из конкретных рыб и трофеев со дна.',
    guide_row_4: '<strong>20 уникальных удочек:</strong> часть крафтится на Верстаке, 7 открываются за Бестиарий, 4 сверхредкие вылавливаются прямо из воды, а 2 может подарить <strong>Старый Барнаби</strong> за выполнение его заданий!',
    guide_row_5: '<strong>6 локаций и автоудочка:</strong> открывай новые виды рыб, чтобы пройти через <strong>Портал Разлома</strong> к новым берегам с родными видами и повышенной ценой улова. Накопив золото, на каждом берегу можно поставить свою <strong>автоудочку</strong>.',
    toast_walk_to_cast: 'Подойди к пирсу, берегу или сядь в лодку, чтобы забросить удочку',
    toast_bullseye_treasure: 'Точно в цель! Поплавок попал в Золотой водоворот сокровищ!',
    toast_bullseye_frenzy: 'Отличный заброс! Поплавок прямо в кипящем косяке!',
    toast_crate_empty: 'Ларь автоудочки пока пуст — подожди, пока она поймает рыбу',
    toast_crate_collected: 'Собрано из автоудочки: {c} шт. (на {g} зол.)',
    toast_sold_kept_wb: 'Продано {c} шт. за +{g} зол. (рыбы для Верстака сохранены)',
    wb_badge_market: 'ВЕРСТАК',
    wb_hint_rain: 'Дождь',
    wb_hint_night: 'Ночь',
    wb_hint_artifact: 'Со дна',
    // Landmarks & Prompts
    lm_portal: 'Портал Разлома',
    lm_shop: 'Войти в хижину',
    lm_chest: 'Сундук с уловом',
    lm_fisherman: 'Поговорить с Барнаби',
    lm_pier_sign: 'Шансы поимки',
    lm_boat_board: 'Сесть в лодку',
    lm_boat_buy: 'Купить лодку ({c} зол.)',
    lm_boat_moor: 'Пришвартовать лодку',
    lm_winch_config: 'Настроить автоудочку',
    lm_winch_build: 'Поставить автоудочку',
    lm_cabin_exit: 'Выйти на улицу',
    lm_cabin_tv: 'Телевизор и радио',
    lm_cabin_window: 'Выглянуть в окно',
    lm_cabin_clock: 'Часы (+3.5 часа)',
    lm_cabin_chest: 'Ларь с уловом',
    lm_cabin_aquarium: 'Аквариум',
    lm_cabin_workbench: 'Верстак',
    lm_cabin_bestiary: 'Бестиарий',
    lm_cabin_leaderboard: 'Полка с кубками (Топ)',
    // Leaderboard
    lb_title: 'Доска рекордов — Топ по золоту',
    lb_nick_label: 'Ник рыбака:',
    lb_save_nick: 'Сохранить',
    lb_default_nick: 'Рыбак_Разлома',
    lb_my_summary: 'Твоё место: #{rank} · Всего золота: {gold}',
    lb_col_angler: 'Участник',
    lb_col_gold: 'Всего золота',
    lb_col_species: 'Видов',
    lb_you: 'ты',
    lb_footer_note: 'Рейтинг считает всё заработанное золото. При публикации на Пикабу таблица автоматически синхронизируется с общим топом игроков.',
    // Bait Popover
    bait_title: 'Выбор наживки',
    bait_stats: 'Удача +{l}% • Клёв +{b}%',
    bait_unlock: 'Откроется на {lvl} ур. наживки',
    // Toasts
    toast_sold_all: 'Продано {c} шт. за +{g} зол.',
    toast_salvaged: 'Разобрано {c} хлама → +{s} лома',
    toast_accepted_quest: 'Задание взято: «{t}»',
    toast_turned_in: 'Задание выполнено: «{t}»! +{g} зол.',
    toast_quest_ready: 'Задание готово: «{t}» — сдай его Барнаби!',
    toast_equipped_bait: 'Выбрана наживка: {n}',
    toast_biome_shift: 'Переход в локацию «{n}»',
    toast_boat_board: 'Ты в лодке! Плыви на WASD и забрасывай на глубине.',
    toast_boat_bought: 'Лодка куплена за 5 000 зол.! Плыви на WASD и лови в Бездне!',
    toast_boat_bought_ribbon: 'Лодка куплена!',
    toast_boat_need_gold: 'Нужно {c} зол., чтобы купить лодку!',
    toast_boat_moor: 'Лодка пришвартована у пирса',
    toast_boat_moored: 'Лодка пришвартована у пирса',
    toast_boat_far: 'Подплыви ближе к пирсу, чтобы сойти на берег',
    toast_boat_need_pier: 'Подплыви ближе к пирсу, чтобы сойти на берег',
    toast_wait_bite: 'Подожди поклёвки (или нажми WASD, чтобы смотать удочку)',
    toast_line_snap: 'Леска порвалась! Во время красной вспышки отпускай ПРОБЕЛ.',
    toast_line_snapped: 'Леска порвалась! Во время красной вспышки отпускай ПРОБЕЛ.',
    toast_fish_escaped: 'Рыба ({r}) сорвалась — улучши удочку и катушку!',
    toast_entered_cabin: 'Вы вошли в хижину рыбака',
    toast_stepped_outside: 'Вы вышли на берег: {n}',
    toast_autocatch_collected: 'Собрано {c} шт. с автоудочки (на {g} зол.)',
    toast_nick_saved: 'Ник «{n}» сохранён в рейтинге!',
    toast_cup_bought: 'Кубок «{n}» выставлен на полку! (+{b}% к золоту)',
    toast_walking_pier: 'Идём к пирсу...',
    toast_crate_empty: 'Ящик автоудочки пока пуст',
    toast_radio_muted: 'Звук выключен',
    toast_radio_on: 'Звук включён',
    toast_window_view: 'На улице: День {d} • {w} ({t})',
    toast_found_key: 'Найден ключ: {n}! (+1 ключ)',
    toast_found_chest: 'Выловлен сундук: {n}! Открой его в хижине.',
    toast_found_map: '{n} показала Золотой водоворот сокровищ!',
    toast_rain_start: 'Пошёл тёплый дождь — сомы и угри клюют активнее!',
    toast_rain_end: 'Дождь закончился, небо прояснилось',
    toast_aq_full: 'Аквариум заполнен (5/5) — сначала убери одну рыбу.',
    toast_aq_added: 'Рыба добавлена в аквариум!',
    toast_aq_removed: 'Рыба убрана из аквариума.',
    unit_kg: 'кг',
    unit_gold: 'зол.',
  },
  en: {
    page_title: 'Riftwater Cove — 16-Bit Fishing Idle-RPG',
    day_n: 'Day {n}',
    keys_label: 'Keys:',
    scrap_label: 'Scrap:',
    energy_tag: 'EN',
    qa_tester: 'QA TESTER',
    qa_title: 'ANIMATION TESTER',
    qa_catches: 'CATCH ANIMATIONS',
    qa_systems: 'SYSTEMS & EFFECTS',
    qa_play_all: 'Play All',
    qa_minigame: 'Game Boy',
    qa_levelup: 'Level Up',
    qa_fill_chest: 'Fill Chest',
    qa_weather: 'Weather',
    qa_reset: 'Reset Progress',
    qa_reset_confirm: 'Confirm Reset',
    active_quests: 'ACTIVE QUESTS',
    hqt_empty: 'Talk to Old Barnaby by the cabin to accept fishing quests.',
    hqt_ready: 'READY — Return to Barnaby',
    mg_header: 'DOT MATRIX · REEL BOY',
    mg_pull: 'PULL!',
    mg_hold: 'HOLD!',
    mg_ease: 'EASE!',
    mg_release: 'RELEASE!',
    mg_danger: 'DANGER!',
    mg_hint: 'HOLD SPACE / LMB',
    mg_hint_release: 'RELEASE SPACE!',
    mg_steady: 'Steady line tension',
    mg_reeling: 'Reeling in smoothly!',
    mg_slipping: 'Keep fish inside the green bar!',
    mg_thrash: 'BOSS THRASH! RELEASE LINE!',
    zone_0: 'Shallows',
    zone_1: 'Mid-Water',
    zone_2: 'Deep Sea',
    zone_3: 'Abyssal',
    cinema_continue: 'CLICK OR PRESS SPACE TO CONTINUE',
    cinema_catch: 'CATCH',
    marquee_singularity: 'SINGULARITY',
    marquee_paradox: 'PARADOX',
    marquee_eldritch: 'ELDRITCH',
    marquee_chrono: 'CHRONO',
    marquee_celestial: 'CELESTIAL',
    marquee_mythic: 'MYTHIC CATCH',
    marquee_legendary: 'LEGENDARY CATCH',
    marquee_coastal: 'COASTAL FIND',
    marquee_epic: 'EPIC CATCH',
    marquee_rare: 'RARE CATCH',
    marquee_uncommon: 'UNCOMMON CATCH',
    marquee_common: 'CAUGHT',
    ed_foil: 'FOIL',
    ed_holo: 'HOLO',
    ed_polychrome: 'POLYCHROME',
    ed_negative: 'NEGATIVE',
    ed_eldritch: 'ELDRITCH',
    ed_paradox: 'PARADOX',
    ed_singularity: 'SINGULARITY',
    catch_key: '+1 KEY',
    catch_chest: 'LOCKED CHEST',
    catch_map: 'TREASURE MAP!',
    shop_title: "Angler's Cabin — Tackle, Market & Bestiary",
    tab_sell: 'Market',
    tab_chest: 'Chest',
    tab_rods: 'Rods',
    tab_upgrades: 'Tackle',
    tab_workbench: 'Workbench',
    tab_codex: 'Bestiary',
    chest_intro: 'All your caught fish and sunken artifacts are stored here. Lock specimens needed for Workbench recipes so they are never sold accidentally.',
    chest_filter_all: 'All',
    chest_filter_fish: 'Fish',
    chest_filter_art: 'Artifacts',
    chest_filter_locked: 'Locked ★',
    chest_empty: 'Your chest is empty. Cast from the pier to haul your first catch!',
    chest_lock_btn: 'Keep',
    chest_unlock_btn: 'Kept ★',
    lm_cabin_rods: 'Rod Rack',
    hud_menu_btn: 'MENU',
    mm_title: 'Riftwater Cove',
    mm_subtitle: 'Six coastal biomes, 150 species, and a tackle workbench',
    mm_continue: 'Continue',
    mm_start: 'Start Game',
    mm_new_game: 'New Game',
    mm_new_confirm: 'Reset save?',
    mm_guide: 'How to Play',
    mm_sound_on: 'Sound: on',
    mm_sound_off: 'Sound: off',
    mm_footer: '<kbd>WASD</kbd> move · <kbd>SPACE</kbd> / <kbd>LMB</kbd> cast · <kbd>E</kbd> interact',
    tut_badge: 'TUTORIAL {cur}/4',
    tut_skip: 'Skip',
    tut_done_btn: 'Got it!',
    tut_step_1_title: 'Cast Your Line',
    tut_step_1_body: 'Walk to the wooden pier (WASD or click), then hold SPACE or LMB on the water to cast your rod.',
    tut_step_2_title: 'Reel It In',
    tut_step_2_body: 'When a fish bites, hold SPACE / LMB to keep it inside the green bar. Release during red thrash warnings!',
    tut_step_3_title: 'Visit the Cabin',
    tut_step_3_body: 'Press [E] at the cabin door. Sell catches at the Market, and craft stronger rods & tackle from specific fish at the Workbench.',
    tut_step_4_title: 'Quests & Portals',
    tut_step_4_body: 'Take quests from Old Barnaby outside (rare chance for a secret rod!). Discover 5 species to unlock the next biome at the Rift Portal.',
    wb_intro: 'Catch the exact fish species and sunken trophies shown below to craft the next tier of gear. Darkened silhouettes show what you still need in your cooler.',
    wb_cat_rod: 'Rods',
    wb_cat_reel: 'Reels',
    wb_cat_line: 'Lines',
    wb_cat_bait: 'Baits',
    wb_crafted_badge: 'CRAFTED ✓',
    wb_craft_now: 'Craft Now',
    wb_go_workbench: 'Workbench →',
    wb_need_ing: 'Required Catch:',
    gear_cat_reel: 'Reels',
    gear_cat_line: 'Lines',
    gear_cat_bait: 'Baits',
    gear_intro: 'Craft stronger reels, fishing lines, and baits using caught fish, sunken artifacts, and gold — then swap your loadout freely.',
    gear_craft_btn: 'Craft',
    gear_need_res: 'Need Resources',
    gear_equip_btn: 'Equip',
    gear_equipped_btn: 'Equipped ★',
    gear_slot_rod: 'Rod',
    gear_slot_reel: 'Reel',
    gear_slot_line: 'Line',
    gear_slot_bait: 'Bait',
    stat_cast: 'Cast Range',
    stat_bite: 'Bite Wait',
    stat_luck: 'Luck',
    stat_control: 'Zone / Pull',
    stat_value: 'Value / Str.',
    unit_sec: 's',
    unit_m: 'm',
    hud_stats_title: 'STATS',
    hud_stats_btn: 'STATS',
    hud_stats_more: 'Details',
    hud_stats_less: 'Compact',
    hud_stats_hide: 'Hide',
    hud_stats_base: 'Base',
    hud_stats_specials: 'Active Perks:',
    hud_stats_none: 'None yet (starter loadout)',
    req_fish_any: 'Fish: {have}/{need}',
    req_fish_tier: '{tier}+ Fish: {have}/{need}',
    req_artifact: 'Artifact: {have}/{need}',
    req_gold: '{need}g',
    toast_gear_crafted: 'Crafted & equipped "{n}"!',
    toast_gear_equipped: 'Equipped "{n}"',
    rods_intro: 'Collect 20 unique rods: craft them from fish, artifacts & gold, unlock via Bestiary milestones, or fish ultra-rare relics from the water.',
    rods_filter_all: 'All (20)',
    rods_filter_shop: 'Craft',
    rods_filter_bestiary: 'Bestiary',
    rods_filter_drop: 'Fished Up',
    rods_filter_npc: 'NPC Quests',
    rod_src_shop: 'CRAFT',
    rod_src_bestiary: 'BESTIARY',
    rod_src_drop: 'FISHED UP',
    rod_src_npc: 'BARNABY GIFT',
    rod_buy: 'Craft',
    rod_equip: 'Equip',
    rod_equipped: 'Equipped ★',
    rod_locked_bestiary: 'Bestiary: {c}/{req} species',
    rod_locked_drop: 'Rare catch from water',
    rod_locked_npc: 'Rare quest gift',
    toast_rod_bought: 'Crafted & equipped "{n}"!',
    toast_rod_equipped: 'Equipped rod: "{n}"',
    toast_rod_bestiary: 'Bestiary Rod Unlocked: "{n}"!',
    toast_rod_fished: 'INCREDIBLE! Fished up unique rod: "{n}"!',
    toast_rod_npc: 'RARE GIFT! Old Barnaby gifted you "{n}"!',
    speech_npc_rod_gift: 'You have earned a true sailor\'s trust! Take my prized "{n}" — may it haul legends for you!',
    ice_title: 'ICE COOLER & HARBOR SCALE',
    haul_value: 'Haul Value:',
    weight_label: 'Weight:',
    btn_salvage: 'Salvage Junk -> Scrap',
    btn_sell_all: 'Sell All Fish',
    sort_label: 'Sort:',
    sort_rarity_desc: 'Rarity ▼',
    sort_rarity_asc: 'Rarity ▲',
    sort_gold_desc: 'Gold ▼',
    sort_weight_desc: 'Weight ▼',
    sort_newest: 'Newest',
    ice_caption: 'CRUSHED ICE BED · SELECT A CATCH TO WEIGH',
    ice_empty: 'Ice cooler is empty. Cast off the pier or sail your rowboat!',
    scale_header: "HARBOR BUYER'S SCALE",
    scale_empty_tier: 'EMPTY',
    scale_empty_name: 'Scale is empty',
    scale_empty_sub: 'Catch fish off the pier to weigh & sell them here.',
    scale_offer: "BUYER'S OFFER",
    scale_keep: 'Keep',
    scale_unlock: 'Unlock',
    scale_sell: 'Sell',
    scale_locked: 'Locked',
    scale_sub_junk: 'Sunken junk — worth a few coins',
    scale_sub_locked: 'Protected on ice — unlock to sell',
    scale_sub_fresh: 'Fresh harbor catch ready for the buyer',
    wb_chests_head: 'Locked Sunken Chests',
    wb_recipes_head: 'Scrap Crafting Workbench',
    wb_empty_chests: 'No locked chests right now. Fish in deep shelves or Treasure Whirlpools!',
    wb_keys: 'Chest Keys:',
    wb_scrap: 'Scrap Parts:',
    wb_winch_kits: 'Winch Gear Kits:',
    wb_junk: 'Junk in Basket:',
    wb_chest_sub: 'Contains Gold, Scrap & Rare Tackle',
    wb_unlock_key: 'Unlock (1 Key)',
    wb_need_key: 'Need 1 Key',
    wb_craft: 'Craft ({n} Scrap)',
    wb_cost_scrap: 'Cost: {n} Scrap',
    upg_maxed: 'MAXED',
    upg_buy: 'Upgrade ({n}g)',
    upg_lvl_prefix: 'Lv {lvl}/{max}',
    equip_rod: 'Rod Tier {n}',
    equip_reel: 'Reel Tier {n}',
    equip_hook: 'Hook Tier {n}',
    equip_spool: 'Spool Tier {n}',
    codex_kicker: 'FIELD ALMANAC & ACHIEVEMENT BOOK',
    codex_discovered: '{c} / {t} DISCOVERED',
    codex_total_caught: 'Total Caught: {n}',
    codex_record: 'Record: {w} kg',
    codex_record_none: 'Record: —',
    codex_all: 'All',
    codex_caught: 'Caught',
    codex_missing: 'Missing',
    codex_order_desc: 'Order: Rare ▼',
    codex_order_asc: 'Order: Rare ▲',
    codex_all_classes: 'ALL CLASSES',
    codex_complete: 'COMPLETE ★',
    codex_undiscovered: 'Undiscovered',
    codex_best: 'Best: {w} kg',
    codex_spot_caught: 'Caught {c}× • Best Weight: {w} kg • Base Value: {g}g • Class: {t}',
    codex_spot_missing: 'Undiscovered {t} specimen • Hint: Fish around {z}',
    codex_empty: 'No specimens match this filter yet. Cast your line to discover more!',
    odds_title: 'Pier Catch Odds · Live Drop Rates',
    odds_luck: 'Luck: ×{v}',
    odds_tab_fish: 'Biome Fish',
    odds_tab_chances: 'Odds & Depth',
    odds_bait: 'Bait: {name} (Lv{lvl})',
    odds_reel: 'Reel Lv{lvl}',
    odds_biome_fish_head: 'Native Fish in This Biome · Where & When to Catch ({c} species)',
    odds_biome_mult: 'Gold Mult: ×{m}',
    aq_title: 'Cabin Aquarium · Live Showcase',
    aq_hint: 'Choose up to <strong>5</strong> discovered fish species to swim live inside your cabin aquarium.',
    aq_bar_left: 'SWIMMING IN TANK: {c} / 5',
    aq_bar_right: 'CLICK FISH TO ADD / REMOVE',
    aq_in_tank: '★ IN TANK',
    aq_place: '+ PLACE',
    tv_title: 'Cabin TV & Marine Radio',
    tv_ch1_btn: 'Weather Report',
    tv_ch2_btn: 'Lucky Catch',
    tv_radio_btn: 'Toggle Audio',
    tv_ch1_tag: 'CH 1 · HARBOR WEATHER · DAY {d}',
    tv_ch1_text: 'Current conditions outside Riftwater Cove: {w} ({t}). Calm winds favor shallow & mid-water bites; use the Ship Clock on the wall to skip ahead to Sunset or Starry Night for nocturnal catches.',
    tv_ch2_tag: "CH 2 · ANGLER'S LUCKY REPORT",
    tv_ch2_text: "Today's spotlight species is the {name} ({tier}). Cast into mid or deep waters with upgraded bait to track it down for your Bestiary & Aquarium.",
    tv_ch2_fallback: 'Tight lines, angler! Keep checking Old Barnaby outside for fresh harbor quests.',
    npc_title: 'Old Barnaby · Harbor Angler',
    npc_tip_title: 'BEST CATCHES FOR THIS WEATHER',
    npc_to_quests: "View Fisherman's Quests →",
    npc_back: '← Weather Chat',
    npc_quests_hint: 'Accept quests here and return to Old Barnaby to turn them in!',
    npc_accept: 'Accept Quest',
    npc_turnin: 'Turn In & Claim',
    npc_in_progress: 'In Progress',
    npc_active_badge: 'ACTIVE',
    npc_ready_badge: 'READY',
    npc_new_badge: 'NEW',
    speech_sunny: 'Clear skies over the cove. Calm turquoise water keeps shallow and mid-depth fish active right off the pier.',
    speech_night_rain: 'Heavy night rain is turning over the deeper shelf. Rare and nocturnal fish move closer to the pier in this weather.',
    speech_rain: 'Warm rain breaks up the surface glare. Shy mid-water fish bite much faster while the water is rippling.',
    speech_night: 'Starry night over the cove. Deep-water species rise past the end of the planks once the sun drops.',
    speech_sunset: 'Golden sunset is peak feeding hour. Mid-water schools push toward the shallows before dark.',
    speech_dawn: 'Cool morning mist along the bank. Trout, perch, and early risers feed close to the reeds.',
    speech_turnin: 'Good haul. Here is your coin and supplies — check the board when you want another job.',
    tip_sunny: 'ACTIVE IN SUNNY WEATHER',
    tip_night_rain: 'ACTIVE IN NIGHT RAIN',
    tip_rain: 'ACTIVE IN WARM RAIN',
    tip_night: 'ACTIVE AT NIGHT',
    tip_sunset: 'ACTIVE AT SUNSET',
    tip_dawn: 'ACTIVE AT DAWN',
    portal_title: 'Runic Rift Portal — Biome Shift',
    portal_subtitle: 'Log unique catches, ancient monsters, and sunken artifacts to attune the runic archway to deeper realms.',
    portal_current: 'Current Biome',
    portal_shift: 'Shift to {name}',
    portal_locked: 'Locked',
    portal_attuned: 'Attuned ({c}/{t} logged)',
    winch_title: 'Shore Auto-Rod',
    winch_construct_title: 'Construct Shore Auto-Rod',
    winch_construct_desc: 'Anchors an automatic fishing rod on the shoreline bank to haul idle catches while you fish.',
    winch_tier_title: 'Auto-Rod Mechanism — Tier {t}/3',
    winch_tier_desc: 'Max speed at Tier 3 is capped at 1 fish/min. Epic and unique fish require manual fishing.',
    winch_spec_rate: 'Catch interval: 1 fish every {s}s (hard cap: 60s)',
    winch_spec_odds: 'Rare chance heavily reduced (−80%). Epic & higher: 0% (manual only).',
    winch_build_kit: 'Build (1 Gear Kit)',
    winch_build_gold: 'Build ({c}g)',
    winch_upg_kit: 'Upgrade (1 Gear Kit)',
    winch_upg_gold: 'Upgrade ({c}g)',
    winch_max: 'MAX TIER',
    winch_mode_head: 'Select Auto-Rod Specialization:',
    guide_title: "Angler's Field Manual",
    guide_row_1: '<strong>Controls &amp; Rowboat:</strong> Move with <kbd>WASD</kbd> or click, interact with <kbd>E</kbd>. Cast &amp; reel with <kbd>SPACE</kbd> or <kbd>LMB</kbd>. Board the <strong>Rowboat</strong> at the south pier edge to reach deep waters!',
    guide_row_2: '<strong>Tension Minigame:</strong> Keep the fish inside the green bar. When a red <strong>Boss Thrash</strong> flashes, briefly <strong>release SPACE</strong> so your line holds!',
    guide_row_3: '<strong>Workbench &amp; 4 Gear Slots:</strong> Enter the Cabin (<kbd>E</kbd>). <strong>Line</strong> boosts cast range &amp; strength, <strong>Reel</strong> widens safe zone &amp; pull, <strong>Bait</strong> speeds up bites &amp; luck. Craft next-tier gear at the <strong>Workbench</strong> from specific fish &amp; relics.',
    guide_row_4: '<strong>20 Unique Rods:</strong> Craft progression rods at the Workbench, unlock 7 via Bestiary milestones, fish 4 ultra-rare rods straight from water, and earn 2 rare gifts from <strong>Old Barnaby</strong> on quest turn-ins!',
    guide_row_5: '<strong>6 Biomes &amp; Auto-Rod:</strong> Discover species to attune the <strong>Rift Portal</strong> to new biomes with native fish and higher gold payouts. Build a Shore <strong>Auto-Rod</strong> on any bank once you save enough gold.',
    toast_walk_to_cast: 'Walk onto the pier, shoreline, or rowboat to cast',
    toast_bullseye_treasure: 'Bullseye! Cast landed inside the Golden Treasure Whirlpool!',
    toast_bullseye_frenzy: 'Great cast! Landed inside a Boiling Feeding Frenzy!',
    toast_crate_empty: 'Auto-Rod crate is empty — wait for it to haul a catch',
    toast_crate_collected: 'Collected {c} Auto-Caught items ({g}g value)',
    toast_sold_kept_wb: 'Sold {c} items for +{g}g (Workbench fish kept safe)',
    wb_badge_market: 'CRAFT',
    wb_hint_rain: 'Rain',
    wb_hint_night: 'Night',
    wb_hint_artifact: 'Relic',
    lm_portal: 'Rift Portal',
    lm_shop: "Enter Angler's Cabin",
    lm_chest: 'Loot Chest',
    lm_fisherman: 'Talk to Old Barnaby',
    lm_pier_sign: 'Catch Odds Board',
    lm_boat_board: 'Board Wooden Rowboat',
    lm_boat_buy: 'Buy Rowboat ({c}g)',
    lm_boat_moor: 'Moor Rowboat on Pier',
    lm_winch_config: 'Configure Shore Auto-Rod',
    lm_winch_build: 'Build Shore Auto-Rod',
    lm_cabin_exit: 'Exit Cabin',
    lm_cabin_tv: 'TV & Marine Radio',
    lm_cabin_window: 'Check Weather Window',
    lm_cabin_clock: 'Ship Clock (+3.5 Hours)',
    lm_cabin_chest: 'Ice Cooler Chest',
    lm_cabin_aquarium: 'Cabin Aquarium',
    lm_cabin_workbench: 'Upgrade Workbench',
    lm_cabin_bestiary: 'Bestiary Almanac',
    lm_cabin_leaderboard: 'Trophy Shelf (Ranking)',
    lb_title: 'Harbor Leaderboard — Gold Ranking',
    lb_nick_label: 'Angler Nick:',
    lb_save_nick: 'Save',
    lb_default_nick: 'Rift_Angler',
    lb_my_summary: 'Your Rank: #{rank} · Total Gold: {gold}',
    lb_col_angler: 'Angler',
    lb_col_gold: 'Total Gold',
    lb_col_species: 'Species',
    lb_you: 'you',
    lb_footer_note: 'Ranks anglers by total gold earned. Automatically syncs with the live Pikabu/server board when deployed.',
    bait_title: 'Tackle Pouch — Select Bait',
    bait_stats: 'Luck +{l}% • Bite +{b}%',
    bait_unlock: 'Unlocks at Bait Lv{lvl}',
    toast_sold_all: 'Sold {c} items for +{g}g',
    toast_salvaged: 'Salvaged {c} Junk into +{s} Scrap!',
    toast_accepted_quest: 'Accepted Quest: "{t}"',
    toast_turned_in: 'Turned In "{t}"! +{g}g',
    toast_quest_ready: 'Quest Ready: "{t}" — Return to Old Barnaby!',
    toast_equipped_bait: 'Equipped Bait: {n}',
    toast_biome_shift: 'Rift attuned — Shifted to {n}',
    toast_boat_board: 'Aboard Rowboat — Sail with WASD & cast into deep waters!',
    toast_boat_bought: 'Rowboat purchased for 5,000g! Sail with WASD into deep waters!',
    toast_boat_bought_ribbon: 'Rowboat Purchased!',
    toast_boat_need_gold: 'You need {c}g to buy the Rowboat!',
    toast_boat_moor: 'Moored Rowboat at the pier',
    toast_boat_moored: 'Moored Rowboat at the pier',
    toast_boat_far: 'Row back to the wooden pier to disembark',
    toast_boat_need_pier: 'Row back to the wooden pier to disembark',
    toast_wait_bite: 'Wait a moment for the fish to bite (or walk with WASD to reel back)',
    toast_line_snap: 'Line snapped during Boss Thrash — release SPACE when red warning flashes!',
    toast_line_snapped: 'Line snapped during Boss Thrash — release SPACE when red warning flashes!',
    toast_fish_escaped: '{r} catch broke free — upgrade Rod & Reel!',
    toast_entered_cabin: "Entered Angler's Cabin",
    toast_stepped_outside: 'Stepped outside onto {n}',
    toast_autocatch_collected: 'Collected {c} Auto-Caught items ({g}g value)',
    toast_nick_saved: 'Nickname "{n}" saved to leaderboard!',
    toast_cup_bought: '"{n}" placed on shelf! (+{b}% gold value)',
    toast_walking_pier: 'Walking to the pier...',
    toast_crate_empty: 'Autocatch crate is empty right now',
    toast_radio_muted: 'Marine Radio: Audio Muted',
    toast_radio_on: 'Marine Radio: Audio On',
    toast_window_view: 'Window View: Day {d} • {w} ({t})',
    toast_found_key: 'Found {n}! (+1 Chest Key)',
    toast_found_chest: "Hauled up {n}! Unlock it inside Angler's Cabin",
    toast_found_map: '{n} revealed a Golden Treasure Whirlpool!',
    toast_rain_start: 'Warm rain begins — Catfish & Eels are biting!',
    toast_rain_end: 'The skies cleared up',
    toast_aq_full: 'Aquarium is full (5/5) — remove a fish first.',
    toast_aq_added: 'Placed fish into Cabin Aquarium!',
    toast_aq_removed: 'Removed fish from Cabin Aquarium.',
    unit_kg: 'kg',
    unit_gold: 'g',
  },
};

export function t(key, vars = null) {
  const dict = UI_STRINGS[currentLang] || UI_STRINGS.ru;
  let str = dict[key] ?? UI_STRINGS.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function tUpgradeStat(track, lvl) {
  if (currentLang !== 'ru') return track.statFormat(lvl);
  if (track.id === 'reelStrength') {
    return `Зелёная зона +${(lvl - 1) * 9}% • Тяга +${(lvl - 1) * 14}%`;
  }
  if (track.id === 'castRange') {
    const zone = lvl >= 6 ? 'Бездна' : lvl >= 4 ? 'Глубина' : lvl >= 2 ? 'Средняя вода' : 'Мелководье';
    return `Дальность: ${Math.round(7 + lvl * 1.45)} м (${zone})`;
  }
  if (track.id === 'baitPotency') {
    return `Удача ×${(1 + (lvl - 1) * 0.45).toFixed(2)} • Клёв +${(lvl - 1) * 10}%`;
  }
  if (track.id === 'autoEfficiency') {
    return `Ларь: ${15 + (lvl - 1) * 8} • Скорость +${(lvl - 1) * 10}%`;
  }
  return track.statFormat(lvl);
}

const RARITY_RU = {
  junk: 'Хлам',
  common: 'Обычная',
  uncommon: 'Необычная',
  rare: 'Редкая',
  epic: 'Эпическая',
  artifact: 'Находка',
  legendary: 'Легендарная',
  mythic: 'Мифическая',
  ancient: 'Древняя',
  relic: 'Реликвия',
  celestial: 'Небесная',
  chrono: 'Хроно',
  eldritch: 'Древний ужас',
  paradox: 'Парадокс',
  singularity: 'Сингулярность',
};

export function tRarity(rarityId, fallback = '') {
  if (currentLang === 'ru' && RARITY_RU[rarityId]) return RARITY_RU[rarityId];
  return fallback || rarityId;
}

const SIZE_RU = {
  TINY: 'МАЛ',
  MED: 'СРЕД',
  GIANT: 'ГИГАНТ',
  ROYAL: 'ТРОФЕЙ',
  RELIC: 'НАХОДКА',
  SCRAP: 'ХЛАМ',
};

export function tSizeShort(short) {
  if (currentLang === 'ru' && SIZE_RU[short]) return SIZE_RU[short];
  return short || '';
}

const WEATHER_RU = {
  'Sunny': 'Солнечно',
  'Warm Rain': 'Тёплый дождь',
  'Golden Sunset': 'Закат',
  'Starry Night': 'Звёздная ночь',
  'Night Rain': 'Ночной дождь',
  'Morning Dawn': 'Рассвет',
  'Misty Dawn': 'Утренний туман',
};

export function tWeather(label) {
  if (currentLang === 'ru' && WEATHER_RU[label]) return WEATHER_RU[label];
  return label || '';
}

const BIOME_RU = {
  peninsula: {
    name: 'Солнечный полуостров',
    description: 'Уютный сосновый берег с чистым бирюзовым мелководьем и глубокой бухтой.',
    unlockHint: 'Стартовая локация',
  },
  marsh: {
    name: 'Туманные болота',
    description: 'Мшистый берег с плакучими ивами, светящимися грибами и тёмной болотной водой.',
    unlockHint: 'Открой 3 вида рыб',
  },
  fjord: {
    name: 'Ледяной фьорд',
    description: 'Заснеженный северный берег с елями в инее, льдинами и холодной синей водой.',
    unlockHint: 'Открой 8 видов (или 1 Эпическую рыбу)',
  },
  atoll: {
    name: 'Коралловый атолл',
    description: 'Тёплый песчаный пляж с пальмами, цветами гибискуса и яркой коралловой лагуной.',
    unlockHint: 'Открой 14 видов (или 1 Легендарную рыбу)',
  },
  chasm: {
    name: 'Раскалённый разлом',
    description: 'Вулканический базальтовый берег с янтарными кристаллами и горячей лагуной.',
    unlockHint: 'Открой 20 видов (или 1 Легендарную рыбу)',
  },
  void: {
    name: 'Бездна Пустоты',
    description: 'Древнее рунное святилище у звёздного моря с аметистами и гигантскими тенями на глубине.',
    unlockHint: 'Открой 28 видов (или 1 Мифическую рыбу)',
  },
};

export function tBiome(biome) {
  if (!biome) return { name: '', description: '', unlockHint: '' };
  if (currentLang === 'ru' && BIOME_RU[biome.id]) {
    return BIOME_RU[biome.id];
  }
  return { name: biome.name, description: biome.description, unlockHint: biome.unlockHint };
}

const UPGRADE_RU = {
  reelStrength: {
    name: 'Удочка, катушка и леска',
    description: 'Делает зелёную зону шире, помогает выдерживать рывки боссов и вытягивать крупную рыбу.',
  },
  castRange: {
    name: 'Крючок и дальность заброса',
    description: 'Позволяет забрасывать дальше — до средней глубины, впадины и самой Бездны.',
  },
  baitPotency: {
    name: 'Наживки и приманки',
    description: 'Открывает новые приманки и заметно повышает шанс поймать редкую и легендарную рыбу.',
  },
  autoEfficiency: {
    name: 'Автоудочка и ларь',
    description: 'Увеличивает запас места под улов и ускоряет работу береговой автоудочки.',
  },
};

export function tUpgrade(track) {
  if (currentLang === 'ru' && UPGRADE_RU[track.id]) return UPGRADE_RU[track.id];
  return { name: track.name, description: track.description };
}

const BAIT_RU = {
  worm: 'Красный червь',
  grub: 'Древесная личинка',
  firefly: 'Светлячок',
  feather1: 'Перьевая мушка',
  feather2: 'Сумеречное перо',
  spoon: 'Серебряная блесна',
  lure: 'Тигровый воблер',
  moth: 'Звёздный мотылёк',
  nebula: 'Червь туманности',
  clockfish: 'Хроно-малёк',
  glitch: 'Призма Парадокса',
};

export function tBait(bait) {
  if (!bait) return '';
  if (currentLang === 'ru' && BAIT_RU[bait.id]) return BAIT_RU[bait.id];
  return bait.name;
}

const QUEST_RU = {
  any_fish: { title: 'Улов для таверны', desc: 'Поймай 3 свежие рыбы любого вида для трактирщика.' },
  rare_fish: { title: 'Приз коллекционера', desc: 'Поймай 2 редкие (или выше) рыбы на средней глубине или в бездне.' },
  cleanup_junk: { title: 'Уборка побережья', desc: 'Вылови 2 предмета затонувшего хлама со дна бухты.' },
  giant_catch: { title: 'Рыбацкая байка', desc: 'Поймай 1 гигантскую или королевскую рыбу.' },
  artifact_hunt: { title: 'Заказ антиквара', desc: 'Найди 1 затонувший артефакт или прибрежную реликвию.' },
  // Legacy aliases for older saves
  catch_any: { title: 'Улов для таверны', desc: 'Поймай 3 свежие рыбы любого вида для трактирщика.' },
  catch_uncommon: { title: 'Приз коллекционера', desc: 'Поймай 2 редкие (или выше) рыбы на средней глубине или в бездне.' },
};

export function tQuest(q) {
  if (!q) return { title: '', desc: '' };
  if (currentLang === 'ru' && QUEST_RU[q.type]) return QUEST_RU[q.type];
  return { title: q.title, desc: q.desc };
}

const RECIPE_RU = {
  craft_chum: { name: 'Прикормка для рыбы', desc: 'Создаёт кипящий косяк у пирса (×1.85 к удаче на 65 сек).' },
  craft_key: { name: 'Ключ-отмычка', desc: 'Смастерить +1 ключ для открытия затонувших сундуков.' },
  craft_winch_kit: { name: 'Набор для автоудочки', desc: 'Позволяет бесплатно улучшить автоудочку без траты золота.' },
  craft_lure_boost: { name: 'Набор редких блёсен', desc: '+1 уровень наживок (или +180 зол., если уже максимум).' },
};

export function tRecipe(rec) {
  if (currentLang === 'ru' && RECIPE_RU[rec.id]) return RECIPE_RU[rec.id];
  return { name: rec.name, desc: rec.desc };
}

const DRONE_MODE_RU = {
  speed: { name: 'Быстрая ловля', desc: 'Частый клёв на мелководье и средней глубине.' },
  deep: { name: 'Глубокий заброс', desc: 'Медленнее, но достаёт редкую и эпическую рыбу.' },
  treasure: { name: 'Поиск сокровищ', desc: 'В 3 раза выше шанс находок со дна, ключей и хлама.' },
};

export function tDroneMode(m) {
  if (currentLang === 'ru' && DRONE_MODE_RU[m.id]) return DRONE_MODE_RU[m.id];
  return { name: m.name, desc: m.desc };
}

const ITEM_NAME_RU = {
  // Low-level coastal relics (15)
  'Tarnished Bronze Coin': 'Потускневшая бронзовая монета',
  'Rusted Iron Key': 'Ржавый железный ключ',
  'Weathered Brass Compass': 'Старый латунный компас',
  'Corked Drift Bottle': 'Бутылка с пробкой',
  'Barnacle Amphora Shard': 'Осколок амфоры в ракушках',
  'Carved Sailor Pipe': 'Резная трубка моряка',
  'Tarnished Coat Button': 'Тусклая пуговица с кителя',
  'Dull Silver Band': 'Потёртое серебряное кольцо',
  'Iron Mooring Cleat': 'Железная швартовая утка',
  'Patina Harbor Bell': 'Старый медный колокольчик',
  'Spiral Sea-Snail Shell': 'Спиральная ракушка',
  'Frosted Sea-Glass Pebble': 'Матовое морское стёклышко',
  'Cracked Pocket Watch': 'Треснувшие карманные часы',
  'Sunken Clay Jug': 'Затонувший глиняный кувшин',
  'Waterlogged Coin Pouch': 'Промокший кошелёк с монетами',
  // Common & Uncommon fish
  'River Darter': 'Речной дартер',
  'Yellow Perch': 'Жёлтый окунь',
  'Brook Trout': 'Ручьевая форель',
  'Silver Creek Trout': 'Серебристая форель',
  'Spotted Chub': 'Пятнистый голавль',
  'Olive Smallmouth': 'Оливковый басс',
  'Pond Rudd': 'Прудовая краснопёрка',
  'Silver Bream': 'Серебряный лещ',
  'Striped Sun-Bass': 'Полосатый солнечник',
  'Largemouth Bass': 'Большеротый окунь',
  'Bronze Tench': 'Бронзовый линь',
  'Marbled Loach': 'Мраморный вьюн',
  'Mirror Carp': 'Зеркальный карп',
  'Wild Mud-Carp': 'Дикий сазан',
  'Whiskered Bull-Catfish': 'Усатый сом',
  'Silver Bait-Minnow': 'Серебряный гольян',
  'Emerald Shiner': 'Изумрудная уклейка',
  'Rainbow Dace': 'Радужный елец',
  'Dusky Creek-Perch': 'Сумеречный ёрш',
  'Pumpkinseed Sunfish': 'Солнечный окунь',
  'Turquoise Gill': 'Бирюзовый лещ',
  'Neon Azure Tetra': 'Неоновая тетра',
  'Banded Crappie': 'Полосатый краппи',
  'Reed Mudskipper': 'Камышовый прыгун',
  'Silt Ribbon-Eel': 'Илистый угорь',
  'Sapphire Discus': 'Сапфировый дискус',
  'Emerald Moray Eel': 'Изумрудная мурена',
  'Dusk Tadpole-Loach': 'Сумеречный вьюн',
  'Shore Rock-Crab': 'Береговой каменный краб',
  'Crimson Reef-Crab': 'Алый рифовый краб',
  'Gilded Scale-Carp': 'Золочёный карп',
  'Spectral Glow-Angel': 'Призрачная скалярия',
  'Ancient Olive Bream': 'Древний оливковый лещ',
  'Moss-Crowned Bass': 'Мшистый басс',
  'Jade Prism-Perch': 'Нефритовый окунь',
  'Sunfire Bluegill': 'Солнечный жаберник',
  'Nebula Stripe-Discus': 'Туманный дискус',
  'Amethyst Fin-Dancer': 'Аметистовый плавник',
  'Bioluminescent Lure-Dart': 'Светящийся дротик',
  'Ember-Rune Sunfish': 'Угольный руно-окунь',
  'Solar Glyph-Angel': 'Солнечный ангел',
  'Runic Sovereign Pike': 'Рунная царь-щука',
  'Imperial Golden Koi': 'Императорский золотой кои',
  'Crimson Dragon-Carp': 'Алый драконий карп',
  'Abyssal Shadow-Shark': 'Теневая акула Бездны',
  'Trench Striped Bass': 'Полосатый бас впадины',
  'Deep Channel Leviathan': 'Глубоководный левиафан',
  'Elder Slate-Carp': 'Древний сланцевый карп',
  'Spectral Rib-Catfish': 'Призрачный рёберный сом',
  'Prehistoric Bone-Fossil': 'Доисторическая окаменелость',
  'Abyssal Lantern-Maw': 'Фонарная пасть Бездны',
  'Solar Prism-Manta': 'Солнечная призма-манта',
  'Astral Star-Phoenix': 'Астральный звёздный феникс',
  'Crowned Comet-Jelly': 'Коронованная кометная медуза',
  'Tide-Bound Hourglass': 'Песочные часы прилива',
  'Living Chrono-Astrolabe': 'Живая хроно-астролябия',
  'Porcelain Time-Nautilus': 'Фарфоровый наутилус времени',
  'Ophanim Eye-Rings': 'Кольца Офанима',
  'Sovereign Abyssal Crown': 'Корона Владыки Бездны',
  'Astral Moth-Seraph': 'Астральный мотылёк-серафим',
  'Fractured Origami-Wyrm': 'Осколочный оригами-змей',
  'Escher Glitch-Hypercube': 'Глючный гиперкуб Эшера',
  'Chromatic Rift-Seraph': 'Хроматический серафим Разлома',
  'Runic Mariner Compass': 'Рунный морской компас',
  'Ghost Galleon in Bottle': 'Призрачный галеон в бутылке',
  'Kelp-Wrapped Spyglass': 'Подзорная труба в водорослях',
  'Abyssal Pearl Helmet': 'Жемчужный водолазный шлем',
  'Sapphire Kraken Crown': 'Сапфировая корона Кракена',
  'Emerald Pearl Chalice': 'Изумрудная жемчужная чаша',
  'Cursed Serpent Signet': 'Проклятый перстень змеи',
  'Carved Sea-Deity Idol': 'Резной идол морского божества',
  'Chained Abyssal Grimoire': 'Скованный гримуар Бездны',
  'Gilded Crystal Cage': 'Золочёная клетка кристалла',
  'Amber Leviathan Fang': 'Янтарный клык левиафана',
  'Golden-Eye Sea Mask': 'Златоглазая морская маска',
  'Living Clockwork Heart': 'Живое часовое сердце',
  'Star-Galaxy Mirror Shard': 'Осколок звёздного зеркала',
  'Starlight Sundial Key': 'Ключ звёздных часов',
  'Paradox Obsidian Cube': 'Обсидиановый куб Парадокса',
  'Tiny Golden Fry': 'Золотой малёк',
  'Tiny Silver Fry': 'Серебряный малёк',
  // Junk
  'Waterlogged Boot': 'Промокший сапог',
  'Rusty Tin Can': 'Ржавая жестянка',
  'Dented Cola Can': 'Мятая банка колы',
  'Crushed Soda Can': 'Сплющенная банка',
  'Drifting Bottle': 'Пустая бутылка',
  'Sunken Rubber Tire': 'Затонувшая покрышка',
  'Tangled Pondweed': 'Пучок тины',
  'Ribbon Kelp Clump': 'Клок водорослей',
  'Pebble Seaweed Tuft': 'Камень с водорослями',
  'Waterlogged Branch': 'Мокрая коряга',
  'Hollow Driftwood Log': 'Полое бревно',
  'Snarled Red Line': 'Спутанная леска',
  'Lost Hook & Line': 'Оборванный крючок',
  'Rusted Boat Anchor': 'Ржавый якорь',
  'Barnacle Iron Anchor': 'Якорь в ракушках',
  'Tattered Dock Rag': 'Драная тряпка',
  // Biome & High-tier standouts
  'Royal Ribbon-Koi': 'Королевский карп кои',
  'Anemone Coral-Lionfish': 'Коралловая крылатка',
  'Sea-Glass Angelfish': 'Стеклянная скалярия',
  'Crowned Sun-Puffer': 'Коронованный иглобрюх',
  'Sporeback Alligator-Gar': 'Споровый панцирник',
  'Wisp-Lantern Catfish': 'Фонарный сом',
  'Fern-Fin Bog-Eel': 'Болотный угорь',
  'Moss-Shell Turtle-Carp': 'Мшистый черепахокарп',
  'Obsidian Magma-Bass': 'Обсидиановый магма-басс',
  'Flame-Crest Amberhorse': 'Огненный морской конёк',
  'Furnace Coelacanth': 'Горнильный целакант',
  'Blazing Phoenix-Carp': 'Пылающий феникс-карп',
  'Constellation Void-Manta': 'Звёздная манта Пустоты',
  'Runic Amethyst-Shark': 'Рунная аметистовая акула',
  'Tri-Eye Phantom Oarfish': 'Трёхглазый сельдяной король',
  'Obsidian Void-Nautilus': 'Обсидиановый наутилус',
  'Emerald Reef-Dragon': 'Изумрудный рифовый дракон',
  'Galleon-Back Dreadcrab': 'Гигантский краб-галеон',
  'Runic Glacial Whale': 'Рунный ледниковый кит',
  'Obsidian Magma-Leviathan': 'Обсидиановый магма-левиафан',
  'Brass Furnace-Kraken': 'Латунный кракен',
  'Tri-Headed Basalt Hydra': 'Трёхглавая базальтовая гидра',
  'Six-Winged Sun-Leviathan': 'Шестикрылый солнечный левиафан',
  'Cathedral Abyssal Jelly': 'Соборная медуза Бездны',
  'Singularity World-Eater': 'Пожиратель миров Сингулярности',
  'Six-Winged Nebula-Dragon': 'Шестикрылый дракон туманности',
  'Sealed Spiral Universe': 'Запечатанная галактика',
  'Pocket Event-Horizon': 'Карманный горизонт событий',
  // Sheet 1 Legacy Artifacts
  'Rustic Abbey Key': 'Ключ старого аббатства',
  'Gilded Chamberlain Key': 'Золочёный ключ камергера',
  'Spectral Rift-Key': 'Призрачный ключ Разлома',
  'Sunken Iron Strongbox': 'Затонувший железный сейф',
  'Royal Crimson Coffer': 'Королевский алый ларец',
  'Drifting Bottle Scroll': 'Свиток в бутылке',
  'Weathered Sea Chart': 'Потёртая морская карта',
  'Twilight Void-Shard': 'Сумеречный осколок Пустоты',
  'Solar Amber Cluster': 'Гроздь солнечного янтаря',
  'Runic Key of Raido': 'Рунный ключ Райдо',
  'Runic Key of Wynn': 'Рунный ключ Вуньо',
  'Astral Gate Key': 'Ключ Астральных врат',
  'Silver-Bound Sea Chest': 'Окованный серебром сундук',
  'Arcane Jewel Chest': 'Тайный ларец самоцветов',
  'Merchant Gold Sack': 'Купеческий мешок золота',
  'Wax-Sealed Envoy Bottle': 'Запечатанная бутылка посла',
  'Ancient Sun Doubloon': 'Древний солнечный дублон',
  'Moon-Rune Silver Tael': 'Лунный серебряный таэль',
  'Archipelago Treasure Map': 'Карта сокровищ архипелага',
  'Mariner Brass Chronometer': 'Морской хронометр',
  'Sapphire Signet Ring': 'Сапфировый перстень',
  'Painted Ancestor Skull': 'Расписной череп предков',
  'Bronze Trilobite Fossil': 'Бронзовый трилобит',
  'Shale Trilobite Plate': 'Сланцевый трилобит',
  'Heartwood Emerald Geode': 'Изумрудная жеода',
  // 18 Bespoke Biome-Themed Fish
  'Amber Roach': 'Янтарная плотва',
  'Peat Loach': 'Торфяной вьюн',
  'Frost Smelt': 'Ледяная корюшка',
  'Reef Clownfish': 'Рыба-клоун',
  'Ash Goby': 'Пепельный бычок',
  'Moon Minnow': 'Лунный малёк',
  'Pine Grayling': 'Сосновый хариус',
  'Mushroom Carp': 'Грибной карась',
  'Glacial Burbot': 'Морозный налим',
  'Pearl Butterflyfish': 'Жемчужная бабочка',
  'Cinder Perch': 'Угольный окунь',
  'Dusk Herring': 'Сумеречная сельдь',
  'Coastal Flounder': 'Береговая камбала',
  'Bog Ghost-Pike': 'Болотная щука-призрак',
  'Northern Crystal-Tail': 'Северный кристаллохвост',
  'Azure Stingray': 'Лазурный скат',
  'Sulfur Lava-Eel': 'Серный лава-угорь',
  'Rift Rune-Perch': 'Рунный окунь Разлома',
};

const ROD_I18N = {
  rod_01_driftwood: {
    ru: { name: 'Удочка из плавника', desc: 'Простая стартовая снасть. Надёжная, но без особых бонусов.', hint: 'Доступна с самого начала' },
    en: { name: 'Driftwood Rod', desc: 'Simple starter rod. Dependable, with no special perks.', hint: 'Starter gear' },
  },
  rod_02_bamboo: {
    ru: { name: 'Бамбуковое удилище', desc: 'Лёгкий и гибкий бамбук ускоряет поклёвки у берега.', hint: 'Покупка в хижине' },
    en: { name: 'Bamboo Pole', desc: 'Light, springy bamboo that attracts faster bites near shore.', hint: 'Buy in Cabin' },
  },
  rod_03_fiberglass: {
    ru: { name: 'Стеклопластик', desc: 'Упругий хлыст гасит рывки и расширяет зелёную зону.', hint: 'Покупка в хижине' },
    en: { name: 'Fiberglass Rod', desc: 'Elastic shaft softens thrashing and widens the safe zone.', hint: 'Buy in Cabin' },
  },
  rod_04_brass: {
    ru: { name: 'Латунная снасть', desc: 'Цепляет ценные находки со дна и повышает цену улова.', hint: 'Покупка в хижине' },
    en: { name: 'Brass Reel Rod', desc: 'Snags sunken relics more often and boosts catch value.', hint: 'Buy in Cabin' },
  },
  rod_05_steel: {
    ru: { name: 'Стальной спиннинг', desc: 'Тяжёлая морская снасть для крупной и сильной рыбы.', hint: 'Покупка в хижине' },
    en: { name: 'Tempered Steel Rod', desc: 'Heavy marine rig built for giant specimens and deep casts.', hint: 'Buy in Cabin' },
  },
  rod_06_marsh: {
    ru: { name: 'Болотный тростник', desc: 'Незаменима в дождь — приманивает редкую рыбу в непогоду.', hint: 'Открыть 18 видов в Бестиарии' },
    en: { name: 'Marsh Reed Rod', desc: 'Thrives in rain — boosts luck during downpours.', hint: 'Log 18 Bestiary species' },
  },
  rod_07_fjord: {
    ru: { name: 'Ледяной пик', desc: 'Студит пыл самой резвой рыбы и делает вываживание спокойнее.', hint: 'Открыть 32 вида в Бестиарии' },
    en: { name: 'Glacial Spire Rod', desc: 'Chills frantic fish, slowing their movement on the line.', hint: 'Log 32 Bestiary species' },
  },
  rod_08_atoll: {
    ru: { name: 'Коралловый риф', desc: 'Притягивает редких рифовых красавиц и дорогих трофеев.', hint: 'Открыть 48 видов в Бестиарии' },
    en: { name: 'Coral Reef Rod', desc: 'Attracts rare reef beauties and boosts coin payouts.', hint: 'Log 48 Bestiary species' },
  },
  rod_09_chasm: {
    ru: { name: 'Лавовый стержень', desc: 'Кованое в жерле удилище для поимки гигантских и королевских рыб.', hint: 'Открыть 66 видов в Бестиарии' },
    en: { name: 'Molten Core Rod', desc: 'Volcanic-forged rod specializing in Giant & Royal catches.', hint: 'Log 66 Bestiary species' },
  },
  rod_10_void: {
    ru: { name: 'Посох Пустоты', desc: 'После заката раскрывает силу и тянет эпических тварей из глубины.', hint: 'Открыть 85 видов в Бестиарии' },
    en: { name: 'Voidwalker Staff', desc: 'Awakens at night to draw epic and abyssal rarities.', hint: 'Log 85 Bestiary species' },
  },
  rod_11_shipwreck: {
    ru: { name: 'Обломок шхуны', desc: 'Старый гарпунный хлыст — притягивает затонувшие реликвии.', hint: 'Вылов: мелководье и берег (редко)' },
    en: { name: 'Shipwreck Salvager', desc: 'Weathered timber rig with a knack for sunken artifacts.', hint: 'Fished up: Shallows (rare)' },
  },
  rod_12_captain: {
    ru: { name: 'Удочка капитана', desc: 'Золочёная реликвия с корабля — богатство и артефакты.', hint: 'Дар Старого Барнаби: шанс 4% при сдаче задания' },
    en: { name: "Captain's Gilded Rod", desc: 'Gilded naval heirloom — unmatched gold & artifact yield.', hint: 'Old Barnaby Gift: 4% chance on quest turn-in' },
  },
  rod_13_angler: {
    ru: { name: 'Фонарь удильщика', desc: 'Биолюминесцентный фонарик сводит с ума ночных хищников.', hint: 'Вылов: ночная рыбалка (редко)' },
    en: { name: 'Angler Lantern Rod', desc: 'Bioluminescent lure drives nocturnal predators wild.', hint: 'Fished up: Night fishing (rare)' },
  },
  rod_14_bone: {
    ru: { name: 'Кость левиафана', desc: 'Вырезана из ребра древнего чудовища — ловит настоящих гигантов.', hint: 'Вылов: Глубина и Бездна (редко)' },
    en: { name: 'Leviathan Bone Rod', desc: 'Carved from an ancient rib — hooks massive trophy beasts.', hint: 'Fished up: Deep & Abyssal waters' },
  },
  rod_15_clockwork: {
    ru: { name: 'Часовой механизм', desc: 'Шестерни сами подматывают леску — мгновенный клёв и полный контроль.', hint: 'Дар Старого Барнаби: шанс 2% при сдаче задания' },
    en: { name: 'Clockwork Winch Rod', desc: 'Precision brass gears for rapid bites and steady tension.', hint: 'Old Barnaby Gift: 2% chance on quest turn-in' },
  },
  rod_16_royal: {
    ru: { name: 'Королевский скипетр', desc: 'Усеянная рубинами снасть монарха — колоссальный доход с каждого улова.', hint: 'Элитная покупка в хижине' },
    en: { name: 'Royal Sovereign Rod', desc: 'Ruby-inlaid monarch rod delivering massive gold payouts.', hint: 'Prestige purchase in Cabin' },
  },
  rod_17_celestial: {
    ru: { name: 'Небесное копьё', desc: 'Сияет звёздным светом, многократно повышая шанс легендарных видов.', hint: 'Открыть 108 видов в Бестиарии' },
    en: { name: 'Celestial Lance', desc: 'Radiates starlight, elevating legendary and mythic odds.', hint: 'Log 108 Bestiary species' },
  },
  rod_18_chrono: {
    ru: { name: 'Хроно-удилище', desc: 'Замедляет время для рыбы на крючке и ускоряет поклёвки.', hint: 'Открыть 128 видов в Бестиарии' },
    en: { name: 'Chrono-Pendulum Rod', desc: 'Bends time to slow hooked fish and speed up bites.', hint: 'Log 128 Bestiary species' },
  },
  rod_19_eldritch: {
    ru: { name: 'Глаз Бездны', desc: 'Живое удилище из глубин Разлома. Притягивает невозможных существ.', hint: 'Вылов: только Бездна (сверхредко)' },
    en: { name: 'Eye of the Abyss', desc: 'A living Rift relic that calls forth impossible creatures.', hint: 'Fished up: Abyssal zone only (ultra-rare)' },
  },
  rod_20_singularity: {
    ru: { name: 'Жезл Сингулярности', desc: 'Абсолютная снасть с миниатюрной чёрной дырой. Максимум всех параметров.', hint: 'Вершина коллекции — крафт за 165 000 зол.' },
    en: { name: 'Singularity Scepter', desc: 'Ultimate rod housing a miniature singularity. Peak mastery.', hint: 'Ultimate craft — 165,000g' },
  },
};

export function tRod(rod) {
  const entry = ROD_I18N[rod?.id];
  if (!entry) return { name: rod?.id || 'Rod', desc: '', hint: '' };
  return entry[currentLang] || entry.en;
}

const GEAR_I18N = {
  // Reels
  reel_1: {
    ru: { name: 'Деревянная катушка', desc: 'Простая стартовая катушка. Базовая скорость подмотки.' },
    en: { name: 'Wooden Spool Reel', desc: 'Simple starter reel with standard pulling strength.' },
  },
  reel_2: {
    ru: { name: 'Латунная катушка', desc: 'Плавный ход расширяет зелёную зону и усиливает тягу.' },
    en: { name: 'Brass Gear Reel', desc: 'Smooth brass drag widens the safe zone and adds pull.' },
  },
  reel_3: {
    ru: { name: 'Стальная морская катушка', desc: 'Надёжный фрикцион утихомиривает резкую рыбу на глубине.' },
    en: { name: 'Marine Steel Reel', desc: 'Heavy drag tames fast deep-water fish on the line.' },
  },
  reel_4: {
    ru: { name: 'Хроно-катушка', desc: 'Шестерни с замедлителем уверенно тянут легендарных хищников.' },
    en: { name: 'Chrono-Drag Reel', desc: 'Precision clockwork drag built for legendary predators.' },
  },
  reel_5: {
    ru: { name: 'Катушка Бездны', desc: 'Рунный механизм с максимальной тягой и огромной зоной удержания.' },
    en: { name: 'Abyssal Runic Reel', desc: 'Runic winch delivering maximum pull and wide safe zone.' },
  },
  // Lines
  line_1: {
    ru: { name: 'Пеньковая бечёвка', desc: 'Короткая стартовая леска — достаёт только до мелководья.' },
    en: { name: 'Hemp Twine Line', desc: 'Short starter line — reaches shallow coastal waters.' },
  },
  line_2: {
    ru: { name: 'Плетёная нить', desc: 'Увеличивает дальность заброса до средней воды и держит рывки.' },
    en: { name: 'Braided Cord Line', desc: 'Reaches mid-water shelves and resists sudden tugs.' },
  },
  line_3: {
    ru: { name: 'Флюорокарбон', desc: 'Дальний заброс до Глубины и крепкое сопротивление срыву.' },
    en: { name: 'Fluorocarbon Line', desc: 'Reaches the Deep Trench with sturdy tension resilience.' },
  },
  line_4: {
    ru: { name: 'Титановая жила', desc: 'Пробивает путь в самую Бездну и гасит ярость боссов.' },
    en: { name: 'Titanium Filament', desc: 'Casts straight into the Abyss and absorbs boss thrashing.' },
  },
  line_5: {
    ru: { name: 'Нить Разлома', desc: 'Неразрывная астральная леска — предельная дальность и прочность.' },
    en: { name: 'Riftweave Line', desc: 'Unbreakable astral cord — maximum range and strength.' },
  },
  // Baits
  worm: {
    ru: { name: 'Дождевой червь', desc: 'Классическая стартовая наживка для прибрежной рыбы.' },
    en: { name: 'Garden Worm', desc: 'Classic starter bait for shoreline fish.' },
  },
  grub: {
    ru: { name: 'Болотная личинка', desc: 'Приманивает необычную рыбу и ускоряет поклёвку.' },
    en: { name: 'Swamp Grub', desc: 'Attracts uncommon species and speeds up bites.' },
  },
  spinner: {
    ru: { name: 'Серебряная блесна', desc: 'Блеск в воде притягивает редкую рыбу и затонувшие артефакты.' },
    en: { name: 'Silver Spinner', desc: 'Flashing lure that draws rare fish and sunken artifacts.' },
  },
  deep_lure: {
    ru: { name: 'Глубоководный воблер', desc: 'Мощная приманка для охоты за крупными трофеями и реликвиями.' },
    en: { name: 'Deep Sea Lure', desc: 'Heavy lure tuned for deep trophies and relics.' },
  },
  star_bait: {
    ru: { name: 'Звёздная приманка', desc: 'Сияет в толще воды, призывая эпических и легендарных монстров.' },
    en: { name: 'Royal Star-Bait', desc: 'Radiant cosmic lure that summons epic and legendary beasts.' },
  },
};

export function tGear(item) {
  const entry = GEAR_I18N[item?.id];
  if (!entry) return { name: item?.id || 'Gear', desc: '' };
  return entry[currentLang] || entry.en;
}

export function tRodBonuses(bonuses = {}) {
  const isRu = currentLang === 'ru';
  const parts = [];
  if (bonuses.luckBonus)     parts.push(isRu ? `Удача +${Math.round(bonuses.luckBonus * 100)}%` : `Luck +${Math.round(bonuses.luckBonus * 100)}%`);
  if (bonuses.rarityBoost)   parts.push(isRu ? `Эпик/Легенд. +${Math.round(bonuses.rarityBoost * 100)}%` : `Epic/Leg. +${Math.round(bonuses.rarityBoost * 100)}%`);
  if (bonuses.goldMult)      parts.push(isRu ? `Цена +${Math.round(bonuses.goldMult * 100)}%` : `Value +${Math.round(bonuses.goldMult * 100)}%`);
  if (bonuses.safeZone)      parts.push(isRu ? `Зона +${Math.round(bonuses.safeZone * 100)}%` : `Safe Zone +${Math.round(bonuses.safeZone * 100)}%`);
  if (bonuses.reelPower)     parts.push(isRu ? `Тяга +${Math.round(bonuses.reelPower * 100)}%` : `Pull +${Math.round(bonuses.reelPower * 100)}%`);
  if (bonuses.lineStrength)  parts.push(isRu ? `Прочность +${Math.round(bonuses.lineStrength * 100)}%` : `Strength +${Math.round(bonuses.lineStrength * 100)}%`);
  if (bonuses.fishSlow)      parts.push(isRu ? `Замедл. рыбы ${Math.round(bonuses.fishSlow * 100)}%` : `Fish Slow ${Math.round(bonuses.fishSlow * 100)}%`);
  if (bonuses.biteSpeed)     parts.push(isRu ? `Клёв +${Math.round(bonuses.biteSpeed * 100)}%` : `Bite +${Math.round(bonuses.biteSpeed * 100)}%`);
  if (bonuses.castBonus)     parts.push(isRu ? `Заброс +${bonuses.castBonus.toFixed(1)}м` : `Cast +${bonuses.castBonus.toFixed(1)}m`);
  if (bonuses.artifactBonus) parts.push(isRu ? `Артефакты +${Math.round(bonuses.artifactBonus * 100)}%` : `Relics +${Math.round(bonuses.artifactBonus * 100)}%`);
  if (bonuses.giantBonus)    parts.push(isRu ? `Гиганты +${Math.round(bonuses.giantBonus * 100)}%` : `Giants +${Math.round(bonuses.giantBonus * 100)}%`);
  if (bonuses.rainLuck)      parts.push(isRu ? `Удача в дождь +${Math.round(bonuses.rainLuck * 100)}%` : `Rain Luck +${Math.round(bonuses.rainLuck * 100)}%`);
  if (bonuses.nightLuck)     parts.push(isRu ? `Ночная удача +${Math.round(bonuses.nightLuck * 100)}%` : `Night Luck +${Math.round(bonuses.nightLuck * 100)}%`);
  if (parts.length === 0)    parts.push(isRu ? 'Базовая (стартовая)' : 'Base (starter)');
  return parts;
}

export function tItemName(name) {
  if (currentLang === 'ru' && ITEM_NAME_RU[name]) return ITEM_NAME_RU[name];
  return name || '';
}

export function applyDomTranslations() {
  document.documentElement.lang = currentLang;
  document.title = t('page_title');

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (!key) return;
    if (el.hasAttribute('data-i18n-html')) {
      el.innerHTML = t(key);
    } else {
      el.textContent = t(key);
    }
  });

  const langBtn = document.getElementById('btn-lang-toggle');
  if (langBtn) {
    langBtn.textContent = currentLang === 'ru' ? 'RU / EN' : 'EN / RU';
    langBtn.title = currentLang === 'ru' ? 'Switch language to English' : 'Переключить язык на русский';
  }
}
