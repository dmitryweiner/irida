const labels = {
  intro: [
    'A quiet space for conversation.',
    'Личное пространство для общения.',
    'מרחב שקט לשיחה.',
  ],
  google: ['Continue with Google', 'Войти через Google', 'כניסה עם Google'],
  install: ['Install Irida', 'Установить Irida', 'התקנת Irida'],
  installIOS: [
    'Open Irida in Safari. Tap Share, then Add to Home Screen. Turn on Open as Web App if shown and tap Add.',
    'Откройте Irida в Safari. Нажмите «Поделиться» → «На экран Домой». Если есть переключатель «Открывать как веб-приложение», включите его. Нажмите «Добавить».',
    'פתחו את Irida ב‑Safari. הקישו על ״שיתוף״ ואז על ״הוספה למסך הבית״. אם מופיעה האפשרות ״פתיחה כיישום אינטרנט״, הפעילו אותה והקישו על ״הוספה״.',
  ],
  installAndroid: [
    'Open Irida in Chrome. Tap ⋮, then Add to Home screen and Install or Create shortcut.',
    'Откройте Irida в Chrome. Нажмите ⋮ → «Добавить на главный экран» и выберите «Установить» или «Создать ярлык».',
    'פתחו את Irida ב‑Chrome. בתפריט ⋮ בחרו ״הוספה למסך הבית״ ואז ״התקנה״ או ״יצירת קיצור דרך״.',
  ],
  installMac: [
    'In Safari, choose File → Add to Dock, then click Add.',
    'В Safari выберите «Файл» → «Добавить в Dock» и нажмите «Добавить».',
    'ב‑Safari בחרו ״קובץ״ ואז ״הוספה ל‑Dock״ ולחצו על ״הוספה״.',
  ],
  installDesktop: [
    'In Chrome or Edge, click the install icon in the address bar and confirm. You can also create a shortcut from the browser menu.',
    'В Chrome или Edge нажмите значок установки в адресной строке и подтвердите установку. Можно также создать ярлык через меню браузера.',
    'ב‑Chrome או ב‑Edge לחצו על סמל ההתקנה בשורת הכתובת ואשרו. אפשר גם ליצור קיצור דרך מתפריט הדפדפן.',
  ],
  setup: [
    'Google sign-in is not configured.',
    'Вход через Google ещё не настроен.',
    'כניסה עם Google טרם הוגדרה.',
  ],
  demo: [
    'Local test account',
    'Локальный тестовый аккаунт',
    'חשבון בדיקה מקומי',
  ],
  chats: ['Chats', 'Чаты', 'שיחות'],
  me: ['Profile', 'Профиль', 'פרופיל'],
  contacts: ['Contacts', 'Контакты', 'אנשי קשר'],
  add: ['Add contact', 'Добавить контакт', 'הוספת איש קשר'],
  link: ['Contact link', 'Ссылка на контакт', 'קישור לאיש קשר'],
  invite: ['Share my link', 'Поделиться ссылкой', 'שיתוף הקישור שלי'],
  empty: ['Start a conversation', 'Начните переписку', 'התחילו שיחה'],
  hint: [
    'Share your link or add a contact with theirs.',
    'Поделитесь своей ссылкой или добавьте контакт по ссылке собеседника.',
    'שתפו קישור אישי או הוסיפו איש קשר בעזרת הקישור שלו.',
  ],
  choose: ['Select a chat', 'Выберите чат', 'בחירת שיחה'],
  message: ['Message', 'Сообщение', 'הודעה'],
  send: ['Send', 'Отправить', 'שליחה'],
  language: ['Language', 'Язык', 'שפה'],
  auto: ['Automatic', 'Автоматически', 'אוטומטי'],
  logout: ['Sign out', 'Выйти', 'יציאה'],
  name: ['Display name', 'Отображаемое имя', 'שם לתצוגה'],
  save: ['Save', 'Сохранить', 'שמירה'],
  security: ['Encryption', 'Шифрование', 'הצפנה'],
  plain: ['Plain text', 'Открытый текст', 'טקסט גלוי'],
  secure: ['Encrypted', 'Зашифровано', 'מוצפן'],
  peerOn: [
    'Encryption on · at least one device',
    'Шифрование включено хотя бы на одном устройстве',
    'הצפנה פעילה במכשיר אחד לפחות',
  ],
  peerOff: ['Encryption off', 'Шифрование выключено', 'הצפנה כבויה'],
  enable: ['Enable encryption', 'Включить шифрование', 'הפעלת הצפנה'],
  disable: ['Disable encryption', 'Выключить шифрование', 'כיבוי הצפנה'],
  confirmOff: [
    'Hide encrypted history and send new messages as plain text on this device?',
    'Скрыть защищённую историю и отправлять новые сообщения открытым текстом на этом устройстве?',
    'להסתיר היסטוריה מוצפנת ולשלוח הודעות גלויות במכשיר זה?',
  ],
  warn: [
    'This reply will be readable by the server. Send as plain text?',
    'Ответ будет доступен серверу. Отправить открытым текстом?',
    'השרת יוכל לקרוא את התשובה. לשלוח ללא הצפנה?',
  ],
  hidden: ['Encrypted message', 'Зашифрованное сообщение', 'הודעה מוצפנת'],
  unavailable: [
    'Cannot verify or decrypt',
    'Не удалось проверить или расшифровать',
    'לא ניתן לאמת או לפענח',
  ],
  publicKey: ['My public key', 'Мой открытый ключ', 'המפתח הציבורי שלי'],
  share: ['Share public key', 'Поделиться ключом', 'שיתוף מפתח ציבורי'],
  import: ['Import public key', 'Импортировать ключ', 'ייבוא מפתח ציבורי'],
  paste: ['Paste a public key', 'Вставьте открытый ключ', 'הדבקת מפתח ציבורי'],
  compare: [
    'Compare this fingerprint with your contact over a trusted channel. Trust this key and enable encryption on this device?',
    'Сверьте отпечаток с собеседником по доверенному каналу. Принять ключ и включить шифрование на этом устройстве?',
    'יש להשוות את טביעת האצבע עם איש הקשר בערוץ מהימן. לתת אמון במפתח ולהפעיל הצפנה במכשיר הזה?',
  ],
  changed: [
    'Key changed. Exchange keys again.',
    'Ключ изменился. Обменяйтесь ключами заново.',
    'המפתח השתנה. יש להחליף מפתחות מחדש.',
  ],
  exchange: [
    'Exchange public keys outside Irida to encrypt this chat.',
    'Обменяйтесь открытыми ключами вне Irida для защиты чата.',
    'החליפו מפתחות ציבוריים מחוץ לאירידה כדי להצפין את השיחה.',
  ],
  rotate: ['Rotate keys', 'Перевыпустить ключи', 'החלפת מפתחות'],
  rotateWarn: [
    'All contacts will need your new key. Link your other devices again. Keep a backup of the old keys. Continue?',
    'Потребуется заново поделиться ключом и привязать другие устройства. Сохраните резервную копию старых ключей. Продолжить?',
    'צריך לשתף את המפתח החדש ולחבר מחדש מכשירים אחרים. יש לגבות מפתחות קודמים. להמשיך?',
  ],
  devices: ['Devices', 'Устройства', 'מכשירים'],
  here: ['This device', 'Это устройство', 'מכשיר זה'],
  revoke: ['Sign out device', 'Завершить сеанс', 'ניתוק מכשיר'],
  receive: ['Receive keys', 'Получить ключи', 'קבלת מפתחות'],
  transfer: [
    'Send keys to my device',
    'Передать ключи на своё устройство',
    'שליחת מפתחות למכשיר שלי',
  ],
  scan: ['Scan QR code', 'Сканировать QR-код', 'סריקת קוד QR'],
  show: ['Show QR code', 'Показать QR-код', 'הצגת קוד QR'],
  pairHint: [
    'On your linked device, open Profile → Send keys. Keep this QR private. Valid for 2 minutes.',
    'На привязанном устройстве откройте «Профиль → Передать ключи». Никому не показывайте QR. Он действует 2 минуты.',
    'במכשיר המקושר פתחו פרופיל ← שליחת מפתחות. הקוד פרטי ותקף לשתי דקות.',
  ],
  pairConfirm: [
    'Send all private keys and access to history? Only approve a code on your own device.',
    'Передать все секретные ключи и доступ к истории? Подтверждайте только код со своего устройства.',
    'לשלוח את כל המפתחות הפרטיים וגישה להיסטוריה? יש לאשר רק קוד מהמכשיר שלכם.',
  ],
  missing: [
    'Link this device or restore a backup to read encrypted history.',
    'Привяжите устройство или восстановите копию для чтения защищённой истории.',
    'יש לקשר מכשיר או לשחזר גיבוי לקריאת ההיסטוריה המוצפנת.',
  ],
  backup: ['Download backup', 'Скачать резервную копию', 'הורדת גיבוי'],
  restore: ['Restore backup', 'Восстановить копию', 'שחזור גיבוי'],
  pass: [
    'Backup passphrase (12+ characters)',
    'Пароль резервной копии (от 12 символов)',
    'סיסמת גיבוי (לפחות 12 תווים)',
  ],
  backupNote: [
    'Clearing site data deletes local keys. Keep an encrypted backup.',
    'Очистка данных сайта удалит ключи. Сохраните зашифрованную копию.',
    'מחיקת נתוני האתר תמחק מפתחות. שמרו גיבוי מוצפן.',
  ],
  push: ['Notifications', 'Уведомления', 'התראות'],
  done: ['Done', 'Готово', 'בוצע'],
  copied: ['Copied', 'Скопировано', 'הועתק'],
  cancel: ['Cancel', 'Отмена', 'ביטול'],
  remove: ['Delete for me', 'Удалить у меня', 'מחיקה אצלי'],
  everyone: ['Delete for everyone', 'Удалить у всех', 'מחיקה לכולם'],
  older: ['Earlier messages', 'Более ранние сообщения', 'הודעות קודמות'],
  error: [
    'Could not complete the action. Check the data and connection.',
    'Не удалось выполнить действие. Проверьте данные и подключение.',
    'הפעולה נכשלה. בדקו את הנתונים והחיבור.',
  ],
  back: ['Back', 'Назад', 'חזרה'],
  close: ['Close', 'Закрыть', 'סגירה'],
  waiting: ['Reconnecting…', 'Переподключение…', 'מתחבר מחדש…'],
  more: ['More', 'Ещё', 'עוד'],
  sent: ['Sent', 'Отправлено', 'נשלחה'],
  delivered: ['Delivered', 'Доставлено', 'נמסרה'],
  read: ['Read', 'Прочитано', 'נקראה'],
}
export type Label = keyof typeof labels
const codes = ['en', 'ru', 'he']
export const choice = localStorage.getItem('lang') || ''
export const lang =
  [choice, ...navigator.languages, navigator.language]
    .map((l) => l.toLowerCase().split('-')[0])
    .find((l) => codes.includes(l)) || 'en'
document.documentElement.lang = lang
document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr'
export const t = (key: Label) => labels[key][codes.indexOf(lang)]
