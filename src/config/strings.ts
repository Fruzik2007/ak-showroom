import type { Rarity, SkinGroup } from './skins';

/** Все тексты интерфейса. */
export const T = {
  title: 'Кустарь',
  subtitle: 'Штурмовая винтовка, собранная вручную',
  loading: { model: 'Загружаем винтовку', shaders: 'Готовим студию', ready: 'Включаем свет' },
  webgl: 'Для шоурума нужен браузер с поддержкой WebGL 2. Обновите браузер или включите аппаратное ускорение.',
  loadError: 'Не удалось загрузить модель. Проверьте соединение и обновите страницу.',
  tabs: { skins: 'Скины', attachments: 'Обвесы', stock: 'Приклад' },
  modes: { studio: 'Студия', exploded: 'Взрыв-схема', xray: 'X-Ray', fire: 'Тест огня', fpv: 'От первого лица' },
  views: { overview: 'Общий вид', bolt: 'Затвор', sight: 'Прицел', magazine: 'Магазин', muzzle: 'Дуло' },
  wear: 'Износ',
  wearSteps: ['Прямо с завода', 'Немного поношенное', 'После полевых', 'Поношенное', 'Закалённое в боях'],
  explode: 'Степень разборки',
  stats: { damage: 'Урон', rpm: 'Темп', velocity: 'Скорость пули', control: 'Контроль отдачи', noise: 'Заметность', handling: 'Подвижность' },
  units: { rpm: 'в мин', velocity: 'м/с' },
  rarity: { common: 'Обычный', uncommon: 'Необычный', rare: 'Редкий', epic: 'Эпический', legendary: 'Легендарный' } satisfies Record<Rarity, string>,
  groups: { classic: 'Классика и пустошь', tactical: 'Тактика', neon: 'Неон', luxury: 'Роскошь', camo: 'Камуфляж', special: 'Особые', custom: 'Свой скин' } satisfies Record<SkinGroup, string>,
  slots: { sight: 'Прицел', muzzle: 'Дуло', underbarrel: 'Под стволом', laser: 'Лазер' },
  none: 'Без обвеса',
  photo: 'Фото', sound: 'Звук', soundOn: 'Выключить звук', soundOff: 'Включить звук', settings: 'Качество', collapse: 'Свернуть панели', expand: 'Показать панели',
  quality: { auto: 'Авто', high: 'Высокое', medium: 'Среднее', low: 'Низкое' },
  custom: { title: 'Свой скин', pattern: 'Узор', color: 'Цвет', scale: 'Масштаб', gloss: 'Блеск', seed: 'Зерно', random: 'Случайный', share: 'Скопировать ссылку', shared: 'Ссылка скопирована', shareManual: 'Ссылка в адресной строке', note: 'Узор, цвета и блеск на ваш вкус' },
  warn: { title: 'Сейчас будет громко', body: 'Стрельба сопровождается резким звуком и мерцанием вспышек. Убавьте громкость, если вы в наушниках.', ok: 'Понятно, стреляем', calm: 'Без вспышек', cancel: 'Отмена' },
  fire: { hold: 'Удерживайте ЛКМ или пробел', reload: 'R: перезарядка', exit: 'Esc: в студию', reloadBtn: 'Перезарядить', fireBtn: 'Огонь', back: 'В студию', empty: 'Магазин пуст, нажмите R', reloading: 'Перезарядка' },
  fpv: { lock: 'Нажмите, чтобы войти в тир', lockSub: 'Мышь: обзор. ЛКМ: огонь. ПКМ: прицел. R: перезарядка. Клавиши 1, 2, 3: мишени на 10, 25 и 50 м. N: новые мишени. Esc: в студию', results: 'Результат очереди', shots: 'Выстрелов', hits: 'Попаданий', accuracy: 'Точность', group: 'Кучность', score: 'Очки', distance: 'Дистанция', cm: 'см', m: 'м', none: 'Мимо мишени', next: 'Продолжить', clear: 'Новые мишени', noGroup: 'нужно два попадания' },
  skinCount: 'Скины', stockHint: 'Меняется на лету', loadPct: '%',
  fpvTouch: 'Вид от первого лица работает с мышью и клавиатурой',
  canvasLabel: 'Трёхмерная модель винтовки. Стрелки вращают, плюс и минус меняют масштаб',
  close: 'Закрыть', installed: 'Установлено', edit: 'Настроить',
  hints: { orbit: 'Потяните, чтобы повернуть. Колесо меняет масштаб', orbitTouch: 'Потяните, чтобы повернуть. Сведите пальцы, чтобы отдалить', part: 'Нажмите на деталь, чтобы приблизить' },
  photoSaved: 'Снимок сохранён',
};

/** Подписи деталей при наведении. */
export const PART_NAMES: Record<string, string> = {
  receiver: 'Ствольная коробка', dust_cover: 'Крышка коробки', bolt_carrier: 'Затворная рама', bolt: 'Затвор', recoil_spring: 'Возвратная пружина', spring_guide: 'Направляющая пружины',
  trigger: 'Спусковой крючок', selector: 'Переводчик огня', barrel: 'Ствол', gas_tube: 'Газовая трубка', gas_block: 'Газовый блок', front_sight: 'Мушка', rear_sight: 'Целик', rail: 'Планка',
  handguard: 'Цевьё', grip: 'Рукоятка', stock_wood: 'Приклад из доски', stock_shovel: 'Приклад из лопаты', stock_tactical: 'Приклад, композит', magazine: 'Магазин', mag_tape: 'Изолента', mag_spring: 'Пружина магазина',
  rounds: 'Патроны', muzzle_default: 'Косой компенсатор', att_sight_holo: 'Голографический прицел', att_sight_wire: 'Самодельный прицел', att_sight_8x: 'Оптика 8x', att_muzzle_brake: 'Дульный тормоз',
  att_muzzle_supp: 'Заводской глушитель', att_muzzle_home: 'Самодельный глушитель', att_flashlight: 'Фонарик', att_laser: 'Лазерный целеуказатель',
};
