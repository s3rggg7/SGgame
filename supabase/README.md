# Аккаунты и профили SG Games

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
12. [`20261201212400_profiles_console.sql`](migrations/20261201212400_profiles_console.sql)
13. [`20261202230000_enable_new_game_cards.sql`](migrations/20261202230000_enable_new_game_cards.sql)
14. [`20261203081500_disable_friend_requests_admin_id.sql`](migrations/20261203081500_disable_friend_requests_admin_id.sql)
15. [`20261203153200_disable_chat_admin_profile_edits.sql`](migrations/20261203153200_disable_chat_admin_profile_edits.sql)

Если база уже получила миграции из предыдущей версии инструкции вплоть до `20261201202900`, выполни миграции `20261201212400_profiles_console.sql`, `20261202230000_enable_new_game_cards.sql`, `20261203081500_disable_friend_requests_admin_id.sql` и `20261203153200_disable_chat_admin_profile_edits.sql` по порядку. Если уже применена миграция карточек `20261202230000_enable_new_game_cards.sql`, выполни только ещё не применённые миграции `20261203081500_disable_friend_requests_admin_id.sql` и `20261203153200_disable_chat_admin_profile_edits.sql`; если применена и `20261203081500_disable_friend_requests_admin_id.sql`, выполни только последнюю. Не повторяй миграции, уже отмеченные применёнными в Supabase. Для пустого проекта примени весь список последовательно.

Миграция `20261201202900_people_notifications.sql` исправляет RPC рейтинга: в первоначальном варианте `get_sg_game_leaderboard` внешний запрос обращался к `avatar_moderation_status`, не включённому в CTE `top_players`; она также добавляет функции уведомлений. Миграция `20261201212400_profiles_console.sql` переводит все аккаунты в приватный режим, одобряет уже загруженные аватары, включает описание профиля (до 20 слов) и защищённую RPC-консоль. Команда `/ban` блокирует вход, не удаляя аккаунт и его данные.

Миграция `20261202230000_enable_new_game_cards.sql` добавляет карточки `korven-lask` и `sbk-2k26` в список доступных для покупки и ежедневного сундука, не меняя цены или шансы наград.

Миграция `20261203081500_disable_friend_requests_admin_id.sql` отключает RPC управления друзьями, не удаляя существующие связи, и переводит проверку прав создателя на ID `7777`. Миграция `20261203153200_disable_chat_admin_profile_edits.sql` отключает чатовые RPC и доступ к таблицам переписки без удаления старых данных, удаляет `/say` из консоли и добавляет защищённое управление никами и аватарами других аккаунтов для ID `7777`. Страница чатов и настройки приватности переписки удалены из сайта.

После миграций открой **Authentication → URL Configuration** и установи:
   - Site URL: `https://s3rggg7.github.io/SGgame/`
   - Redirect URLs: `https://s3rggg7.github.io/SGgame/collection.html` и `https://s3rggg7.github.io/SGgame/profile.html`

В **Authentication → Providers → Email** оставь включённым подтверждение почты. Для кастомного оформления писем Supabase требует подключить SMTP; без него используется стандартное письмо со ссылкой подтверждения.

Регистрация требует подтвердить почту по ссылке из письма; после этого можно войти по паролю. Забытый пароль можно восстановить по ссылке из письма, также ссылку для смены пароля можно запросить из профиля. Ник уникален без учёта регистра, проверяется сервером на недопустимые слова и может меняться в профиле, если новое имя свободно. У каждого игрока есть ID. Свой аватар можно загрузить в профиле: PNG, JPG или WebP размером до 2 МБ; изображения автоматически уменьшаются при загрузке и доступны в публичных профилях. Создатель с ID `7777` может менять ники и аватары других аккаунтов в профиле. В профиле можно добавить описание длиной до 20 слов. Удаление аккаунта доступно из профиля после повторного ввода пароля.

Ключ в `supabase-config.js` — публичный publishable key. Баланс доступен только владельцу аккаунта; публичные профили и рейтинг не раскрывают баланс. Изменения баланса и карточек выполняются серверными функциями. Никогда не добавляй в сайт `service_role` или secret key.
