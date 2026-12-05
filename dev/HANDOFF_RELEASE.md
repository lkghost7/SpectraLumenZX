# Spectra Lumen ZX — Инструкция по сборке, релизам, автообновлению и обратной связи (Handoff для любых сессий и ИИ)

Этот документ содержит всё необходимое, чтобы любая новая сессия (или другая нейросеть / разработчик) могла сразу собрать эмулятор, выложить новую версию на GitHub, обновить пользователей без перезапуска и работать с баг-репортами.

---

## 1. Репозиторий и релизы
- **GitHub (публичный, лицензия MIT):** https://github.com/lkghost7/SpectraLumenZX
- **Локальная папка Git:** `G:\ZXLumenNeon\ZX` (ветка `main`)
- **Страница релизов:** https://github.com/lkghost7/SpectraLumenZX/releases/latest
- **Прямая ссылка на `.exe`:** https://github.com/lkghost7/SpectraLumenZX/releases/latest/download/SpectraLumenZX.exe
- **Инструменты на этом ПК уже установлены и авторизованы:**
  - `git` (credential helper настроен через `gh auth setup-git`)
  - `gh` (`C:\Program Files\GitHub CLI\gh.exe`, вход выполнен под `lkghost7`)
  - `npx wrangler` (вход выполнен в Cloudflare `lkghost7@gmail.com`)

> **Важно про токены:** никакие секреты/токены **не хранятся** в репозитории и `.exe` (GitHub автоматически отзывает токены, попавшие в публичный код). Для `git push` и `gh release` используются системные сессии `gh`, а для приёма багов и пожеланий токен `GITHUB_TOKEN` хранится только в зашифрованных Secrets Cloudflare Worker.

---

## 2. Как выпустить новую версию (`0.64`, `0.65`, …)

### Обычное обновление (UI / JS / ядро — обновляется у пользователей БЕЗ перезапуска `.exe`!)
1. Внесите правки в файлы в `G:\ZXLumenNeon\ZX\dev\src\` (`index.html`, `app.js`, `net.js`, `plus.js`, `z80.js` и т.д.).
2. Выполните из папки `G:\ZXLumenNeon\ZX`:
   ```cmd
   publish.cmd 0.65 "Краткое описание изменений"
   ```
Что произойдёт автоматически (`dev/publish.py`):
- Запишет `0.65` в файл `VERSION`.
- Запустит `dev/build.py`: соберёт локальный `ZX.html` + компактный `updates/bundle.json.gz` (~195 КБ) + `updates/version.json` с SHA-256.
- Подтянет свежие баги/пожелания (`git pull --rebase origin main`).
- Сделает `git commit`, `git push origin main` и запушит тег `v0.65`.
- GitHub Actions (`.github/workflows/release.yml`) автоматически создаст страницу релиза `v0.65`.
- У всех запущенных копий Spectra Lumen ZX в нижней панели вместо `Spectra Lumen ZX` замигает плашка **`Update`** — по клику программа за ~1 с скачает 195 КБ, склеит новый `ZX.html` в `%LOCALAPPDATA%\SpectraLumenZX\updates\` и обновит окно через `win.load_url(...)` без перезапуска `.exe`.

### Обновление с пересборкой `SpectraLumenZX.exe` (если менялись `run.py`, `updater.py`, `catalog.py`, `netrelay.py` или нужно обновить файл в Releases)
```cmd
publish.cmd 0.65 "Описание изменений" --exe
```
- Если новый Python-код обязателен для всех старых `.exe`, заранее поднимите `"min_exe": "0.65"` в `updates/config.json` — тогда старые `.exe` автоматически скачают и тихо заменят себя из GitHub Releases.
- Если `SpectraLumenZX.exe` сейчас запущен, его нужно закрыть перед сборкой `--exe`.

### Локальная сборка без отправки на GitHub
```cmd
python dev/build.py
```
или `publish.cmd 0.65 "тест" --no-push`.

---

## 3. Архитектура автообновления
- **`VERSION`** — единый источник номера версии (`0.64`, `0.65`, …).
- **`updates/config.json`** — настройки репозитория, `min_exe`, `feedback_url` и `exe_url`.
- **`updates/version.json`** — публичный манифест на GitHub (`https://raw.githubusercontent.com/lkghost7/SpectraLumenZX/main/updates/version.json`).
- **`updates/bundle.json.gz`** — сжатый JSON (~195 КБ) с шаблоном `index.html` и всем JS-кодом (без тяжёлых 67 МБ статических баз `netgames.js`, `netready.js`, ROM и тем).
- **`updater.py`** (используется из `run.py`) — проверяет `version.json`, скачивает `bundle.json.gz`, сверяет SHA-256, извлекает 4 статических блока из встроенного `ZX.html` по маркерам `__SLZX_*_START__/__END__`, сохраняет обновлённый `%LOCALAPPDATA%\SpectraLumenZX\updates\ZX-<ver>.html` и перегружает WebView2 без закрытия окна.
- В `.gitignore` исключены тяжёлые бинарники (`ZX.html`, `SpectraLumenZX.exe`, `dev/src/netgames.js`, `dev/src/netready.js`, `.wrangler/`), чтобы история Git оставалась лёгкой (~17 МБ).

---

## 4. Баг-репорты (🐞) и пожелания (💡) — приватно
- **Приватный репозиторий (видит только `lkghost7`):** https://github.com/lkghost7/SpectraLumenZX-feedback
  - `feedback/bugs.md` — https://github.com/lkghost7/SpectraLumenZX-feedback/blob/main/feedback/bugs.md
  - `feedback/wishes.md` — https://github.com/lkghost7/SpectraLumenZX-feedback/blob/main/feedback/wishes.md
- **Сервер-посредник:** Cloudflare Worker `https://slzx-feedback.lkghost7.workers.dev`
  - Код воркера: `dev/cloudflare_worker.js`
  - Конфиг деплоя: `dev/wrangler.toml` (`GITHUB_REPO = "lkghost7/SpectraLumenZX-feedback"`)
  - Обновить воркер при правках: `cd dev && npx wrangler deploy`
  - Обновить токен GitHub (если когда-либо отзовёте/пересоздадите):
    `cd dev && echo "<новый_github_pat>" | npx wrangler secret put GITHUB_TOKEN`
  - Нужные права токена: Fine-Grained PAT для `lkghost7/SpectraLumenZX-feedback`, `Contents: Read and write`.
