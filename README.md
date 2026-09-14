# Отчёт РК

Браузерное приложение для проверки отчётов резервного копирования Commvault. Файл обрабатывается локально в браузере и не отправляется на сервер.

## Запуск

```bash
bun install
bun run dev
```

После запуска откройте адрес Vite.

Production-сборка:

```bash
bun run build
```

Результат находится в `dist`. Плагин `vite-plugin-singlefile` встраивает JavaScript и CSS в один `index.html`.

## Форматы

- `txt` — plain-text отчёты Commvault;
- `csv` — обычный CSV и вариант с дополнительным экранированием строк;
- `eml` — HTML-таблица письма или plain-text fallback;
- `msg` — тело сообщения через `MsgReader`;
- `docx` — таблицы Word через `mammoth`;
- `pdf` — пока не реализовано.

## Новый экстрактор

1. Создайте файл в `src/core/` с функцией `Promise<BackupJobRecords>`.
2. Преобразуйте строки отчёта в `BackupJobItem`.
3. Используйте общий parser из `src/utils/backupJobParser.ts`.
4. Подключите расширение в `src/core/fileProcessor.ts`.
5. Проверьте проект командой `bun run build`.
