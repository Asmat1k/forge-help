# WebServer — katyaritm

Учебный сервер Express. Маршруты работают с завершающим `/` и без него.

| Задание | Маршруты | Реализация |
| --- | --- | --- |
| 2 | GET /login/, GET /sample/ | Логин, CORS, исходный код `task(x)` |
| 5 | GET /login, GET /hour | Логин и текущий час в Europe/Moscow |
| 6 | /login/, /code/, /sha1/:input/, /req/ | Отдельное приложение в week6, только Express и body-parser |
| 7 | POST /insert/ | URL-encoded поля login, password, URL; коллекция users |
| 8 | /wordpress/, POST /render/?addr=… | Настоящий WordPress и рендер Pug с random2/random3 |
| 9 | GET /test/?URL=… | Нажатие #bt и чтение изменившегося #inp в браузере |

## Запуск Node.js

```sh
npm ci
npx puppeteer browsers install chrome
npm start
```

Сервер слушает порт 3000 (или `PORT`). Для подключения внешнего WordPress задайте `WP_URL` — внутренний адрес установки (в Compose — `http://wordpress/wordpress`). WordPress должен знать свой публичный адрес с `/wordpress`. Без WordPress `/wordpress/` возвращает 503.

## WordPress вместе с приложением

```sh
cp .env.example .env
# Замените три пароля в .env на разные случайные значения.
docker compose up -d --build
```

Откройте http://localhost:3000/wordpress/. При первой установке создаётся пост ID 1 с заголовком `katyaritm`; пост опубликован. В новой установке WordPress это единственный пост типа post. Существующие данные при повторном запуске сохраняются. Администратор: `katyaritm`, пароль из `WP_ADMIN_PASSWORD`. Проверка API: http://localhost:3000/wordpress/wp-json/wp/v2/posts/1.

## Публикация по HTTPS

На сервере с Docker направьте DNS домена на сервер, откройте порты 80 и 443 и укажите в `.env`:

```dotenv
PUBLIC_URL=https://your-domain.example
DOMAIN=your-domain.example
```

Запускайте с этими адресами с самого начала установки WordPress:

```sh
docker compose --profile https up -d --build
```

Caddy получает и обновляет сертификат автоматически. Публичный корневой адрес для сдачи: значение `PUBLIC_URL`. Пока домен и сервер не настроены, общедоступного HTTPS-адреса нет.

## Проверка

```sh
npm test
```

Интеграционные тесты проверяют ответы, заголовки, вычисление функции, московский час, Pug и нажатие кнопки на локальной странице с асинхронным обновлением поля. Проверка записи в MongoDB и WordPress требует запущенных сервисов. Для полного прогона задайте `TEST_MONGO_URL` (отдельная тестовая база), `WP_URL` (внутренний адрес WordPress) и `TEST_PUBLIC_URL` (адрес работающего приложения, совпадающий с `PUBLIC_URL` WordPress). Без них соответствующие интеграционные проверки пропускаются. Не используйте учебный сервер для хранения реальных паролей: `/insert/` по условию сохраняет полученное значение без хэширования; `/render/` исполняет загруженный Pug-шаблон.

## Экземпляр на VDS

Адрес: https://katyaritm.194-1-132-27.sslip.io/.
Каталог проекта на сервере: `/opt/webserver`. SSH-ключ: `~/.ssh/agent_vps`, пользователь `root`.

```sh
ssh -i ~/.ssh/agent_vps root@194.1.132.27
cd /opt/webserver
docker compose --profile https ps
docker compose logs --tail 100 app wordpress caddy
```

Пароли базы данных и администратора WordPress созданы случайным образом и хранятся только в серверном `/opt/webserver/.env` (доступен только root). Для резервного копирования нужны тома `db`, `wordpress` и файл `.env`.


## Задание 6

Отдельный адрес для сдачи: https://week6.194-1-132-27.sslip.io/.

Исходники находятся в `week6/app.js` и `week6/index.js`. Фабрика приложения получает ровно пять аргументов: express, bodyParser, createReadStream, crypto, http. Приложение использует только разрешённые зависимости и стандартные модули. Маршрут `/code/` возвращает текущий `app.js`, `/sha1/:input/` вычисляет SHA1, `/req/` получает HTTP-ресурс по query-параметру или POST-полю `addr`. Остальные маршруты возвращают логин.

Адреса без завершающего слэша перенаправляются с кодом 308, сохраняющим метод, тело и query-параметры. Все ответы приложения содержат требуемые CORS-заголовки. Для задания 6 используйте отдельный адрес: другие недели требуют дополнительных зависимостей и иной обработки неизвестных маршрутов.

Локальный запуск: `cd week6`, затем `npm ci` и `npm start`. Проверки из корня: `node --test test/week6.test.js`.
