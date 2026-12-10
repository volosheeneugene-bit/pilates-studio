# Pilates Lab — лендинг студии пилатеса

**Сайт:** https://volosheeneugene-bit.github.io/pilates-studio/
**Репозиторий:** https://github.com/volosheeneugene-bit/pilates-studio

Одностраничный сайт на чистом HTML/CSS/JS: без сборки и зависимостей.
Опубликован на GitHub Pages (ветка `main`, папка `/`).

## Что внутри

- Липкая шапка с навигацией и мобильным меню.
- Главный экран, блок «О студии», направления, расписание, цены, команда.
- FAQ-аккордеон, контакты с картой-заглушкой.
- Форма записи в двух местах: в секции контактов и в модальном окне.
- Расписание с переключением дней (Пн–Вс), кнопка «Записаться» подставляет направление, дату и время.
- Валидация формы, состояние успеха, анимации появления, активный пункт меню при скролле.
- Адаптивность и поддержка `prefers-reduced-motion`.

## Структура

```
pilates-studio/
├── index.html
├── css/styles.css
├── js/main.js
└── assets/          # фото и фавикон
```

## Как посмотреть локально

```sh
cd pilates-studio
python3 -m http.server 8080
```

Откройте http://localhost:8080

Для отправки заявок открывайте сайт через локальный сервер (`python3 -m http.server`):
при открытии файла напрямую (`file://`) браузер может блокировать отправку формы.

## Куда приходят заявки

Заявки отправляются на **Formspree** (endpoint `https://formspree.io/f/mbgydqep`).
Настройка — в блоке `FORM` в начале `js/main.js`:

```js
const FORM = {
  endpoint: "https://formspree.io/f/mbgydqep",
  provider: "formspree",
  accessKey: ""
};
```

Если `endpoint` пустой — включается демо-режим (заявка не уходит).

Альтернативы: Web3Forms (нужен `accessKey`), n8n/webhook, Telegram-бот через свой сервер.
Защита от спама: скрытое поле `_gotcha`.

## Что заменить перед публикацией

- Название студии и логотип (`PILATES LAB` в шапке и футере).
- Телефон, почта, адрес, соцсети — сейчас заглушки.
- Ссылки на карту (сейчас ведут на поиск Яндекс.Карт по Примерной улице).
- Фото в `assets/` — временные, с Unsplash и Pexels. Замените на свои, сохранив имена файлов.
- Расписание и цены — демонстрационные, в `js/main.js` и `index.html`.
- Текст политики конфиденциальности (ссылка `#`).

## Публикация на GitHub Pages

Сайт уже опубликован. Повторная публикация после правок:

```sh
cd pilates-studio
git add .
git commit -m "Update"
git push
```

GitHub Pages пересоберёт сайт автоматически (1–2 минуты).
Настройки: Settings → Pages → Source: `Deploy from a branch` → `main` / `/root`.

Сайт: https://volosheeneugene-bit.github.io/pilates-studio/

Новый репозиторий с нуля:

```sh
gh repo create pilates-studio --public --source=. --push
```

> Для GitHub Pages на бесплатном плане репозиторий должен быть публичным.
