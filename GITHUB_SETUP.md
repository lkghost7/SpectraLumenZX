# Настройка GitHub для автообновления и сбора багов/пожеланий

## 1. Создайте репозиторий на GitHub
1. Откройте https://github.com/new
2. **Repository name:** `SpectraLumenZX`
3. **Visibility:** `Public`
4. Оставьте пустым (без README, .gitignore и License) и нажмите **Create repository**.

После этого выполните (или скажите мне — я выполню сам):
```powershell
cd G:\ZXLumenNeon\ZX
git push -u origin main
```
И при желании приложите `SpectraLumenZX.exe` в **Releases → Create a new release** (тег `v0.63`), чтобы друзья могли скачать `.exe` прямо с GitHub.

---

## 2. Как выкладывать новые версии (`0.64`, `0.65`, …)
После любых правок в интерфейсе или ядре просто выполните в папке `G:\ZXLumenNeon\ZX`:
```cmd
publish.cmd 0.64 "Краткое описание изменений"
```
Что произойдёт автоматически:
- Обновится файл `VERSION` → `0.64`
- Соберётся лёгкий пакет `updates/bundle.json.gz` (~200 КБ) и манифест `updates/version.json`
- Всё закоммитится и уйдёт на GitHub (`git push`)
- У всех запущенных эмуляторов в нижней панели вместо `Spectra Lumen ZX` начнёт моргать кнопка **`Update`**. По нажатию интерфейс обновится на `ver 0.64` **без перезапуска программы**.

---

## 3. Подключение баг-репортов и пожеланий (Cloudflare Worker, бесплатно, 2 минуты)
Чтобы баги и пожелания из приложения сразу дописывались в `feedback/bugs.md` и `feedback/wishes.md` на вашем GitHub (и при этом ваш токен никогда не попадал в `.exe`):

1. **Создайте GitHub Fine-Grained Token:**
   - https://github.com/settings/personal-access-tokens/new
   - Token name: `SpectraLumenZX-Feedback`
   - Repository access → **Only select repositories** → выберите приватный `SpectraLumenZX-feedback`
   - Permissions → Repository permissions → **Contents: Read and write**
   - Нажмите **Generate token** и скопируйте токен (`github_pat_...`).

2. **Создайте Cloudflare Worker:**
   - Зайдите на https://dash.cloudflare.com (бесплатный аккаунт) → **Workers & Pages** → **Create** → **Create Worker**
   - Имя, например: `slzx-feedback` → **Deploy** → **Edit code**
   - Вставьте целиком код из файла `dev/cloudflare_worker.js` → **Deploy**
   - В настройках воркера (**Settings → Variables and Secrets**) добавьте Secret:
     - Имя: `GITHUB_TOKEN`, значение: ваш `github_pat_...`
   - Скопируйте адрес воркера (например `https://slzx-feedback.ваше-имя.workers.dev`).

3. **Пропишите адрес в `updates/config.json`:**
   Откройте `ZX/updates/config.json` и вставьте URL в `"feedback_url"`, затем опубликуйте (`publish.cmd 0.63 "Подключён сбор багов"` или просто `python dev/build.py` + `git push`).
   Все установленные копии эмулятора сразу подхватят этот адрес автоматически — пересобирать `.exe` не потребуется!
