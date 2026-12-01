# Аккаунты и общение SG Games

В Supabase открой **SQL Editor** и выполни все миграции по порядку:

1. [`20261124120000_accounts.sql`](migrations/20261124120000_accounts.sql)
2. [`20261124140000_profile_nicknames.sql`](migrations/20261124140000_profile_nicknames.sql)
3. [`20261124160000_nickname_avatar_updates.sql`](migrations/20261124160000_nickname_avatar_updates.sql)
4. [`20261124162000_public_profiles.sql`](migrations/20261124162000_public_profiles.sql)
5. [`20261124163000_creator_verification.sql`](migrations/20261124163000_creator_verification.sql)
6. [`20261124164000_public_creator_profiles.sql`](migrations/20261124164000_public_creator_profiles.sql)
7. [`20261124165000_leaderboard.sql`](migrations/20261124165000_leaderboard.sql)
8. [`20261124166000_avatar_moderation.sql`](migrations/20261124166000_avatar_moderation.sql)
9. [`20261124170000_delete_sg_game_account.sql`](migrations/20261124170000_delete_sg_game_account.sql)
10. [`20261201191500_social_profiles.sql`](migrations/20261201191500_social_profiles.sql)
11. [`20261201202900_people_notifications.sql`](migrations/20261201202900_people_notifications.sql)

Если база настроена по прежней версии этой инструкции (список заканчивался миграцией удаления аккаунта), примени ранее пропущенные миграции с `20261124162000` по `20261124166000` по порядку, затем последнюю. Не повторяй миграции, уже отмеченные применёнными в Supabase. Для пустого проекта примени весь список последовательно.

Последняя миграция исправляет RPC рейтинга: в первоначальном варианте `get_sg_game_leaderboard` внешний запрос обращался к `avatar_moderation_status`, не включённому в CTE `top_players`. Также она назначает всем существующим аккаунтам уникальный четырёхзначный ID, закрепляет ID `7777` за аккаунтом с адресом `sergeizagorodkin082@gmail.com`, настраивает приватность профиля, заявки в друзья, личные сообщения, поиск и RLS.

После миграций открой **Authentication → URL Configuration** и установи:
   - Site URL: `https://s3rggg7.github.io/SGgame/`
   - Redirect URLs: `https://s3rggg7.github.io/SGgame/collection.html` и `https://s3rggg7.github.io/SGgame/profile.html`

В **Authentication → Providers → Email** оставь включённым подтверждение почты. Для кастомного оформления писем Supabase требует подключить SMTP; без него используется стандартное письмо со ссылкой подтверждения.

Регистрация требует подтвердить почту по ссылке из письма; после этого можно войти по паролю. Забытый пароль можно восстановить по ссылке из письма, также ссылку для смены пароля можно запросить из профиля. Ник уникален без учёта регистра, проверяется сервером на недопустимые слова и может меняться в профиле, если новое имя свободно. У каждого игрока есть ID, который можно использовать для поиска. Владелец профиля выбирает режим сообщений: `public` разрешает сообщения от всех, `private` — только от друзей. Свой аватар можно загрузить в профиле: PNG, JPG или WebP размером до 2 МБ; файлы хранятся в закрытом хранилище и автоматически уменьшаются при загрузке. Удаление аккаунта доступно из профиля после повторного ввода пароля.

Ключ в `supabase-config.js` — публичный publishable key. Баланс доступен только владельцу аккаунта; публичные профили и рейтинг не раскрывают баланс. Изменения баланса и карточек выполняются серверными функциями. Никогда не добавляй в сайт `service_role` или secret key.
