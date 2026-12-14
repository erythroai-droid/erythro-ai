# Erythro.ai AI Agent Rules

## Старт сессии (обязательно)

Перед любой работой прочитай `docs/context/NOW.md` — файл последних изменений и текущей эстафеты. Пока он не прочитан, код не менять. Протокол: `docs/context/HANDOFF.md`.

В конце этапа, который изменил код или решение, обнови `NOW.md`: что сделано, что осталось, следующий шаг. Коммит — только по просьбе пользователя.

## Правило проверок и тестирования (строго)
- **Никакую автоматическую проверку без разрешения не запускать.**
- Запрещено самовольно запускать тяжёлые проверки (`pnpm tsc`, `vitest`, автоматические циклы тестов через Chrome DevTools MCP по всем разрешениям и локалям) при правках стилей, вёрстки и текста.
- Все тесты, сборки и проверки — **только по прямой команде пользователя**.

## Правило двухсторонней синхронизации базы знаний (Knowledge Base Sync):
1. Если в ходе задачи создается новый архитектурный документ, шаблон, описание интеграции или отчет об ошибке:
   - Сохраняй файл в проект: `docs/[категория]/[имя].md`
   - ОБЯЗАТЕЛЬНО параллельно записывай его копию в Obsidian: `D:\Obsidian\Knowledge-Base\[категория]\[имя].md`
2. Если исправлен баг или обнаружен новый факап:
   - Обнови `docs/PITFALLS.md` в проекте И `D:\Obsidian\Knowledge-Base\05-Glossary-FAQ\pitfalls-troubleshooting.md`.

---

## Архитектурные стандарты проекта
- **Стек:** Next.js 15 App Router, React 19, TypeScript strict, Tailwind CSS, Payload CMS 3.0, PostgreSQL (Drizzle adapter).
- **RTL & Мультиязычность:** Полная поддержка EN, RU, HE. Использовать только логические классы Tailwind (`ps-`, `pe-`, `start-`, `end-`, `rtl:rotate-180`). Фиксированная ширина интерактивных элементов запрещена (стресс-тест +40% для кириллицы).
- **База знаний:** Основной репозиторий знаний и стандартов находится в `D:\Obsidian\Knowledge-Base` (доступен также через MCP-сервер `knowledge-base`).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
