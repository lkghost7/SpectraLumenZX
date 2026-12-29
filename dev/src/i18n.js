"use strict";
(function () {
  // ---------- Мультиязычность (EN по умолчанию, ES, PL, RU) ----------
  const LANGS = [
    ['en', 'EN', 'English'],
    ['ru', 'RU', 'Русский'],
    ['es', 'ES', 'Español'],
    ['pl', 'PL', 'Polski'],
  ];
  const LANG_IDX = { en: 0, es: 1, pl: 2 };   // позиция перевода в массивах ниже; нет перевода — берётся English

  // Точные совпадения: русский -> [English, Español, Polski]
  const D = {
    // --- index.html / верхняя и нижняя панели / стартовый экран ---
    'Каталог игр': ['Game Catalog', 'Catálogo de juegos', 'Katalog gier'],
    'Каталог игр (Ctrl+L)': ['Game Catalog (Ctrl+L)', 'Catálogo de juegos (Ctrl+L)', 'Katalog gier (Ctrl+L)'],
    'Игра по сети': ['Netplay', 'Juego en red', 'Gra sieciowa'],
    'Игра по сети вдвоём (Ctrl+N)': ['2-Player Netplay (Ctrl+N)', 'Juego en red para 2 (Ctrl+N)', 'Gra sieciowa dla 2 graczy (Ctrl+N)'],
    'Улучшенные версии': ['Enhanced Versions', 'Versiones mejoradas', 'Wersje ulepszone'],
    'Улучшенные версии (Ctrl+A)': ['Enhanced Versions (Ctrl+A)', 'Versiones mejoradas (Ctrl+A)', 'Wersje ulepszone (Ctrl+A)'],
    'Обратная связь': ['Feedback', 'Comentarios', 'Opinie'],
    'Обратная связь: баг-репорт или пожелание': ['Feedback: bug report or suggestion', 'Comentarios: reportar error o sugerencia', 'Opinie: zgłoszenie błędu lub sugestia'],
    'Свернуть': ['Minimize', 'Minimizar', 'Minimalizuj'],
    'На весь экран и обратно (Alt+Enter, F11)': ['Toggle fullscreen (Alt+Enter, F11)', 'Pantalla completa (Alt+Enter, F11)', 'Przełącz pełny ekran (Alt+Enter, F11)'],
    'Вернуть окно (Alt+Enter, F11)': ['Exit fullscreen (Alt+Enter, F11)', 'Salir de pantalla completa (Alt+Enter, F11)', 'Wyjdź z pełnego ekranu (Alt+Enter, F11)'],
    'Закрыть': ['Close', 'Cerrar', 'Zamknij'],
    'Закрыть (Esc)': ['Close (Esc)', 'Cerrar (Esc)', 'Zamknij (Esc)'],
    'Открыть игру': ['Open game', 'Abrir juego', 'Otwórz grę'],
    'Открыть файл': ['Open file', 'Abrir archivo', 'Otwórz plik'],
    'Открыть файл…': ['Open file…', 'Abrir archivo…', 'Otwórz plik…'],
    'Вставить диск / ленту…': ['Insert disk / tape…', 'Insertar disco / cinta…', 'Włóż dyskietkę / taśmę…'],
    'Перетащите файл в окно или откройте меню правой кнопкой мыши.': ['Drag a file into the window or right-click to open the menu.', 'Arrastra un archivo a la ventana o haz clic derecho para abrir el menú.', 'Przeciągnij plik do okna lub kliknij prawym przyciskiem, aby otworzyć menu.'],
    'Щёлкните правой кнопкой по верхней панели, чтобы добавить значки.': ['Right-click the top bar to customize icons.', 'Haz clic derecho en la barra superior para personalizar los iconos.', 'Kliknij prawym przyciskiem górny pasek, aby dostosować ikony.'],
    'Этот пресет может мешать нестандартному управлению в играх.': ['This preset may interfere with custom game controls.', 'Este ajuste puede interferir con controles personalizados en algunos juegos.', 'To ustawienie może kolidować z niestandardowym sterowaniem w grach.'],
    'Дополнительное управление': ['Secondary controls', 'Controles secundarios', 'Sterowanie dodatkowe'],
    'Основное управление': ['Primary controls', 'Controles principales', 'Sterowanie główne'],
    'включить без игры (BASIC)': ['boot without a game (BASIC)', 'iniciar sin juego (BASIC)', 'uruchom bez gry (BASIC)'],
    'Открывать файлы Спектрума двойным щелчком в этой программе?': ['Open Spectrum files in this app on double-click?', '¿Abrir archivos de Spectrum con doble clic en esta app?', 'Otwierać pliki Spectrum w tym programie po dwukrotnym kliknięciu?'],
    'Связать': ['Associate', 'Asociar', 'Skojarz'],
    'не сейчас': ['not now', 'ahora no', 'nie teraz'],
    'Отпустите — игра запустится': ['Drop to launch the game', 'Suelta para iniciar el juego', 'Upuść, aby uruchomić grę'],
    'файл или архив, формат определится сам · с Shift — сменить ленту/диск без сброса': ['file or archive, auto-detected · hold Shift to swap tape/disk without reset', 'archivo o ZIP, detección automática · mantén Shift para cambiar cinta/disco sin reiniciar', 'plik lub archiwum, format wykrywany automatycznie · z Shift — zmień taśmę/dyskietkę bez resetu'],
    'выключен': ['off', 'apagado', 'wył.'],
    'Какое ядро сейчас загружено': ['Currently loaded Spectrum core', 'Núcleo de Spectrum cargado actualmente', 'Aktualnie załadowany rdzeń Spectrum'],
    'Файлы в архиве': ['Files in archive', 'Archivos en el ZIP', 'Pliki w archiwum'],
    'Частота процессора': ['CPU frequency', 'Frecuencia de CPU', 'Częstotliwość procesora'],
    'ЦП': ['CPU', 'CPU', 'CPU'],
    'Frame Mesh — смешивание кадров': ['Frame Mesh — frame blending', 'Frame Mesh — mezcla de fotogramas', 'Frame Mesh — mieszanie klatek'],
    'Фильтр картинки — щёлкните, чтобы сменить': ['Picture filter — click to change', 'Filtro de imagen — haz clic para cambiar', 'Filtr obrazu — kliknij, aby zmienić'],
    'фильтр': ['filter', 'filtro', 'filtr'],
    'Тип управления — щёлкните, чтобы сменить': ['Control type — click to change', 'Tipo de control — haz clic para cambiar', 'Typ sterowania — kliknij, aby zmienić'],
    'управление': ['controls', 'controles', 'sterowanie'],
    'Громкость': ['Volume', 'Volumen', 'Głośność'],
    'Выключить / включить звук': ['Mute / unmute audio', 'Silenciar / activar sonido', 'Wycisz / włącz dźwięk'],
    'Звук выключен': ['Sound muted', 'Sonido silenciado', 'Dźwięk wyciszony'],
    'Звук выключить / включить': ['Mute / unmute sound', 'Silenciar / activar sonido', 'Wycisz / włącz dźwięk'],
    'Управление': ['Controls', 'Controles', 'Sterowanie'],
    'Настройки': ['Settings', 'Ajustes', 'Ustawienia'],
    'Геймпад': ['Gamepad', 'Mando', 'Gamepad'],
    'Клавиатура': ['Keyboard', 'Teclado', 'Klawiatura'],
    'Горячие клавиши': ['Hotkeys', 'Atajos', 'Skróty klawiszowe'],
    'Дополнительные настройки: лента, перемотка, кэш, журнал сбоев': ['Advanced settings: tape, rewind, cache, crash log', 'Ajustes avanzados: cinta, rebobinado, caché, registro de errores', 'Ustawienia zaawansowane: taśma, przewijanie, pamięć podręczna, dziennik awarii'],
    'Назначить': ['Assign', 'Asignar', 'Przypisz'],
    'Снять назначение': ['Clear binding', 'Quitar asignación', 'Usuń przypisanie'],
    '← к сетевой игре': ['← back to netplay', '← volver al juego en red', '← powrót do gry sieciowej'],
    '🐞 Баг-репорт': ['🐞 Bug report', '🐞 Reportar error', '🐞 Zgłoszenie błędu'],
    '💡 Пожелание': ['💡 Suggestion', '💡 Sugerencia', '💡 Sugestia'],
    'Опишите, что произошло и в какой игре/момент…': ['Describe what happened and in which game/moment…', 'Describe qué ocurrió y en qué juego o momento…', 'Opisz, co się stało, w jakiej grze i w jakim momencie…'],
    'Напишите, что хотелось бы улучшить или добавить…': ['Write what you would like to improve or add…', 'Escribe qué te gustaría mejorar o añadir…', 'Napisz, co chcesz ulepszyć lub dodać…'],
    'Имя или ник (необязательно)': ['Name or nickname (optional)', 'Nombre o apodo (opcional)', 'Imię lub nick (opcjonalnie)'],
    'Отправить': ['Send', 'Enviar', 'Wyślij'],
    'Отправка…': ['Sending…', 'Enviando…', 'Wysyłanie…'],
    'Отправлено!': ['Sent!', '¡Enviado!', 'Wysłano!'],
    'Напишите хотя бы пару слов': ['Please write at least a few words', 'Escribe al menos unas palabras', 'Napisz choć kilka słów'],
    'Напишите хотя бы пару слов перед отправкой.': ['Please write at least a few words before sending.', 'Escribe al menos unas palabras antes de enviar.', 'Napisz choć kilka słów przed wysłaniem.'],
    'Спасибо! Баг-репорт отправлен.': ['Thank you! Bug report sent.', '¡Gracias! Reporte de error enviado.', 'Dziękujemy! Zgłoszenie błędu wysłane.'],
    'Спасибо! Пожелание отправлено.': ['Thank you! Suggestion sent.', '¡Gracias! Sugerencia enviada.', 'Dziękujemy! Sugestia wysłana.'],
    'Спасибо! Сообщение отправлено.': ['Thank you! Message sent.', '¡Gracias! Mensaje enviado.', 'Dziękujemy! Wiadomość wysłana.'],
    'Не удалось отправить': ['Failed to send', 'No se pudo enviar', 'Nie udało się wysłać'],
    'Ошибка при отправке': ['Error while sending', 'Error al enviar', 'Błąd podczas wysyłania'],
    'Ошибка сервера': ['Server error', 'Error del servidor', 'Błąd serwera'],
    'Нет связи с сервером': ['No connection to server', 'Sin conexión con el servidor', 'Brak połączenia z serwerem'],
    'Сервер приёма сообщений ещё не подключён': ['Feedback server is not connected yet', 'El servidor de comentarios aún no está conectado', 'Serwer opinii nie jest jeszcze podłączony'],

    // --- Автообновление ---
    'Нажмите, чтобы обновить без перезапуска': ['Click to update without restarting', 'Haz clic para actualizar sin reiniciar', 'Kliknij, aby zaktualizować bez ponownego uruchamiania'],
    'Нажмите, чтобы обновить интерфейс': ['Click to update interface', 'Haz clic para actualizar la interfaz', 'Kliknij, aby zaktualizować interfejs'],
    'Обновления': ['Updates', 'Actualizaciones', 'Aktualizacje'],
    'Автообновление': ['Auto-update', 'Autoactualización', 'Automatyczna aktualizacja'],
    'Проверить обновления': ['Check for updates', 'Buscar actualizaciones', 'Sprawdź aktualizacje'],
    'Проверить сейчас': ['Check now', 'Buscar ahora', 'Sprawdź teraz'],
    'Проверяю…': ['Checking…', 'Comprobando…', 'Sprawdzanie…'],
    'Проверяю обновления…': ['Checking for updates…', 'Buscando actualizaciones…', 'Sprawdzanie aktualizacji…'],
    'Обновляю…': ['Updating…', 'Actualizando…', 'Aktualizowanie…'],
    'Обновлений нет': ['No updates available', 'No hay actualizaciones', 'Brak dostępnych aktualizacji'],
    'Не удалось проверить обновления': ['Could not check for updates', 'No se pudieron comprobar actualizaciones', 'Nie udało się sprawdzić aktualizacji'],
    'Нет связи с GitHub': ['No connection to GitHub', 'Sin conexión con GitHub', 'Brak połączenia z GitHub'],
    'Сначала выйдите из сетевой игры': ['Leave the netplay game first', 'Sal primero de la partida en red', 'Najpierw opuść grę sieciową'],
    'Не удалось применить обновление': ['Failed to apply update', 'No se pudo aplicar la actualización', 'Nie udało się zastosować aktualizacji'],
    'Ошибка при установке обновления': ['Error installing update', 'Error al instalar la actualización', 'Błąd podczas instalacji aktualizacji'],

    // --- Контекстное меню и панель ---
    'Пауза': ['Pause', 'Pausa', 'Pauza'],
    'Продолжить': ['Resume', 'Continuar', 'Wznów'],
    'Сохранить состояние': ['Save state', 'Guardar estado', 'Zapisz stan'],
    'Загрузить состояние': ['Load state', 'Cargar estado', 'Wczytaj stan'],
    'Перемотать назад': ['Rewind', 'Rebobinar', 'Przewijanie wstecz'],
    'Перемотать вперёд': ['Fast forward', 'Avance rápido', 'Przewijanie do przodu'],
    'Перемотка назад (держать)': ['Rewind (hold)', 'Rebobinar (mantener)', 'Przewijanie wstecz (przytrzymaj)'],
    'Перемотка вперёд (держать)': ['Fast forward (hold)', 'Avance rápido (mantener)', 'Przewijanie do przodu (przytrzymaj)'],
    'Перезапустить игру': ['Restart game', 'Reiniciar juego', 'Uruchom grę ponownie'],
    'Сброс к стартовому экрану': ['Reset to start screen', 'Volver al inicio', 'Reset do ekranu startowego'],
    'Клавиатура Спектрума': ['Spectrum keyboard', 'Teclado Spectrum', 'Klawiatura Spectrum'],
    'Прервать сетевую игру': ['Leave netplay game', 'Salir de la partida en red', 'Opuść grę sieciową'],
    'Значки в панели': ['Toolbar icons', 'Iconos de la barra', 'Ikony paska'],
    'Значки и разделители переставляются мышью. Разделитель — пустое место шириной со значок.': ['Drag icons and spacers to reorder. A spacer is an icon-wide gap.', 'Arrastra iconos y separadores para reordenar. Un separador es un espacio vacío del ancho de un icono.', 'Przeciągaj ikony i odstępy, aby zmienić kolejność. Odstęp to puste miejsce szerokości ikony.'],
    'Закрепить панель': ['Lock toolbar', 'Bloquear barra', 'Zablokuj pasek'],
    'Панель закреплена: значки не перетаскиваются.': ['Toolbar locked: icons cannot be dragged.', 'Barra bloqueada: los iconos no se pueden arrastrar.', 'Pasek zablokowany: ikon nie można przeciągać.'],
    'Убрать этот разделитель': ['Remove this spacer', 'Quitar este separador', 'Usuń ten odstęp'],
    'Убрать все разделители': ['Remove all spacers', 'Quitar todos los separadores', 'Usuń wszystkie odstępy'],
    'Разделитель · пустое место шириной со значок': ['Spacer · empty gap one icon wide', 'Separador · espacio del ancho de un icono', 'Odstęp · puste miejsce szerokości ikony'],

    // --- Фильтры, CPU, Frame Mesh ---
    'Фильтр картинки': ['Picture filter', 'Filtro de imagen', 'Filtr obrazu'],
    'Без фильтра': ['No filter', 'Sin filtro', 'Bez filtra'],
    'Билинейный': ['Bilinear', 'Bilineal', 'Dwuliniowy'],
    'Кадры Спектрума смешиваются между собой: движение идёт плавнее.': ['Spectrum frames blend together for smoother motion.', 'Los fotogramas de Spectrum se mezclan para un movimiento más suave.', 'Klatki Spectrum mieszają się ze sobą, dając płynniejszy ruch.'],
    'Frame Mesh: 0 (выкл)': ['Frame Mesh: 0 (off)', 'Frame Mesh: 0 (apagado)', 'Frame Mesh: 0 (wył.)'],
    'Frame Mesh: режим Plus': ['Frame Mesh: Plus mode', 'Frame Mesh: modo Plus', 'Frame Mesh: tryb Plus'],
    'Шаг — 0.05 (по 0.175 МГц), от 3.5 до 7 МГц. Игра идёт быстрее, картинка и звук остаются ровными. Многие игры ломаются от разгона — тогда верните 3.5 МГц.': [
      'Step 0.05 (0.175 MHz), from 3.5 to 7 MHz. Runs faster with steady video and sound. Some games break when overclocked — reset to 3.5 MHz if needed.',
      'Paso de 0.05 (0.175 MHz), de 3.5 a 7 MHz. Va más rápido con imagen y sonido estables. Algunos juegos fallan con overclock — vuelve a 3.5 MHz si ocurre.',
      'Krok 0.05 (0.175 MHz), od 3.5 do 7 MHz. Gra działa szybciej, obraz i dźwięk pozostają płynne. Niektóre gry psują się po podkręceniu — w razie potrzeby wróć do 3.5 MHz.'
    ],
    'От −30% до +30% от базового темпа. Двойной щелчок по ползунку — сброс на 0%. Плавность 60–240 Гц остаётся прежней.': [
      'From −30% to +30% of base speed. Double-click slider to reset to 0%. 60–240 Hz smoothness stays intact.',
      'De −30% a +30% de la velocidad base. Doble clic en el deslizador para 0%. La fluidez 60–240 Hz se mantiene.',
      'Od −30% do +30% tempa bazowego. Dwukrotne kliknięcie suwaka — reset do 0%. Płynność 60–240 Hz pozostaje bez zmian.'
    ],
    'Темп': ['Tempo', 'Ritmo', 'Tempo'],
    'Темп игры: от −30% (×0.70) до +30% (×1.30). Двойной щелчок — 0%. Меняется прямо во время игры.': [
      'Game speed: −30% (×0.70) to +30% (×1.30). Double-click for 0%. Can be changed mid-game.',
      'Velocidad del juego: −30% (×0.70) a +30% (×1.30). Doble clic para 0%. Se puede cambiar en partida.',
      'Tempo gry: od −30% (×0.70) do +30% (×1.30). Dwukrotne kliknięcie — 0%. Można zmieniać w trakcie gry.'
    ],

    // --- Настройки, Advanced, Управление ---
    'Тема': ['Theme', 'Tema', 'Motyw'],
    'О программе': ['About', 'Acerca de', 'O programie'],
    'Эмулятор ZX Spectrum с каталогом игр, улучшенными версиями и игрой по сети': ['ZX Spectrum emulator with a game catalog, enhanced versions and netplay', 'Emulador de ZX Spectrum con catálogo de juegos, versiones mejoradas y juego en red', 'Emulator ZX Spectrum z katalogiem gier, wersjami ulepszonymi i grą sieciową'],
    'Разработал': ['Developed by', 'Desarrollado por', 'Stworzył'],
    'Почта': ['Email', 'Correo', 'E-mail'],
    'Исходный код': ['Source code', 'Código fuente', 'Kod źródłowy'],
    'Скопировать почту': ['Copy email', 'Copiar correo', 'Kopiuj e-mail'],
    'Идеи, ошибки и предложения — пишите на почту или в GitHub.': ['Ideas, bug reports and suggestions — reach out by email or on GitHub.', 'Ideas, errores y sugerencias: escribe por correo o en GitHub.', 'Pomysły, błędy i sugestie — pisz na e-mail lub na GitHub.'],
    '© 2026 LkGhost · Лицензия MIT': ['© 2026 LkGhost · MIT License', '© 2026 LkGhost · Licencia MIT', '© 2026 LkGhost · Licencja MIT'],
    'Лента': ['Tape', 'Cinta', 'Taśma'],
    'Показывать ленту и звук': ['Show tape loading & sound', 'Mostrar carga de cinta y sonido', 'Pokazuj wczytywanie taśmy i dźwięk'],
    'Скорость:': ['Speed:', 'Velocidad:', 'Szybkość:'],
    'мгновенно': ['instant', 'instantánea', 'natychmiast'],
    'Перемотка': ['Rewind / Fast forward', 'Rebobinado / Avance', 'Przewijanie'],
    'Файлы': ['Files', 'Archivos', 'Pliki'],
    'Связать файлы с программой': ['Associate files with app', 'Asociar archivos con la app', 'Skojarz pliki z programem'],
    'Убрать связь': ['Remove association', 'Quitar asociación', 'Usuń skojarzenie'],
    'Файлы рядом с программой': ['Local files', 'Archivos locales', 'Pliki lokalne'],
    'Кэшировать скачанные игры и картинки каталога': ['Cache downloaded catalog games and thumbnails', 'Guardar en caché juegos e imágenes del catálogo', 'Przechowuj w pamięci podręcznej pobrane gry i miniatury katalogu'],
    'Появится папка data: каталог и картинки не будут скачиваться заново. Выключено — всё хранится во временной папке и удаляется при выходе.': [
      'Creates a data folder so catalog thumbnails and games are not re-downloaded. Off — stored temporarily and deleted on exit.',
      'Crea una carpeta data para no volver a descargar el catálogo ni imágenes. Desactivado — se guarda temporalmente y se borra al salir.',
      'Tworzy folder data, aby katalog i miniatury nie były pobierane ponownie. Wyłączone — wszystko trafia do folderu tymczasowego i jest usuwane przy wyjściu.'
    ],
    'Сохранять журнал сбоев (crash.log)': ['Save crash log (crash.log)', 'Guardar registro de errores (crash.log)', 'Zapisuj dziennik awarii (crash.log)'],
    'Ошибки программы, падения и сетевые проблемы пишутся в crash.log рядом с SpectraLumenZX.exe.': [
      'App errors, crashes and network issues are written to crash.log next to SpectraLumenZX.exe.',
      'Los errores de la app, cierres y problemas de red se guardan en crash.log junto a SpectraLumenZX.exe.',
      'Błędy programu, awarie i problemy sieciowe są zapisywane w crash.log obok SpectraLumenZX.exe.'
    ],
    'Нажмите на клавишу, чтобы переназначить её.': ['Click any key to rebind it.', 'Haz clic en cualquier tecla para reasignarla.', 'Kliknij klawisz, aby zmienić jego przypisanie.'],
    'Стрелки и огонь:': ['Arrows & fire:', 'Direcciones y disparo:', 'Strzałki i ogień:'],
    'Крестовина, стик и A:': ['D-pad, stick & A:', 'Cruceta, stick y A:', 'Krzyżak, gałka i A:'],
    'Своя': ['Custom', 'Personalizado', 'Własne'],
    'своя': ['custom', 'personalizado', 'własne'],
    'Геймпад не найден — подключите его и нажмите любую кнопку. Раскладку можно настроить заранее.': [
      'No gamepad detected — connect one and press any button. You can configure bindings in advance.',
      'No se detectó mando — conéctalo y pulsa cualquier botón. Puedes configurar los botones antes.',
      'Nie wykryto gamepada — podłącz go i naciśnij dowolny przycisk. Przypisania możesz skonfigurować wcześniej.'
    ],
    '+ Добавить клавишу': ['+ Add key', '+ Añadir tecla', '+ Dodaj klawisz'],
    'Добавить клавишу': ['Add key', 'Añadir tecla', 'Dodaj klawisz'],
    'Сбросить по умолчанию': ['Reset to defaults', 'Restablecer por defecto', 'Przywróć domyślne'],
    'Раскладка сброшена': ['Bindings reset', 'Controles restablecidos', 'Przypisania zresetowane'],
    'Горячие клавиши сброшены': ['Hotkeys reset', 'Atajos restablecidos', 'Skróty klawiszowe zresetowane'],
    'Щёлкните по клавише и нажмите новую. Одна клавиша — одно действие: если она была занята, прежнее действие остаётся без клавиши.': [
      'Click a key and press a new one. One key per action: if already used, the previous action becomes unbound.',
      'Haz clic en una tecla y pulsa una nueva. Una tecla por acción: si ya estaba usada, la acción anterior queda sin tecla.',
      'Kliknij klawisz i naciśnij nowy. Jeden klawisz — jedna akcja: jeśli był już zajęty, poprzednia akcja zostaje nieprzypisana.'
    ],
    'Всегда работают: Ctrl+O — открыть файл, Alt+Enter — полный экран, на геймпаде Select + Start — сброс к стартовому экрану.': [
      'Always active: Ctrl+O — open file, Alt+Enter — fullscreen, gamepad Select + Start — return to start screen.',
      'Siempre activos: Ctrl+O — abrir archivo, Alt+Enter — pantalla completa, mando Select + Start — volver al inicio.',
      'Zawsze aktywne: Ctrl+O — otwórz plik, Alt+Enter — pełny ekran, na gamepadzie Select + Start — reset do ekranu startowego.'
    ],
    'Щёлкните и нажмите новую клавишу': ['Click and press a new key', 'Haz clic y pulsa una nueva tecla', 'Kliknij i naciśnij nowy klawisz'],
    'Щёлкните и нажмите новую клавишу (правая кнопка — сбросить)': ['Click and press a new key (right-click to reset)', 'Haz clic y pulsa una nueva tecla (clic derecho para restablecer)', 'Kliknij i naciśnij nowy klawisz (prawy przycisk — reset)'],
    'нажмите клавишу…': ['press a key…', 'pulsa una tecla…', 'naciśnij klawisz…'],
    'Для всех видов управления': ['For all control types', 'Para todos los tipos de control', 'Dla wszystkich typów sterowania'],
    'Сбросить · все виды управления': ['Reset · all control types', 'Restablecer · todos los controles', 'Resetuj · wszystkie typy sterowania'],
    'Отмена': ['Cancel', 'Cancelar', 'Anuluj'],
    'Клавиша изменена для всех видов управления': ['Key changed for all control types', 'Tecla cambiada para todos los controles', 'Klawisz zmieniony dla wszystkich typów sterowania'],
    'Клавиша возвращена по умолчанию везде': ['Key reset to default everywhere', 'Tecla restablecida por defecto en todos', 'Przywrócono domyślny klawisz wszędzie'],
    'Kempston-джойстик': ['Kempston joystick', 'Joystick Kempston', 'Joystick Kempston'],
    'Зелёная метка на клавише — она уже назначена на другую кнопку (на какую — написано в метке).': [
      'Green border means this key is already bound to another button (shown in the badge).',
      'El borde verde indica que la tecla ya está asignada a otro botón (mostrado en la etiqueta).',
      'Zielona ramka oznacza, że klawisz jest już przypisany do innego przycisku (pokazanego na etykiecie).'
    ],
    'не назначено': ['unbound', 'sin asignar', 'nieprzypisane'],
    'Огонь': ['Fire', 'Disparo', 'Ogień'],
    'огонь': ['fire', 'disparo', 'ogień'],
    'Турбо': ['Turbo', 'Turbo', 'Turbo'],
    'турбо': ['turbo', 'turbo', 'turbo'],
    'Турбо (автоогонь)': ['Turbo (autofire)', 'Turbo (autodisparo)', 'Turbo (autostrzał)'],
    'Вверх': ['Up', 'Arriba', 'Góra'],
    'Вниз': ['Down', 'Abajo', 'Dół'],
    'Влево': ['Left', 'Izquierda', 'Lewo'],
    'Вправо': ['Right', 'Derecha', 'Prawo'],
    'Действие': ['Action', 'Acción', 'Akcja'],
    'Пробел': ['Space', 'Espacio', 'Spacja'],
    'Убрать': ['Remove', 'Quitar', 'Usuń'],
    'Убрать клавишу': ['Remove key', 'Quitar tecla', 'Usuń klawisz'],
    'Тип управления · клавиатура': ['Control type · keyboard', 'Tipo de control · teclado', 'Typ sterowania · klawiatura'],
    'Тип управления · геймпад': ['Control type · gamepad', 'Tipo de control · mando', 'Typ sterowania · gamepad'],
    'Тип управления · сетевая игра': ['Control type · netplay', 'Tipo de control · juego en red', 'Typ sterowania · gra sieciowa'],
    'Kempston · сетевой': ['Kempston · netplay', 'Kempston · en red', 'Kempston · gra sieciowa'],
    'Kempston · сеть': ['Kempston · net', 'Kempston · red', 'Kempston · sieć'],
    'В сетевой игре у обоих игроков Kempston. Игра получит управление в том виде, какое ей нужно.': [
      'In netplay both players use Kempston. The game receives whichever input scheme it expects.',
      'En juego en red ambos jugadores usan Kempston. El juego recibe el tipo de control que necesita.',
      'W grze sieciowej obaj gracze używają Kempston. Gra otrzymuje sterowanie w takiej postaci, jakiej oczekuje.'
    ],
    'Недоступно в сетевой игре': ['Unavailable during netplay', 'No disponible en juego en red', 'Niedostępne w grze sieciowej'],
    'В сетевой игре это выключено': ['Disabled during netplay', 'Desactivado en juego en red', 'Wyłączone w grze sieciowej'],
    'В сетевой игре частота процессора не меняется': ['CPU speed cannot be changed during netplay', 'No se puede cambiar la CPU en juego en red', 'W grze sieciowej nie można zmienić częstotliwości procesora'],
    'В сетевой игре темп меняется только в комнате до старта': ['In netplay, speed is set in the room before starting', 'En red, la velocidad solo se cambia en la sala antes de empezar', 'W grze sieciowej tempo ustawia się w pokoju przed startem'],
    'Caps Shift и Symbol Shift залипают до следующей клавиши': ['Caps Shift and Symbol Shift latch until the next key', 'Caps Shift y Symbol Shift se mantienen hasta la siguiente tecla', 'Caps Shift i Symbol Shift pozostają wciśnięte do następnego klawisza'],
    'Убрать (Tab)': ['Hide (Tab)', 'Ocultar (Tab)', 'Ukryj (Tab)'],

    // --- Plus ---
    'Играть Plus': ['Play Plus', 'Jugar Plus', 'Graj w Plus'],
    'Оригинал': ['Original', 'Original', 'Oryginał'],
    'Та же игра без улучшений — для сравнения': ['Same game without enhancements — for comparison', 'El mismo juego sin mejoras — para comparar', 'Ta sama gra bez ulepszeń — do porównania'],
    'Игра остаётся оригинальной программой: Plus выравнивает темп и дорисовывает движение между кадрами игры.': [
      'The game remains the original program: Plus smooths pacing and interpolates motion between frames.',
      'El juego sigue siendo el original: Plus estabiliza el ritmo e interpola el movimiento entre fotogramas.',
      'Gra pozostaje oryginalnym programem: Plus wyrównuje tempo i dorysowuje ruch między klatkami gry.'
    ],

    // --- Тосты и статусы эмулятора ---
    'Состояние загружено': ['State loaded', 'Estado cargado', 'Stan wczytany'],
    'Геймпад отключён': ['Gamepad disconnected', 'Mando desconectado', 'Gamepad odłączony'],
    'Полный экран': ['Fullscreen', 'Pantalla completa', 'Pełny ekran'],
    'Полный экран · вернуть: Alt+Enter, F11 или кнопка в правом верхнем углу': ['Fullscreen · press Alt+Enter, F11 or the top-right button to exit', 'Pantalla completa · pulsa Alt+Enter, F11 o el botón superior derecho para salir', 'Pełny ekran · wyjście: Alt+Enter, F11 lub przycisk w prawym górnym rogu'],
    'Полный экран недоступен в этом окне': ['Fullscreen is not available in this window', 'Pantalla completa no disponible en esta ventana', 'Pełny ekran jest niedostępny w tym oknie'],
    'Чтобы включился звук, нажмите любую клавишу или щёлкните в окне': ['Press any key or click inside the window to enable sound', 'Pulsa cualquier tecla o haz clic en la ventana para activar el sonido', 'Naciśnij dowolny klawisz lub kliknij w oknie, aby włączyć dźwięk'],
    'Частота процессора сброшена на 3.5 МГц': ['CPU frequency reset to 3.5 MHz', 'Frecuencia de CPU restablecida a 3.5 MHz', 'Częstotliwość procesora zresetowana do 3.5 MHz'],
    'Игра зациклилась — попробуйте перезапустить её (F1)': ['Game froze — try restarting it (F1)', 'El juego se bloqueó — prueba reiniciarlo (F1)', 'Gra się zawiesiła — spróbuj uruchomić ją ponownie (F1)'],
    'На диске нет программы для автозапуска — открыт TR-DOS, наберите команду сами': ['No auto-boot program on disk — TR-DOS opened, enter a command manually', 'No hay autoarranque en el disco — TR-DOS abierto, introduce el comando', 'Na dyskietce nie ma programu do autostartu — otwarto TR-DOS, wpisz polecenie ręcznie'],
    'Сетевая игра прервана': ['Netplay game ended', 'Partida en red finalizada', 'Gra sieciowa przerwana'],
    'Запустить · Shift+щелчок — вставить без сброса': ['Launch · Shift+click to insert without reset', 'Iniciar · Shift+clic para insertar sin reiniciar', 'Uruchom · Shift+kliknięcie — włóż bez resetu'],
    'Щелчок — вставить без сброса · ↻ — запустить со сбросом': ['Click — insert without reset · ↻ — launch with reset', 'Clic — insertar sin reiniciar · ↻ — iniciar con reinicio', 'Kliknięcie — włóż bez resetu · ↻ — uruchom z resetem'],
    'Запустить файл из архива': ['Launch file from archive', 'Iniciar archivo del ZIP', 'Uruchom plik z archiwum'],
    'Запустить со сбросом': ['Launch with reset', 'Iniciar con reinicio', 'Uruchom z resetem'],
    'диск': ['disk', 'disco', 'dyskietka'],
    'загрузка…': ['loading…', 'cargando…', 'wczytywanie…'],
    'без сброса можно сменить только ленту или диск': ['only tape or disk can be swapped without reset', 'solo se puede cambiar cinta o disco sin reiniciar', 'bez resetu można zmienić tylko taśmę lub dyskietkę'],
    'диски +3 (.dsk) пока не поддерживаются': ['+3 disks (.dsk) are not supported yet', 'los discos +3 (.dsk) aún no son compatibles', 'dyskietki +3 (.dsk) nie są jeszcze obsługiwane'],
    'архивы RAR и 7z не поддерживаются — распакуйте или упакуйте в ZIP': ['RAR and 7z archives are not supported — extract or repack as ZIP', 'archivos RAR y 7z no compatibles — descomprime o usa ZIP', 'archiwa RAR i 7z nie są obsługiwane — rozpakuj lub spakuj do ZIP'],
    'этот формат диска пока не поддерживается': ['this disk format is not supported yet', 'este formato de disco aún no es compatible', 'ten format dyskietki nie jest jeszcze obsługiwany'],
    'в архиве нет файлов Спектрума': ['no Spectrum files found in archive', 'no hay archivos de Spectrum en el ZIP', 'w archiwum nie ma plików Spectrum'],
    'на диске не найдено ни одного сектора': ['no sectors found on disk', 'no se encontraron sectores en el disco', 'na dyskietce nie znaleziono żadnego sektora'],
    'на ленте нет данных': ['no data on tape', 'no hay datos en la cinta', 'brak danych na taśmie'],
    'Файлы Спектрума сейчас не связаны с программой.': ['Spectrum files are not associated with this app.', 'Los archivos de Spectrum no están asociados a esta app.', 'Pliki Spectrum nie są obecnie skojarzone z programem.'],

    // --- Каталог игр (cat.js) ---
    'Поиск по названию': ['Search by title', 'Buscar por título', 'Szukaj po tytule'],
    'все релизы': ['all releases', 'todas las versiones', 'wszystkie wydania'],
    'Показывать все издания игры, а не только первое': ['Show all editions of each game, not just the first', 'Mostrar todas las ediciones de cada juego, no solo la primera', 'Pokazuj wszystkie wydania gry, a nie tylko pierwsze'],
    'Полный каталог всех релизов (таблица без картинок с кнопками «Запустить» и «Скачать»)': ['Full archive of all releases (text table with Play & Download buttons)', 'Catálogo completo de todas las versiones (tabla sin imágenes con botones Jugar y Descargar)', 'Pełny katalog wszystkich wydań (tabela bez obrazków z przyciskami „Uruchom” i „Pobierz”)'],
    'В режиме «все релизы» переключение вида списка недоступно': ['View mode switching is disabled in All Releases mode', 'El cambio de vista no está disponible en el modo Todas las versiones', 'W trybie „wszystkie wydania” przełączanie widoku listy jest niedostępne'],
    'Загружаю индекс всех релизов…': ['Loading all releases index…', 'Cargando índice de todas las versiones…', 'Wczytywanie indeksu wszystkich wydań…'],
    'Игра': ['Game', 'Juego', 'Gra'],
    'Фирма / Год': ['Firm / Year', 'Firma / Año', 'Firma / Rok'],
    'Версия': ['Version', 'Versión', 'Wersja'],
    'Скачать': ['Download', 'Descargar', 'Pobierz'],
    'Закрыть каталог (Esc)': ['Close catalog (Esc)', 'Cerrar catálogo (Esc)', 'Zamknij katalog (Esc)'],
    'Переводы': ['Translations', 'Traducciones', 'Tłumaczenia'],
    'Русские': ['Russian', 'Rusos', 'Rosyjskie'],
    'Ремиксы': ['Remixes', 'Remixes', 'Remiksy'],
    'Демо': ['Demos', 'Demos', 'Dema'],
    'Плитки': ['Tiles', 'Mosaico', 'Kafelki'],
    'Список со значками': ['List with icons', 'Lista con iconos', 'Lista z ikonami'],
    'Блоки в четыре столбца': ['Four-column grid', 'Cuadrícula en 4 columnas', 'Siatka w czterech kolumnach'],
    'Список названий': ['Title list', 'Lista de títulos', 'Lista tytułów'],
    'Запустить': ['Launch', 'Iniciar', 'Uruchom'],
    'В каталоге пока нет игр.': ['No games in the catalog yet.', 'Aún no hay juegos en el catálogo.', 'W katalogu nie ma jeszcze gier.'],
    'Читаю список разделов…': ['Loading sections…', 'Cargando secciones…', 'Wczytywanie sekcji…'],
    'Читаю список игр…': ['Loading game list…', 'Cargando lista de juegos…', 'Wczytywanie listy gier…'],
    'раздел пока пустой': ['section is empty', 'sección vacía', 'sekcja jest pusta'],
    'каталог работает только в самой программе': ['catalog works only inside the desktop app', 'el catálogo solo funciona en la app de escritorio', 'katalog działa tylko w aplikacji desktopowej'],
    'не получилось связаться с программой': ['could not connect to the app backend', 'no se pudo conectar con la aplicación', 'nie udało się połączyć z programem'],
    'не получилось скачать игру': ['failed to download the game', 'no se pudo descargar el juego', 'nie udało się pobrać gry'],
    'нет связи': ['no connection', 'sin conexión', 'brak połączenia'],
    'кэш картинок': ['thumbnail cache', 'caché de imágenes', 'pamięć podręczna miniatur'],
    'Кэш включён: картинки сохраняются рядом с программой и докачиваются в фоне': ['Cache enabled: thumbnails are saved locally and prefetched in background', 'Caché activado: las imágenes se guardan localmente en segundo plano', 'Pamięć podręczna włączona: miniatury są zapisywane obok programu i pobierane w tle'],
    'Кэш выключен: картинки хранятся до выхода из программы': ['Cache disabled: thumbnails are kept until exit', 'Caché desactivado: las imágenes se borran al salir', 'Pamięć podręczna wyłączona: miniatury są przechowywane do zamknięcia programu'],
    'Сохранять картинки (и скачанные игры) в папку data рядом с программой — каталог будет открываться сразу. Включено — все картинки тихо докачиваются в фоне.': [
      'Save thumbnails and downloaded games in a local data folder so the catalog opens instantly.',
      'Guardar imágenes y juegos descargados en una carpeta data local para abrir el catálogo al instante.',
      'Zapisuj miniatury (i pobrane gry) w folderze data obok programu — katalog będzie otwierał się od razu. Po włączeniu wszystkie miniatury są po cichu pobierane w tle.'
    ],

    // --- Игра по сети (net.js) ---
    'Имя': ['Name', 'Nombre', 'Nazwa'],
    'Ваше имя в сетевой игре': ['Your nickname in netplay', 'Tu apodo en juego en red', 'Twój pseudonim w grze sieciowej'],
    'Имя можно сменить, выйдя из комнаты': ['Leave the room to change your nickname', 'Sal de la sala para cambiar tu nombre', 'Aby zmienić pseudonim, wyjdź z pokoju'],
    'Игра для сети': ['Netplay game', 'Juego en red', 'Gra do rozgrywki sieciowej'],
    'Поиск игры…': ['Search game…', 'Buscar juego…', 'Szukaj gry…'],
    'Очистить поиск': ['Clear search', 'Limpiar búsqueda', 'Wyczyść wyszukiwanie'],
    'Фильтр игр по букве': ['Filter games by letter', 'Filtrar juegos por letra', 'Filtruj gry według litery'],
    'Улучшенные версии вдвоём: без тормозов и плавно': ['Enhanced 2-player versions: smooth & lag-free', 'Versiones mejoradas para 2: suaves y sin tirones', 'Wersje ulepszone dla dwóch graczy: płynnie i bez lagów'],
    'В разработке': ['In development', 'En desarrollo', 'W trakcie prac'],
    'Ничего не найдено': ['Nothing found', 'No se encontró nada', 'Nic nie znaleziono'],
    'Создать комнату': ['Create room', 'Crear sala', 'Utwórz pokój'],
    'Создать без пароля': ['Create without password', 'Crear sin contraseña', 'Utwórz bez hasła'],
    'Создать с паролем': ['Create with password', 'Crear con contraseña', 'Utwórz z hasłem'],
    'Открытые комнаты': ['Open rooms', 'Salas abiertas', 'Otwarte pokoje'],
    'Комнаты на сервере хоста': ['Rooms on host server', 'Salas en el servidor del anfitrión', 'Pokoje na serwerze hosta'],
    'Обновить': ['Refresh', 'Actualizar', 'Odśwież'],
    'Пока никто не играет — список обновляется сам.': ['No one is playing yet — list updates automatically.', 'Nadie está jugando aún — la lista se actualiza sola.', 'Nikt jeszcze nie gra — lista odświeża się automatycznie.'],
    'Ищу комнаты…': ['Searching for rooms…', 'Buscando salas…', 'Wyszukiwanie pokoi…'],
    'Хост ещё не создал комнату — список обновляется сам.': ['Host has not created a room yet — list updates automatically.', 'El anfitrión aún no creó sala — la lista se actualiza sola.', 'Host nie utworzył jeszcze pokoju — lista odświeża się automatycznie.'],
    'Введите адрес хоста и нажмите «Подключиться».': ['Enter the host address and click "Connect".', 'Introduce la dirección del anfitrión y pulsa «Conectar».', 'Wpisz adres hosta i kliknij „Połącz”.'],
    'СПОСОБ СВЯЗИ': ['CONNECTION MODE', 'MODO DE CONEXIÓN', 'TRYB POŁĄCZENIA'],
    'Способ связи можно сменить, только выйдя из комнаты': ['Leave the room to change connection mode', 'Sal de la sala para cambiar el modo de conexión', 'Aby zmienić tryb połączenia, wyjdź z pokoju'],
    'напрямую': ['direct', 'directo', 'bezpośrednio'],
    'через сервер': ['via server', 'por servidor', 'przez serwer'],
    'по IP': ['by IP', 'por IP', 'przez IP'],
    'По IP': ['By IP', 'Por IP', 'Przez IP'],
    'онлайн': ['online', 'en línea', 'online'],
    'не в сети': ['offline', 'sin conexión', 'offline'],
    'подключается…': ['connecting…', 'conectando…', 'łączenie…'],
    'переподключение…': ['reconnecting…', 'reconectando…', 'ponowne łączenie…'],
    'отключено': ['disconnected', 'desconectado', 'rozłączono'],
    'Отключено': ['Disconnected', 'Desconectado', 'Rozłączono'],
    'Игроки': ['Players', 'Jugadores', 'Gracze'],
    'Игроки · до трёх': ['Players · up to 3', 'Jugadores · hasta 3', 'Gracze · do 3'],
    'Хост': ['Host', 'Anfitrión', 'Host'],
    'хост': ['host', 'anfitrión', 'host'],
    'Игрок': ['Player', 'Jugador', 'Gracz'],
    'Игрок 1': ['Player 1', 'Jugador 1', 'Gracz 1'],
    'Игрок 2': ['Player 2', 'Jugador 2', 'Gracz 2'],
    'Третий игрок': ['Player 3', 'Jugador 3', 'Gracz 3'],
    'Второй игрок': ['Player 2', 'Jugador 2', 'Gracz 2'],
    'Вы': ['You', 'Tú', 'Ty'],
    'свободно — ждём второго игрока': ['open — waiting for player 2', 'libre — esperando al jugador 2', 'wolne — czekamy na gracza 2'],
    'свободно — третий игрок (можно начать и без него)': ['open — player 3 (optional)', 'libre — jugador 3 (opcional)', 'wolne — gracz 3 (opcjonalnie)'],
    'Управление · у обоих Kempston': ['Controls · Kempston for both', 'Controles · Kempston para ambos', 'Sterowanie · Kempston dla obu'],
    'Управление · у всех Kempston': ['Controls · Kempston for all', 'Controles · Kempston para todos', 'Sterowanie · Kempston dla wszystkich'],
    'у обоих Kempston': ['both use Kempston', 'ambos usan Kempston', 'Kempston dla obu'],
    'НАЧАТЬ ИГРУ': ['START GAME', 'INICIAR JUEGO', 'ROZPOCZNIJ GRĘ'],
    'НАЧАТЬ': ['START', 'INICIAR', 'START'],
    'ПРОДОЛЖИТЬ': ['RESUME', 'CONTINUAR', 'WZNÓW'],
    'Рестарт': ['Restart', 'Reiniciar', 'Restart'],
    'Начать игру (Enter)': ['Start game (Enter)', 'Iniciar juego (Enter)', 'Rozpocznij grę (Enter)'],
    'Только хост может запустить игру': ['Only the host can start the game', 'Solo el anfitrión puede iniciar el juego', 'Tylko host może rozpocząć grę'],
    'Игру начинает хост': ['Host starts the game', 'El anfitrión inicia la partida', 'Grę rozpoczyna host'],
    'Ждём второго игрока': ['Waiting for player 2', 'Esperando al jugador 2', 'Czekamy na gracza 2'],
    'Ждём второго игрока — кнопка загорится, когда он войдёт.': ['Waiting for player 2 — button lights up when they join.', 'Esperando al jugador 2 — el botón se activará al entrar.', 'Czekamy na gracza 2 — przycisk zaświeci się, gdy dołączy.'],
    'Ждём второго игрока — как только он вернётся, игра начнётся заново.': ['Waiting for player 2 — the game will restart when they return.', 'Esperando al jugador 2 — el juego se reiniciará al volver.', 'Czekamy na gracza 2 — gdy wróci, gra rozpocznie się od nowa.'],
    'Ждём ответа второго игрока…': ['Waiting for player 2 to respond…', 'Esperando respuesta del jugador 2…', 'Czekamy na odpowiedź gracza 2…'],
    'Ждём ответа остальных игроков…': ['Waiting for other players…', 'Esperando a los demás jugadores…', 'Czekamy na odpowiedź pozostałych graczy…'],
    'Задержка ввода подберётся сама, когда второй игрок подключится.': ['Input delay adjusts automatically once player 2 joins.', 'El retardo de entrada se ajustará al unirse el jugador 2.', 'Opóźnienie sterowania dopasuje się automatycznie, gdy gracz 2 dołączy.'],
    'Соединяюсь напрямую — кнопка загорится, когда соединение откроется.': ['Connecting directly — button lights up once connected.', 'Conectando directamente — el botón se activará al conectar.', 'Łączenie bezpośrednie — przycisk zaświeci się po nawiązaniu połączenia.'],
    'Игра загружена и стоит на первом кадре. Начнётся, когда хост нажмёт «Начать игру».': ['Game is loaded on frame 1. Starts when the host clicks "Start game".', 'Juego cargado en el primer fotograma. Empezará cuando el anfitrión pulse «Iniciar juego».', 'Gra jest wczytana i zatrzymana na pierwszej klatce. Rozpocznie się, gdy host kliknie „Rozpocznij grę”.'],
    'Частота ЦП для обоих': ['CPU speed for both', 'CPU para ambos', 'Częstotliwość CPU dla obu'],
    'Частота ЦП для всех': ['CPU speed for all', 'CPU para todos', 'Częstotliwość CPU dla wszystkich'],
    'Частота ЦП (выбирает хост)': ['CPU speed (chosen by host)', 'CPU (elegida por el anfitrión)', 'Częstotliwość CPU (wybiera host)'],
    'Темп Plus для обоих': ['Plus tempo for both', 'Ritmo Plus para ambos', 'Tempo Plus dla obu'],
    'Темп Plus (выбирает хост)': ['Plus tempo (chosen by host)', 'Ritmo Plus (elegido por el anfitrión)', 'Tempo Plus (wybiera host)'],
    'Бесконечные жизни': ['Infinite lives', 'Vidas infinitas', 'Nieskończone życia'],
    'Мышка': ['Mouse', 'Ratón', 'Mysz'],
    'Мышь': ['Mouse', 'Ratón', 'Mysz'],
    'Управление обычной мышью ПК (ЛКМ и ПКМ). Esc — пауза и возврат курсора.': [
      'Control with a standard PC mouse (LMB & RMB). Esc pauses and releases the cursor.',
      'Control con ratón estándar de PC (clic izq. y der.). Esc pausa y libera el cursor.',
      'Sterowanie zwykłą myszą PC (LPM i PPM). Esc — pauza i zwolnienie kursora.'
    ],
    'Мышка включена: нажмите на экран игры · Esc — пауза и курсор': [
      'Mouse enabled: click the game screen · Esc — pause & cursor',
      'Ratón activado: haz clic en la pantalla · Esc — pausa y cursor',
      'Mysz włączona: kliknij ekran gry · Esc — pauza i kursor'
    ],
    'Kempston Mouse активна: нажмите на экран для захвата мыши · Esc — вернуть курсор': [
      'Kempston Mouse active: click the game screen to capture · Esc — release cursor',
      'Kempston Mouse activo: haz clic en la pantalla para capturar · Esc — liberar cursor',
      'Kempston Mouse aktywna: kliknij ekran gry, aby przechwycić mysz · Esc — zwolnij kursor'
    ],
    'Kempston Mouse выключена': ['Kempston Mouse disabled', 'Kempston Mouse desactivado', 'Kempston Mouse wyłączona'],
    'Захват мыши ПК для игр с поддержкой Kempston Mouse (включается автоматически при опросе игрой)': [
      'Capture PC mouse for Kempston Mouse games (auto-enables when polled by a game)',
      'Capturar ratón de PC para juegos con Kempston Mouse (se activa automáticamente)',
      'Przechwytywanie myszy PC w grach obsługujących Kempston Mouse (włącza się automatycznie, gdy gra ją odpytuje)'
    ],
    'пауза · нажмите на экран игры, чтобы вернуть мышь': [
      'paused · click the game screen to recapture mouse',
      'pausa · haz clic en el juego para recuperar el ratón',
      'pauza · kliknij ekran gry, aby przywrócić mysz'
    ],
    'Бесконечные жизни: вкл': ['Infinite lives: on', 'Vidas infinitas: sí', 'Nieskończone życia: wł.'],
    'Бесконечные жизни: выкл': ['Infinite lives: off', 'Vidas infinitas: no', 'Nieskończone życia: wył.'],
    'Бесконечные жизни для обоих игроков. Включается до старта.': ['Infinite lives for both players. Set before starting.', 'Vidas infinitas para ambos jugadores. Se activa antes de empezar.', 'Nieskończone życia dla obu graczy. Włącza się przed startem.'],
    'Хост включил бесконечные жизни': ['Host enabled infinite lives', 'El anfitrión activó vidas infinitas', 'Host włączył nieskończone życia'],
    'Хост выключил бесконечные жизни': ['Host disabled infinite lives', 'El anfitrión desactivó vidas infinitas', 'Host wyłączył nieskończone życia'],
    'Вы включили бесконечные жизни': ['You enabled infinite lives', 'Has activado vidas infinitas', 'Włączono nieskończone życia'],
    'Вы выключили бесконечные жизни': ['You disabled infinite lives', 'Has desactivado vidas infinitas', 'Wyłączono nieskończone życia'],
    'Без музыки': ['No music', 'Sin música', 'Bez muzyki'],
    'Музыка: выкл': ['Music: off', 'Música: no', 'Muzyka: wył.'],
    'Музыка: вкл': ['Music: on', 'Música: sí', 'Muzyka: wł.'],
    'Выключить фоновую музыку, оставив все звуки игры': ['Disable background music while keeping all game sound effects', 'Desactivar la música de fondo manteniendo todos los efectos de sonido', 'Wyłącz muzykę w tle, zachowując wszystkie dźwięki gry'],
    'Выключить фоновую музыку для обоих игроков, оставив все звуки игры.': ['Disable background music for both players while keeping all game sound effects.', 'Desactivar la música de fondo para ambos jugadores manteniendo los efectos de sonido.', 'Wyłącz muzykę w tle dla obu graczy, zachowując wszystkie dźwięki gry.'],
    'Хост выключил музыку': ['Host muted music', 'El anfitrión desactivó la música', 'Host wyłączył muzykę'],
    'Хост включил музыку': ['Host enabled music', 'El anfitrión activó la música', 'Host włączył muzykę'],
    'Вы выключили музыку': ['You muted music', 'Has desactivado la música', 'Wyłączono muzykę'],
    'Вы включили музыку': ['You enabled music', 'Has activado la música', 'Włączono muzykę'],
    'От 3.5 до 7 МГц, шаг 0.175 МГц. У второго игрока частота подтянется сама. Не все игры выдерживают разгон.': [
      '3.5 to 7 MHz, step 0.175 MHz. Syncs automatically to player 2. Not all games support overclocking.',
      'De 3.5 a 7 MHz, paso 0.175 MHz. Se sincroniza con el jugador 2. No todos los juegos soportan overclock.',
      'Od 3.5 do 7 MHz, krok 0.175 MHz. U gracza 2 częstotliwość dostosuje się automatycznie. Nie wszystkie gry znoszą podkręcanie.'
    ],
    'От −30% до +30% от базового темпа. Двойной щелчок — 0%. В процессе игры не меняется.': [
      '−30% to +30% of base speed. Double-click for 0%. Fixed during the match.',
      'De −30% a +30% de la velocidad base. Doble clic para 0%. No cambia durante la partida.',
      'Od −30% do +30% tempa bazowego. Podwójne kliknięcie — 0%. Nie zmienia się w trakcie gry.'
    ],
    'Чат': ['Chat', 'Chat', 'Czat'],
    'Сообщение… Enter — отправить': ['Message… Enter to send', 'Mensaje… Enter para enviar', 'Wiadomość… Enter — wyślij'],
    'Отправить (Enter)': ['Send (Enter)', 'Enviar (Enter)', 'Wyślij (Enter)'],
    'Показывать системные сообщения: вход и выход игроков, пауза, рестарт': ['Show system messages: joins, leaves, pause, restart', 'Mostrar mensajes del sistema: entradas, salidas, pausa, reinicio', 'Pokazuj komunikaty systemowe: dołączanie i wychodzenie graczy, pauza, restart'],
    'Выйти': ['Leave', 'Salir', 'Wyjdź'],
    'выйти': ['leave', 'salir', 'wyjdź'],
    'пауза': ['pause', 'pausa', 'pauza'],
    'продолжить': ['resume', 'continuar', 'wznów'],
    'Назад': ['Back', 'Atrás', 'Wstecz'],
    'Войти': ['Join', 'Entrar', 'Dołącz'],
    'Прервать': ['Leave', 'Salir', 'Przerwij'],
    'Прервать игру': ['End game', 'Terminar partida', 'Przerwij grę'],
    'Вы точно хотите прервать сетевую игру?': ['Leave the netplay game?', '¿Seguro que quieres salir de la partida en red?', 'Czy na pewno chcesz przerwać grę sieciową?'],
    'Второй игрок тоже выйдет из игры. Вы вернётесь к списку сетевых игр.': ['Player 2 will also leave. You will return to the netplay game list.', 'El jugador 2 también saldrá. Volverás a la lista de juegos en red.', 'Gracz 2 również opuści grę. Wrócisz do listy gier sieciowych.'],
    'Выйти в меню с играми?': ['Return to the game list?', '¿Volver a la lista de juegos?', 'Wrócić do listy gier?'],
    'Выйти из игры по сети?': ['Leave netplay?', '¿Salir del juego en red?', 'Wyjść z gry sieciowej?'],
    'Вы вернётесь в главное меню.': ['You will return to the main screen.', 'Volverás a la pantalla principal.', 'Wrócisz do ekranu głównego.'],
    'Выйти из сетевой игры': ['Leave netplay game', 'Salir del juego en red', 'Wyjdź z gry sieciowej'],
    'Поставить игру на паузу у обоих (Esc)': ['Pause game for both players (Esc)', 'Pausar partida para ambos (Esc)', 'Wstrzymaj grę u obu graczy (Esc)'],
    'Продолжить игру (Esc)': ['Resume game (Esc)', 'Continuar partida (Esc)', 'Wznów grę (Esc)'],
    'или Esc': ['or Esc', 'o Esc', 'lub Esc'],
    'или Enter': ['or Enter', 'o Enter', 'lub Enter'],
    'Напрямую (WebRTC), Photon отключён': ['Direct (WebRTC), Photon disconnected', 'Directo (WebRTC), Photon desconectado', 'Bezpośrednio (WebRTC), Photon rozłączony'],
    'Напрямую (WebRTC), Epic отключён': ['Direct (WebRTC), Epic disconnected', 'Directo (WebRTC), Epic desconectado', 'Bezpośrednio (WebRTC), Epic rozłączony'],
    'Напрямую (WebRTC): нет ответа от второго': ['Direct (WebRTC): no response from player 2', 'Directo (WebRTC): sin respuesta del jugador 2', 'Bezpośrednio (WebRTC): brak odpowiedzi od gracza 2'],
    'Начать игру заново — второй игрок должен согласиться': ['Restart game — player 2 must agree', 'Reiniciar juego — el jugador 2 debe aceptar', 'Zrestartuj grę — gracz 2 musi się zgodzić'],
    'Да, заново': ['Yes, restart', 'Sí, reiniciar', 'Tak, od nowa'],
    'Нет': ['No', 'No', 'Nie'],
    'Пароль комнаты': ['Room password', 'Contraseña de la sala', 'Hasło pokoju'],
    'Комната с паролем': ['Password-protected room', 'Sala con contraseña', 'Pokój chroniony hasłem'],
    'пароль, если нужен': ['password (optional)', 'contraseña (opcional)', 'hasło (opcjonalnie)'],
    'Пароль не подошёл.': ['Wrong password.', 'Contraseña incorrecta.', 'Nieprawidłowe hasło.'],
    'Я хост — открыть игру': ['I am host — open game', 'Soy anfitrión — abrir juego', 'Jestem hostem — otwórz grę'],
    'Ввести IP-адрес': ['Enter IP address', 'Introducir dirección IP', 'Wpisz adres IP'],
    'Подключиться': ['Connect', 'Conectar', 'Połącz'],
    'Остановить': ['Stop', 'Detener', 'Zatrzymaj'],
    'Скопировать': ['Copy', 'Copiar', 'Kopiuj'],
    'Скопировано в буфер обмена': ['Copied to clipboard', 'Copiado al portapapeles', 'Skopiowano do schowka'],
    'Подключение по IP': ['Direct IP connection', 'Conexión por IP', 'Połączenie przez IP'],
    'IP-адрес хоста, например 93.184.216.34': ['Host IP address, e.g. 93.184.216.34', 'IP del anfitrión, ej. 93.184.216.34', 'Adres IP hosta, np. 93.184.216.34'],
    'Подключиться к другу, который открыл игру как хост': ['Connect to a friend hosting a game', 'Conectar con un amigo que aloja la partida', 'Połącz się ze znajomym, który hostuje grę'],
    'Остановить сервер и закрыть порт': ['Stop server and close port', 'Detener servidor y cerrar puerto', 'Zatrzymaj serwer i zamknij port'],
    'Запускаю сервер…': ['Starting server…', 'Iniciando servidor…', 'Uruchamianie serwera…'],
    'Открываю порт на роутере…': ['Opening router port…', 'Abriendo puerto en el router…', 'Otwieranie portu na routerze…'],
    'Подключаюсь к своему серверу…': ['Connecting to local server…', 'Conectando al servidor local…', 'Łączenie z lokalnym serwerem…'],
    'Подключаюсь к хосту…': ['Connecting to host…', 'Conectando al anfitrión…', 'Łączenie z hostem…'],
    'Соединяюсь с сервером…': ['Connecting to server…', 'Conectando al servidor…', 'Łączenie z serwerem…'],
    'Соединяюсь…': ['Connecting…', 'Conectando…', 'Łączenie…'],
    'Перезапускаю…': ['Restarting…', 'Reiniciando…', 'Restartowanie…'],
    'Перезахожу…': ['Rejoining…', 'Volviendo a entrar…', 'Ponowne dołączanie…'],
    'Перезайти заново': ['Rejoin from scratch', 'Volver a entrar', 'Dołącz ponownie od zera'],
    'ВЕРНУТЬСЯ В ИГРУ': ['RETURN TO GAME', 'VOLVER AL JUEGO', 'WRÓĆ DO GRY'],
    'Связь: напрямую — как только второй игрок войдёт': ['Connection: direct — once player 2 joins', 'Conexión: directa — al entrar el jugador 2', 'Połączenie: bezpośrednie — gdy dołączy gracz 2'],
    'Связь: напрямую, WebRTC': ['Connection: direct (WebRTC)', 'Conexión: directa (WebRTC)', 'Połączenie: bezpośrednie (WebRTC)'],
    'Связь: напрямую, WebRTC — нет ответа от второго игрока…': ['Connection: direct (WebRTC) — waiting for player 2…', 'Conexión: directa (WebRTC) — esperando al jugador 2…', 'Połączenie: bezpośrednie (WebRTC) — czekam na gracza 2…'],
    'Связь: через сервер Photon': ['Connection: via Photon server', 'Conexión: por servidor Photon', 'Połączenie: przez serwer Photon'],
    'Связь: через сервер Photon — игра на троих идёт через сервер': ['Connection: via Photon server (3-player uses server)', 'Conexión: por servidor Photon (3 jugadores usa servidor)', 'Połączenie: przez serwer Photon (gra na 3 graczy idzie przez serwer)'],
    'Связь: по IP, через сервер хоста': ['Connection: by IP via host server', 'Conexión: por IP vía servidor del anfitrión', 'Połączenie: przez IP, przez serwer hosta'],
    'Связь: напрямую, Epic P2P': ['Connection: direct (Epic P2P)', 'Conexión: directa (Epic P2P)', 'Połączenie: bezpośrednie (Epic P2P)'],
    'Связь: напрямую, Epic P2P (игра на троих)': ['Connection: direct (Epic P2P, 3 players)', 'Conexión: directa (Epic P2P, 3 jugadores)', 'Połączenie: bezpośrednie (Epic P2P, 3 graczy)'],
    'Связь: через ретранслятор Epic': ['Connection: via Epic relay', 'Conexión: por repetidor Epic', 'Połączenie: przez przekaźnik Epic'],
    'Связь: через ретранслятор Epic (игра на троих)': ['Connection: via Epic relay (3 players)', 'Conexión: por repetidor Epic (3 jugadores)', 'Połączenie: przez przekaźnik Epic (3 graczy)'],
    'Связь: через Epic Online Services — игра на троих': ['Connection: via Epic Online Services (3 players)', 'Conexión: vía Epic Online Services (3 jugadores)', 'Połączenie: przez Epic Online Services (3 graczy)'],
    'Связь: Epic Online Services — соединяюсь…': ['Connection: Epic Online Services — connecting…', 'Conexión: Epic Online Services — conectando…', 'Połączenie: Epic Online Services — łączenie…'],
    'Связь: Epic Online Services — ждём второго игрока': ['Connection: Epic Online Services — waiting for player 2', 'Conexión: Epic Online Services — esperando al jugador 2', 'Połączenie: Epic Online Services — czekam na gracza 2'],
    'Напрямую (Epic P2P)': ['Direct (Epic P2P)', 'Directo (Epic P2P)', 'Bezpośrednio (Epic P2P)'],
    'Напрямую (Epic P2P · игра на троих)': ['Direct (Epic P2P · 3 players)', 'Directo (Epic P2P · 3 jugadores)', 'Bezpośrednio (Epic P2P · 3 graczy)'],
    'Через Epic Online Services (игра на троих)': ['Via Epic Online Services (3 players)', 'Por Epic Online Services (3 jugadores)', 'Przez Epic Online Services (3 graczy)'],
    'Через ретранслятор Epic': ['Via Epic relay', 'Por repetidor Epic', 'Przez przekaźnik Epic'],
    'P2P / ретранслятор': ['P2P / relay', 'P2P / repetidor', 'P2P / przekaźnik'],
    'Epic · P2P / ретранслятор': ['Epic · P2P / relay', 'Epic · P2P / repetidor', 'Epic · P2P / przekaźnik'],
    'Прямое соединение с минимальным пингом (знакомство через Photon, запас — Epic). Если напрямую не выйдет — выберите Epic.': [
      'Direct peer-to-peer with lowest ping (paired via Photon, Epic backup). If direct fails, pick Epic.',
      'Conexión directa con ping mínimo (emparejado vía Photon, respaldo Epic). Si falla, elige Epic.',
      'Bezpośrednie połączenie P2P z najniższym pingiem (parowanie przez Photon, zapas — Epic). Jeśli połączenie bezpośrednie się nie uda, wybierz Epic.'
    ],
    'Photon недоступен — знакомлю WebRTC через Epic…': [
      'Photon unavailable — pairing WebRTC via Epic…',
      'Photon no disponible — emparejando WebRTC vía Epic…',
      'Photon niedostępny — parowanie WebRTC przez Epic…'
    ],
    'Прямое соединение с минимальным пингом (знакомство через Photon). Если напрямую не выйдет — выберите Epic.': [
      'Direct peer-to-peer with lowest ping (paired via Photon). If direct fails, pick Epic.',
      'Conexión directa con ping mínimo (emparejado vía Photon). Si falla, elige Epic.',
      'Bezpośrednie połączenie P2P z najniższym pingiem (parowanie przez Photon). Jeśli połączenie bezpośrednie się nie uda, wybierz Epic.'
    ],
    'ИДЁТ СОЕДИНЕНИЕ…': ['CONNECTING…', 'CONECTANDO…', 'ŁĄCZENIE…'],
    'Идёт соединение…': ['Connecting…', 'Conectando…', 'Łączenie…'],
    'Ждём второго игрока — кнопка загорится, когда соединение установится.': [
      'Waiting for player 2 — the button will activate once connected.',
      'Esperando al jugador 2 — el botón se activará al establecer conexión.',
      'Czekam na gracza 2 — przycisk się aktywuje po nawiązaniu połączenia.'
    ],
    'Идёт установка прямого соединения (WebRTC) — кнопка загорится, когда канал откроется.': [
      'Establishing direct connection (WebRTC) — the button will activate once open.',
      'Estableciendo conexión directa (WebRTC) — el botón se activará al abrirse.',
      'Nawiązywanie połączenia bezpośredniego (WebRTC) — przycisk się aktywuje po otwarciu kanału.'
    ],
    'Идёт установка соединения через Epic — кнопка загорится, когда связь установится.': [
      'Establishing Epic connection — the button will activate once connected.',
      'Estableciendo conexión por Epic — el botón se activará al conectar.',
      'Nawiązywanie połączenia przez Epic — przycisk się aktywuje po połączeniu.'
    ],
    'Идёт проверка соединения со вторым игроком — кнопка станет активной, когда связь установится.': [
      'Verifying connection with player 2 — the button will activate once ready.',
      'Comprobando conexión con el jugador 2 — el botón se activará al estar listo.',
      'Sprawdzanie połączenia z graczem 2 — przycisk się aktywuje, gdy wszystko będzie gotowe.'
    ],
    'Задержка ввода': ['Input delay', 'Retardo de entrada', 'Opóźnienie wejścia'],
    'Задержка ввода (выбирает хост)': ['Input delay (set by host)', 'Retardo de entrada (anfitrión)', 'Opóźnienie wejścia (ustawia host)'],
    'Задержка ввода подберётся сама (Авто), когда второй игрок подключится.': [
      'Input delay will be set automatically (Auto) once player 2 connects.',
      'El retardo de entrada se ajustará automáticamente (Auto) cuando se conecte el jugador 2.',
      'Opóźnienie wejścia zostanie ustawione automatycznie (Auto), gdy gracz 2 się połączy.'
    ],
    '0 — Авто (подбирается по пингу). 1–8 кадров (20–160 мс) — вручную для обоих игроков. Двойной щелчок — Авто.': [
      '0 — Auto (adjusted by ping). 1–8 frames (20–160 ms) — manual for both players. Double-click for Auto.',
      '0 — Auto (según el ping). 1–8 fotogramas (20–160 ms) — manual para ambos. Doble clic para Auto.',
      '0 — Auto (dobierane wg pingu). 1–8 klatek (20–160 ms) — ręcznie dla obu graczy. Kliknij dwukrotnie, aby ustawić Auto.'
    ],
    'Подключаюсь к серверу Photon…': ['Connecting to Photon server…', 'Conectando al servidor Photon…', 'Łączenie z serwerem Photon…'],
    'Соединяюсь с Photon (знакомство WebRTC)…': ['Connecting to Photon (WebRTC pairing)…', 'Conectando a Photon (emparejando WebRTC)…', 'Łączenie z Photon (parowanie WebRTC)…'],
    'Соединяюсь с сервером Photon…': ['Connecting to Photon server…', 'Conectando al servidor Photon…', 'Łączenie z serwerem Photon…'],
    'Скрыть': ['Dismiss', 'Ocultar', 'Ukryj'],
    'Прямое соединение с минимальным пингом; если напрямую не выйдет — автоматически переходит на Epic.': [
      'Direct peer-to-peer with lowest ping; automatically falls back to Epic if direct connection fails.',
      'Conexión directa con ping mínimo; si falla, cambia automáticamente a Epic.',
      'Bezpośrednie połączenie P2P z najniższym pingiem; jeśli się nie uda, automatycznie przełącza na Epic.'
    ],
    'Напрямую (WebRTC) не получилось — автоматически перешли на Epic': [
      'Direct (WebRTC) failed — automatically switched to Epic',
      'Conexión directa (WebRTC) falló — cambio automático a Epic',
      'Połączenie bezpośrednie (WebRTC) nie powiodło się — automatycznie przełączono na Epic'
    ],
    'Напрямую не вышло — игра идёт через Epic': [
      'Direct failed — playing via Epic',
      'Directo falló — jugando vía Epic',
      'Połączenie bezpośrednie nie wyszło — gra idzie przez Epic'
    ],
    'Связь: напрямую, Epic P2P (перешли после WebRTC)': ['Connection: direct Epic P2P (fallback from WebRTC)', 'Conexión: Epic P2P directo (tras WebRTC)', 'Połączenie: bezpośrednie Epic P2P (zapas po WebRTC)'],
    'Связь: через ретранслятор Epic (перешли после WebRTC)': ['Connection: via Epic relay (fallback from WebRTC)', 'Conexión: por repetidor Epic (tras WebRTC)', 'Połączenie: przez przekaźnik Epic (zapas po WebRTC)'],
    'Связь: Epic Online Services (перешли после WebRTC)': ['Connection: Epic Online Services (fallback from WebRTC)', 'Conexión: Epic Online Services (tras WebRTC)', 'Połączenie: Epic Online Services (zapas po WebRTC)'],
    'Напрямую (Epic P2P · запас после WebRTC)': ['Direct (Epic P2P · WebRTC fallback)', 'Directo (Epic P2P · respaldo WebRTC)', 'Bezpośrednio (Epic P2P · zapas po WebRTC)'],
    'Через ретранслятор Epic (запас после WebRTC)': ['Via Epic relay (WebRTC fallback)', 'Por repetidor Epic (respaldo WebRTC)', 'Przez przekaźnik Epic (zapas po WebRTC)'],
    'Прямое соединение между игроками (знакомство через Epic, запас — Photon). Минимальный пинг.': [
      'Direct peer-to-peer connection (paired via Epic, Photon fallback). Lowest ping.',
      'Conexión directa entre jugadores (vía Epic, respaldo Photon). Ping mínimo.',
      'Bezpośrednie połączenie między graczami (parowanie przez Epic, zapas — Photon). Najniższy ping.'
    ],
    'Всё идёт через европейский сервер. Запасной вариант, если напрямую и через Epic не выходит.': [
      'Everything goes through the European server. Fallback when direct and Epic do not work.',
      'Todo pasa por el servidor europeo. Opción de respaldo si directo y Epic no funcionan.',
      'Wszystko idzie przez serwer europejski. Wariant zapasowy, gdy połączenie bezpośrednie i Epic nie działają.'
    ],
    'Прямое соединение между игроками. Минимальный пинг, но может не сработать из-за настроек сети.': [
      'Direct peer-to-peer connection. Lowest ping, though some network setups may block it.',
      'Conexión directa entre jugadores. Ping mínimo, aunque algunas redes pueden bloquearla.',
      'Bezpośrednie połączenie między graczami. Najniższy ping, ale niektóre konfiguracje sieci mogą je blokować.'
    ],
    'Всё идёт через европейский сервер. Стабильный вариант, если напрямую подключиться не выходит.': [
      'Everything goes through the European server. Reliable fallback when direct connection fails.',
      'Todo pasa por el servidor europeo. Opción estable si no funciona la conexión directa.',
      'Wszystko idzie przez serwer europejski. Stabilny wariant, gdy połączenie bezpośrednie się nie udaje.'
    ],
    'Подключение по IP-адресу хоста. Нужны «белый» IP и открытый порт.': [
      'Connect directly to the host IP address. Requires a public IP and open port.',
      'Conexión a la IP del anfitrión. Requiere IP pública y puerto abierto.',
      'Połączenie bezpośrednio z adresem IP hosta. Wymaga publicznego IP i otwartego portu.'
    ],
    'Скоро появится.': ['Coming soon.', 'Próximamente.', 'Wkrótce.'],
    'Прямая связь, а при проблемах — запасной сервер Epic. Аккаунт не нужен.': [
      'Direct P2P with automatic Epic relay fallback. No Epic account needed.',
      'Conexión directa con repetidor automático de Epic. No requiere cuenta de Epic.',
      'Połączenie bezpośrednie z automatycznym przekaźnikiem Epic w razie problemów. Konto Epic nie jest potrzebne.'
    ],
    'Photon занят — знакомлю WebRTC через Epic…': ['Photon busy — pairing WebRTC via Epic…', 'Photon ocupado — conectando WebRTC vía Epic…', 'Photon zajęty — parowanie WebRTC przez Epic…'],
    'Знакомлю WebRTC через Epic…': ['Pairing WebRTC via Epic…', 'Conectando WebRTC vía Epic…', 'Parowanie WebRTC przez Epic…'],
    'Связь: напрямую, WebRTC (знакомство через Epic)…': ['Connection: direct WebRTC (paired via Epic)…', 'Conexión: WebRTC directo (vía Epic)…', 'Połączenie: bezpośrednie WebRTC (parowanie przez Epic)…'],
    'Связь: напрямую, WebRTC (знакомство через Epic) — ждём второго игрока': ['Connection: direct WebRTC (via Epic) — waiting for player 2', 'Conexión: WebRTC directo (vía Epic) — esperando al jugador 2', 'Połączenie: bezpośrednie WebRTC (przez Epic) — czekam na gracza 2'],
    'Очистить': ['Clear', 'Limpiar', 'Wyczyść'],
    'Очистить все сообщения чата': ['Clear all chat messages', 'Borrar todos los mensajes del chat', 'Wyczyść wszystkie wiadomości czatu'],
    'Общий чат… Enter — отправить': ['Global chat… Enter to send', 'Chat global… Enter para enviar', 'Czat ogólny… Enter — wyślij'],
    'Оффлайн': ['Offline', 'Desconectado', 'Offline'],
    'Онлайн': ['Online', 'En línea', 'Online'],
    'Подключение…': ['Connecting…', 'Conectando…', 'Łączenie…'],
    'Включить общий чат и видимость игроков': ['Enable global chat and player visibility', 'Activar chat global y visibilidad de jugadores', 'Włącz czat ogólny i widoczność graczy'],
    'Отключить общий чат (Оффлайн)': ['Disable global chat (Offline)', 'Desactivar chat global (Desconectado)', 'Wyłącz czat ogólny (Offline)'],
    'Чат отключён (Оффлайн)': ['Chat disabled (Offline)', 'Chat desactivado (Desconectado)', 'Czat wyłączony (Offline)'],
    'Вы видите игры и комнаты, но чат и статусы скрыты. Нажмите «Оффлайн» выше, чтобы вернуться.': [
      'You can still see games and rooms, while chat and statuses are hidden. Click "Offline" above to return.',
      'Sigues viendo juegos y salas, pero el chat y los estados están ocultos. Pulsa «Desconectado» arriba para volver.',
      'Nadal widzisz gry i pokoje, ale czat i statusy są ukryte. Kliknij „Offline” powyżej, aby wrócić.'
    ],
    'Общий чат недоступен': ['Global chat unavailable', 'Chat global no disponible', 'Czat ogólny niedostępny'],
    'Доступен в приложении SpectraLumenZX.exe': ['Available in the SpectraLumenZX.exe desktop app', 'Disponible en la aplicación SpectraLumenZX.exe', 'Dostępny w aplikacji SpectraLumenZX.exe'],
    'Играют сейчас': ['Playing now', 'Jugando ahora', 'Teraz grają'],
    'Ждут в комнате': ['Waiting in room', 'Esperando en sala', 'Czekają w pokoju'],
    'В сети': ['Online', 'En línea', 'Online'],
    'Все игроки сейчас в играх': ['All players are currently in games', 'Todos los jugadores están jugando', 'Wszyscy gracze są teraz w grach'],
    'Цвет ника': ['Nickname color', 'Color del apodo', 'Kolor nicku'],
    'Выбрать цвет ника в чате': ['Choose chat nickname color', 'Elegir color del apodo en el chat', 'Wybierz kolor nicku w czacie'],
    'Epic Online Services: комнаты и прямое соединение с запасным ретранслятором Epic (аккаунт Epic не нужен).': [
      'Epic Online Services: lobbies and direct P2P with automatic Epic relay fallback (no Epic account needed).',
      'Epic Online Services: salas y P2P directo con repetidor automático de Epic (sin cuenta de Epic).',
      'Epic Online Services: pokoje i połączenie bezpośrednie P2P z automatycznym przekaźnikiem Epic (konto Epic nie jest potrzebne).'
    ],
    'Epic работает только в окне программы (SpectraLumenZX.exe или ZX.cmd).': [
      'Epic works only in the desktop app (SpectraLumenZX.exe or ZX.cmd).',
      'Epic solo funciona en la app de escritorio (SpectraLumenZX.exe o ZX.cmd).',
      'Epic działa tylko w aplikacji (SpectraLumenZX.exe lub ZX.cmd).'
    ],
    'Подключаюсь к Epic Online Services…': ['Connecting to Epic Online Services…', 'Conectando a Epic Online Services…', 'Łączenie z Epic Online Services…'],
    'Не получилось соединиться с Epic Online Services.': ['Could not connect to Epic Online Services.', 'No se pudo conectar a Epic Online Services.', 'Nie udało się połączyć z Epic Online Services.'],
    'Не удалось запустить Epic Online Services.': ['Could not start Epic Online Services.', 'No se pudo iniciar Epic Online Services.', 'Nie udało się uruchomić Epic Online Services.'],
    'Нельзя войти в свою комнату Epic с того же ПК': ['Cannot join your own Epic room from the same PC', 'No puedes unirte a tu propia sala Epic desde el mismo PC', 'Nie można dołączyć do własnego pokoju Epic z tego samego komputera'],
    'Связь: соединяюсь напрямую…': ['Connection: connecting directly…', 'Conexión: conectando directamente…', 'Połączenie: łączenie bezpośrednie…'],
    'Связь: WebRTC в этом окне недоступен — выберите Epic, Photon или По IP': ['Connection: WebRTC unavailable here — pick Epic, Photon or By IP', 'Conexión: WebRTC no disponible — elige Epic, Photon o Por IP', 'Połączenie: WebRTC tu niedostępne — wybierz Epic, Photon lub Przez IP'],
    'Связь: WebRTC в этом окне недоступен — выберите Photon или По IP': ['Connection: WebRTC unavailable here — pick Photon or By IP', 'Conexión: WebRTC no disponible — elige Photon o Por IP', 'Połączenie: WebRTC tu niedostępne — wybierz Photon lub Przez IP'],
    'Через сервер Photon': ['Via Photon server', 'Por servidor Photon', 'Przez serwer Photon'],
    'Через сервер Photon (игра на троих)': ['Via Photon server (3 players)', 'Por servidor Photon (3 jugadores)', 'Przez serwer Photon (3 graczy)'],
    'По IP: через сервер хоста': ['By IP: via host server', 'Por IP: vía servidor del anfitrión', 'Przez IP: przez serwer hosta'],
    'Всё через сервер Photon (Европа), как было раньше.': ['Everything goes through the Photon server (Europe).', 'Todo pasa por el servidor Photon (Europa).', 'Wszystko idzie przez serwer Photon (Europa), tak jak wcześniej.'],
    'Сервер Photon только знакомит игроков и отключается, игра идёт напрямую. Не соединились напрямую — игры не будет (тогда Photon или По IP).': [
      'Photon only pairs players and disconnects; gameplay runs peer-to-peer. If direct fails, use Photon or By IP.',
      'Photon solo conecta a los jugadores y se desconecta; el juego va directo P2P. Si falla, usa Photon o Por IP.',
      'Photon tylko paruje graczy i się rozłącza; gra toczy się bezpośrednio P2P. Jeśli połączenie bezpośrednie się nie uda, użyj Photon lub Przez IP.'
    ],
    'Хост открывает игру у себя, гость вводит его IP-адрес. Нужен «белый» IP и открытый порт.': [
      'Host runs the server locally; guest enters host IP. Requires a public IP and open port.',
      'El anfitrión abre el servidor local y el invitado introduce su IP. Requiere IP pública y puerto abierto.',
      'Host uruchamia serwer u siebie, gość wpisuje jego adres IP. Wymaga publicznego IP i otwartego portu.'
    ],
    'Хостом можно быть только в окне программы (ZX.cmd или exe)': ['Hosting works only in the desktop app (ZX.cmd or exe)', 'Solo se puede alojar desde la app de escritorio (ZX.cmd o exe)', 'Hostować można tylko w aplikacji (ZX.cmd lub exe)'],
    'Хостом можно быть только в окне программы (ZX.cmd или exe). Подключиться к хосту можно и отсюда.': ['Hosting works only in the desktop app. You can still join a host from here.', 'Solo se puede alojar desde la app de escritorio. Desde aquí sí puedes unirte.', 'Hostować można tylko w aplikacji (ZX.cmd lub exe). Dołączyć do hosta możesz także stąd.'],
    'Игра началась': ['Game started', 'Partida iniciada', 'Gra rozpoczęta'],
    'Игра началась заново': ['Game restarted', 'Partida reiniciada', 'Gra rozpoczęta od nowa'],
    'Игра перезапущена': ['Game restarted', 'Juego reiniciado', 'Gra zrestartowana'],
    'Игра окончена — нажмите «НАЧАТЬ»': ['Game over — click "START"', 'Partida terminada — pulsa «INICIAR»', 'Koniec gry — kliknij „START”'],
    'Игра окончена — хост начнёт заново': ['Game over — host will restart', 'Partida terminada — el anfitrión reiniciará', 'Koniec gry — host zacznie od nowa'],
    'Вы поставили игру на паузу': ['You paused the game', 'Has pausado la partida', 'Wstrzymałeś grę'],
    'Вы продолжили игру': ['You resumed the game', 'Has reanudado la partida', 'Wznowiłeś grę'],
    'Вы предложили начать игру заново': ['You proposed a restart', 'Has propuesto reiniciar', 'Zaproponowałeś restart gry'],
    'Вы согласились начать заново': ['You agreed to restart', 'Has aceptado reiniciar', 'Zgodziłeś się na restart'],
    'Вы отказались начинать заново': ['You declined to restart', 'Has rechazado reiniciar', 'Odmówiłeś restartu'],
    'Второй игрок вышел': ['Player 2 left', 'El jugador 2 salió', 'Gracz 2 wyszedł'],
    'Второй игрок вышел.': ['Player 2 left.', 'El jugador 2 salió.', 'Gracz 2 wyszedł.'],
    'Второй игрок потерял связь': ['Player 2 lost connection', 'El jugador 2 perdió la conexión', 'Gracz 2 stracił połączenie'],
    'Второй игрок согласился — начинаем заново': ['Player 2 agreed — restarting', 'El jugador 2 aceptó — reiniciando', 'Gracz 2 się zgodził — zaczynamy od nowa'],
    'Второй игрок отказался начинать заново': ['Player 2 declined to restart', 'El jugador 2 rechazó reiniciar', 'Gracz 2 odmówił restartu'],
    'Второй игрок перезапустил игру': ['Player 2 restarted the game', 'El jugador 2 reinició la partida', 'Gracz 2 zrestartował grę'],
    'Хост вышел из игры': ['Host left the game', 'El anfitrión salió de la partida', 'Host opuścił grę'],
    'Хост вышел из игры.': ['Host left the game.', 'El anfitrión salió de la partida.', 'Host opuścił grę.'],
    'Игрок вышел из комнаты': ['Player left the room', 'Un jugador salió de la sala', 'Gracz opuścił pokój'],
    'Связь восстановлена': ['Connection restored', 'Conexión restablecida', 'Połączenie przywrócone'],
    'Связь с сервером потеряна': ['Lost connection to server', 'Conexión con el servidor perdida', 'Utracono połączenie z serwerem'],
    'Сетевая игра прервана: второй игрок вышел': ['Netplay ended: player 2 left', 'Partida terminada: el jugador 2 salió', 'Gra sieciowa przerwana: gracz 2 wyszedł'],
    'Сетевая игра прервана: прямое соединение со вторым игроком потеряно': ['Netplay ended: direct connection lost', 'Partida terminada: conexión directa perdida', 'Gra sieciowa przerwana: utracono połączenie bezpośrednie z graczem 2'],
    'Сетевая игра прервана: связь разорвана': ['Netplay ended: connection lost', 'Partida terminada: conexión perdida', 'Gra sieciowa przerwana: utracono połączenie'],
    'Машины разошлись, выравниваю…': ['Desync detected, resyncing…', 'Desincronización detectada, resincronizando…', 'Wykryto desynchronizację, synchronizuję…'],
    'Выровнялись, продолжаем.': ['Resynced, continuing.', 'Resincronizado, continuando.', 'Zsynchronizowano, kontynuujemy.'],
    'Не удалось выровнять состояние.': ['Failed to resync state.', 'No se pudo resincronizar.', 'Nie udało się zsynchronizować stanu.'],
    'Пытаюсь вернуться в игру сам…': ['Trying to reconnect…', 'Intentando reconectar…', 'Próbuję ponownie połączyć…'],
    'Вернуться само не получилось': ['Automatic reconnect failed', 'La reconexión automática falló', 'Automatyczne ponowne połączenie nie powiodło się'],
    'Геймпад: крестовина или стик — движение, A — огонь.': ['Gamepad: D-pad or stick — move, A — fire.', 'Mando: cruceta o stick — mover, A — disparo.', 'Gamepad: krzyżak lub gałka — ruch, A — ogień.'],
    'Можно начать вдвоём — третьей машиной поедет компьютер. Или подождите третьего игрока.': [
      'You can start with 2 players (CPU drives car 3), or wait for a 3rd player.',
      'Podéis empezar 2 (la CPU conduce el 3.º) o esperar a un 3.er jugador.',
      'Możecie zacząć we dwóch (trzecim autem pojedzie komputer) albo poczekać na trzeciego gracza.'
    ],
    'В комнате трое — гонка без компьютера.': ['3 players in room — full human race.', '3 jugadores en sala — carrera sin CPU.', 'W pokoju jest 3 graczy — wyścig bez komputera.'],
    'В этой комнате уже идёт гонка или нет мест — зайдите, когда она закончится.': ['This room is full or already racing — try again after it finishes.', 'La sala está llena o en carrera — inténtalo al terminar.', 'W tym pokoju trwa już wyścig lub brak miejsc — spróbuj ponownie, gdy się skończy.'],
    'Игра не найдена — комната уже закрыта.': ['Game not found — room is closed.', 'Juego no encontrado — la sala ya cerró.', 'Nie znaleziono gry — pokój jest już zamknięty.'],
    'Не получилось соединиться с сервером Photon.': ['Could not connect to Photon server.', 'No se pudo conectar al servidor Photon.', 'Nie udało się połączyć z serwerem Photon.'],
    'Не получилось соединиться с сервером хоста.': ['Could not connect to host server.', 'No se pudo conectar al servidor del anfitrión.', 'Nie udało się połączyć z serwerem hosta.'],
    'Сетевой модуль не загрузился.': ['Netplay module failed to load.', 'No se cargó el módulo de red.', 'Nie udało się wczytać modułu gry sieciowej.'],
    'Будет позже': ['Coming later', 'Más adelante', 'Wkrótce'],
    'позже': ['later', 'más tarde', 'później'],
    'меряю…': ['measuring…', 'midiendo…', 'mierzę…'],
    'мс': ['ms', 'ms', 'ms'],
    'МГц': ['MHz', 'MHz', 'MHz'],
    'КБ': ['KB', 'KB', 'KB'],
    'МБ': ['MB', 'MB', 'MB'],
    'или': ['or', 'o', 'lub'],
    'свой сервер': ['own server', 'servidor propio', 'własny serwer'],
    'Подключение': ['Connection', 'Conexión', 'Połączenie'],
    'Адрес для друга': ['Address for friend', 'Dirección para amigo', 'Adres dla znajomego'],
    'Адрес для друга:': ['Address for friend:', 'Dirección para amigo:', 'Adres dla znajomego:'],
    'Локальная сеть, Radmin VPN, ZeroTier:': ['LAN, Radmin VPN, ZeroTier:', 'Red local, Radmin VPN, ZeroTier:', 'Sieć lokalna, Radmin VPN, ZeroTier:'],
    'Выберите: «Я хост» или «Ввести IP-адрес».': ['Choose "I am host" or "Enter IP address".', 'Elige «Soy anfitrión» o «Introducir dirección IP».', 'Wybierz: „Jestem hostem” lub „Wpisz adres IP”.'],
    'Порт на роутере не открыт': ['Router port is not open', 'Puerto del router no abierto', 'Port na routerze nie jest otwarty'],
    'узнаю внешний адрес…': ['detecting public IP…', 'detectando IP pública…', 'wykrywam publiczny IP…'],
    'внешний адрес не узнать': ['could not detect public IP', 'no se pudo detectar la IP pública', 'nie udało się wykryć publicznego IP'],
    '✓ Компьютер подключён к интернету напрямую — роутер не мешает.': ['✓ Direct internet connection — no router NAT blocking.', '✓ Conexión directa a internet — sin bloqueo de router.', '✓ Komputer jest podłączony bezpośrednio do internetu — router nie blokuje.'],
    'Сеть': ['Net', 'Red', 'Sieć'],
  };

  // Шаблоны и составные фразы: [RegExp, enReplacement, esReplacement]
  const R = [
    [/^ЦП: (.+)$/, 'CPU: $1', 'CPU: $1', 'CPU: $1'],
    [/^фильтр: (.+)$/, 'filter: $1', 'filtro: $1', 'filtr: $1'],
    [/^клавиатура: (.+) \+ мышь$/, 'keyboard: $1 + mouse', 'teclado: $1 + ratón', 'klawiatura: $1 + mysz'],
    [/^геймпад: (.+) \+ мышь$/, 'gamepad: $1 + mouse', 'mando: $1 + ratón', 'gamepad: $1 + mysz'],
    [/^клавиатура: (.+)$/, 'keyboard: $1', 'teclado: $1', 'klawiatura: $1'],
    [/^геймпад: (.+)$/, 'gamepad: $1', 'mando: $1', 'gamepad: $1'],
    [/^Управление: (.+)$/, 'Controls: $1', 'Controles: $1', 'Sterowanie: $1'],
    [/^Громкость (\d+)%$/, 'Volume $1%', 'Volumen $1%', 'Głośność $1%'],
    [/^Версия: (.+)$/, 'Version: $1', 'Versión: $1', 'Wersja: $1'],
    [/^Почта скопирована: (.+)$/, 'Email copied: $1', 'Correo copiado: $1', 'Skopiowano e-mail: $1'],
    [/^Версия (.+)$/, 'Version $1', 'Versión $1', 'Wersja $1'],
    [/^Обновить до (.+)$/, 'Update to $1', 'Actualizar a $1', 'Aktualizuj do $1'],
    [/^Загружаю обновление (.+)$/, 'Downloading update $1', 'Descargando actualización $1', 'Pobieranie aktualizacji $1'],
    [/^Обновлено до (.+)$/, 'Updated to $1', 'Actualizado a $1', 'Zaktualizowano do $1'],
    [/^Обновляю приложение до (.+)$/, 'Updating app to $1', 'Actualizando app a $1', 'Aktualizowanie aplikacji do $1'],
    [/^У вас последняя версия \((.+)\)$/, 'You have the latest version ($1)', 'Tienes la última versión ($1)', 'Masz najnowszą wersję ($1)'],
    [/^Обновлений нет \(версия (.+)\)$/, 'No updates available (version $1)', 'No hay actualizaciones (versión $1)', 'Brak aktualizacji (wersja $1)'],
    [/^Найдена новая версия (.+) — нажмите Update внизу$/, 'New version $1 found — click Update below', 'Nueva versión $1 disponible — pulsa Update abajo', 'Znaleziono nową wersję $1 — kliknij Update poniżej'],
    [/^Доступна версия (.+)\nНажмите, чтобы обновить интерфейс$/, 'Version $1 available\nClick to update interface', 'Versión $1 disponible\nHaz clic para actualizar la interfaz', 'Dostępna wersja $1\nKliknij, aby zaktualizować interfejs'],
    [/^Доступна версия ([^\n]+)/, 'Version $1 available', 'Versión $1 disponible', 'Dostępna wersja $1'],
    [/^Вперёд \((.+)\):$/, 'Forward ($1):', 'Avance ($1):', 'Do przodu ($1):'],
    [/^Назад \((.+)\):$/, 'Rewind ($1):', 'Rebobinar ($1):', 'Wstecz ($1):'],
    [/^Настройки \((.+)\)$/, 'Settings ($1)', 'Ajustes ($1)', 'Ustawienia ($1)'],
    [/^Новая клавиша: (.+) — применить$/, 'New key: $1 — apply', 'Nueva tecla: $1 — aplicar', 'Nowy klawisz: $1 — zastosuj'],
    [/^(.+) — вернуть клавишу по умолчанию$/, '$1 — reset key to default', '$1 — restablecer tecla por defecto', '$1 — przywróć domyślny klawisz'],
    [/^Только для «(.+)»$/, 'Only for "$1"', 'Solo para «$1»', 'Tylko dla „$1”'],
    [/^Сбросить · только «(.+)»$/, 'Reset · only "$1"', 'Restablecer · solo «$1»', 'Resetuj · tylko „$1”'],
    [/^Клавиша изменена для «(.+)»$/, 'Key changed for "$1"', 'Tecla cambiada para «$1»', 'Zmieniono klawisz dla „$1”'],
    [/^Клавиша возвращена по умолчанию для «(.+)»$/, 'Key reset to default for "$1"', 'Tecla restablecida por defecto para «$1»', 'Przywrócono domyślny klawisz dla „$1”'],
    [/^(.+) уже занята: (.+)\. Выберите другую клавишу\.$/, '$1 is already used by: $2. Pick another key.', '$1 ya está usada por: $2. Elige otra tecla.', '$1 jest już zajęty przez: $2. Wybierz inny klawisz.'],
    [/^Назначить на клавишу «(.+)»$/, 'Assign to key "$1"', 'Asignar a tecla «$1»', 'Przypisz do klawisza „$1”'],
    [/^Назначить на кнопку геймпада «(.+)»$/, 'Assign to gamepad button "$1"', 'Asignar al botón «$1»', 'Przypisz do przycisku gamepada „$1”'],
    [/^Назначить на (.+)$/, 'Assign to $1', 'Asignar a $1', 'Przypisz do $1'],
    [/^уже назначено: (.+)$/, 'already assigned: $1', 'ya asignado: $1', 'już przypisano: $1'],
    [/^Добавить разделитель \((\d+) из (\d+)\)$/, 'Add spacer ($1 of $2)', 'Añadir separador ($1 de $2)', 'Dodaj separator ($1 z $2)'],
    [/^Состояние сохранено · (.+) — загрузить$/, 'State saved · $1 to load', 'Estado guardado · $1 para cargar', 'Stan zapisany · $1, aby wczytać'],
    [/^Сохранения ещё нет · (.+) — сохранить$/, 'No save state yet · $1 to save', 'Sin estado guardado · $1 para guardar', 'Brak zapisanego stanu · $1, aby zapisać'],
    [/^Геймпад подключён: (.+)$/, 'Gamepad connected: $1', 'Mando conectado: $1', 'Podłączono gamepad: $1'],
    [/^Подключён: (.+)\. Тип управления быстро меняется и щелчком по надписи справа внизу\.$/, 'Connected: $1. Control type can also be switched at the bottom-right.', 'Conectado: $1. El tipo de control también se cambia abajo a la derecha.', 'Podłączono: $1. Typ sterowania możesz też zmienić w prawym dolnym rogu.'],
    [/^Лента сменена: (.+)$/, 'Tape swapped: $1', 'Cinta cambiada: $1', 'Zmieniono taśmę: $1'],
    [/^Диск сменён: (.+)$/, 'Disk swapped: $1', 'Disco cambiado: $1', 'Zmieniono dyskietkę: $1'],
    [/^Лента вставлена \(без сброса\): (.+)$/, 'Tape inserted (no reset): $1', 'Cinta insertada (sin reiniciar): $1', 'Włożono taśmę (bez resetu): $1'],
    [/^Диск вставлен \(без сброса\): (.+)$/, 'Disk inserted (no reset): $1', 'Disco insertado (sin reiniciar): $1', 'Włożono dyskietkę (bez resetu): $1'],
    [/^Не запустилось: (.+)$/, 'Failed to start: $1', 'Error al iniciar: $1', 'Nie udało się uruchomić: $1'],
    [/^файлов в архиве: (\d+)$/, 'files in archive: $1', 'archivos en ZIP: $1', 'plików w archiwum: $1'],
    [/^пауза · (.+)$/, 'paused · $1', 'pausa · $1', 'pauza · $1'],
    [/^вперёд ×(.+)$/, 'forward ×$1', 'avance ×$1', 'do przodu ×$1'],
    [/^назад ×(.+)$/, 'rewind ×$1', 'rebobinar ×$1', 'wstecz ×$1'],
    [/^Темп (.+)$/, 'Tempo $1', 'Ritmo $1', 'Tempo $1'],
    [/^Комната (R?\d+)$/, 'Room $1', 'Sala $1', 'Pokój $1'],
    [/^Онлайн: (\d+)$/, 'Online: $1', 'En línea: $1', 'Online: $1'],
    [/^Сервер Photon заполнен \((\d+)\/(\d+) MAX\) — 2 слота в резерве для WebRTC\. Выберите WebRTC или Epic\.$/, 'Photon server is full ($1/$2 MAX) — 2 slots reserved for WebRTC. Choose WebRTC or Epic.', 'Servidor Photon lleno ($1/$2 MAX) — 2 plazas reservadas para WebRTC. Elige WebRTC o Epic.', 'Serwer Photon jest pełny ($1/$2 MAX) — 2 miejsca zarezerwowane dla WebRTC. Wybierz WebRTC lub Epic.'],
    [/^Идёт сетевая игра · комната (R?\d+)$/, 'Netplay active · room $1', 'Partida en red · sala $1', 'Gra sieciowa aktywna · pokój $1'],
    [/^Вы вошли в комнату (R?\d+)$/, 'You joined room $1', 'Entraste en la sala $1', 'Dołączono do pokoju $1'],
    [/^Вы снова в комнате (R?\d+)$/, 'You returned to room $1', 'Volviste a la sala $1', 'Ponownie w pokoju $1'],
    [/^Пинг: (.+)$/, 'Ping: $1', 'Ping: $1', 'Ping: $1'],
    [/^Способ связи: (.+)$/, 'Connection: $1', 'Conexión: $1', 'Połączenie: $1'],
    [/^Игра по сети вдвоём \(Ctrl\+N\) · (.+)$/, '2-Player Netplay (Ctrl+N) · $1', 'Juego en red (Ctrl+N) · $1', 'Gra sieciowa dla 2 graczy (Ctrl+N) · $1'],
    [/^Найдено: (\d+)$/, 'Found: $1', 'Encontrados: $1', 'Znaleziono: $1'],
    [/^Загружаю (.+)$/, 'Loading $1', 'Cargando $1', 'Wczytywanie $1'],
    [/^Загрузка (.+)$/, 'Loading $1', 'Cargando $1', 'Wczytywanie $1'],
    [/^Все игры каталога · (.+)$/, 'All catalog games · $1', 'Todos los juegos · $1', 'Wszystkie gry z katalogu · $1'],
    [/^Все латинские разделы: 0–9 и A–Z · (.+)$/, 'All Latin sections: 0–9 & A–Z · $1', 'Todas las secciones 0–9 y A–Z · $1', 'Wszystkie sekcje łacińskie: 0–9 i A–Z · $1'],
    [/^Не загрузилось: (.+)$/, 'Failed to load: $1', 'Error al cargar: $1', 'Nie udało się wczytać: $1'],
    [/^Не получилось открыть каталог: (.+)$/, 'Could not open catalog: $1', 'No se pudo abrir el catálogo: $1', 'Nie udało się otworzyć katalogu: $1'],
    [/^Не получилось: (.+)$/, 'Failed: $1', 'Error: $1', 'Nie udało się: $1'],
    [/^Ошибка связи: (.+)$/, 'Connection error: $1', 'Error de conexión: $1', 'Błąd połączenia: $1'],
    [/^Подключено к серверу: (.+)$/, 'Connected to server: $1', 'Conectado al servidor: $1', 'Połączono z serwerem: $1'],
    [/^Соединяюсь с (.+)$/, 'Connecting to $1', 'Conectando a $1', 'Łączenie z $1'],
    [/^Скопировано: (.+)$/, 'Copied: $1', 'Copiado: $1', 'Skopiowano: $1'],
    [/^Хост поставил частоту (.+)$/, 'Host set CPU speed to $1', 'El anfitrión fijó la CPU en $1', 'Host ustawił częstotliwość CPU na $1'],
    [/^Хост поставил темп (.+)$/, 'Host set speed to $1', 'El anfitrión fijó el ritmo en $1', 'Host ustawił tempo na $1'],
    [/^Связано расширений: (\d+) из (\d+)(.*)$/, 'Associated extensions: $1 of $2$3', 'Extensiones asociadas: $1 de $2$3', 'Powiązane rozszerzenia: $1 z $2$3'],
    [/^(.+) · это вы$/, '$1 · you', '$1 · tú', '$1 · ty'],
    [/^(.+) присоединился$/, '$1 joined', '$1 se unió', '$1 dołączył(a)'],
    [/^(.+) вышел$/, '$1 left', '$1 salió', '$1 opuścił(a) pokój'],
    [/^(.+) поставил игру на паузу$/, '$1 paused the game', '$1 pausó la partida', '$1 wstrzymał(a) grę'],
    [/^(.+) продолжил игру$/, '$1 resumed the game', '$1 reanudó la partida', '$1 wznowił(a) grę'],
    [/^(.+) хочет начать игру заново$/, '$1 wants to restart', '$1 quiere reiniciar', '$1 chce zacząć od nowa'],
    [/^(.+) согласился начать заново$/, '$1 agreed to restart', '$1 aceptó reiniciar', '$1 zgodził(a) się zacząć od nowa'],
    [/^(.+) отказался начинать заново$/, '$1 declined to restart', '$1 rechazó reiniciar', '$1 nie zgodził(a) się zacząć od nowa'],
    [/^с паролем · игроков (\d+) из (\d+)$/, 'password · $1 of $2 players', 'con clave · $1 de $2 jugadores', 'hasło · $1 z $2 graczy'],
    [/^игроков (\d+) из (\d+)$/, '$1 of $2 players', '$1 de $2 jugadores', '$1 z $2 graczy'],
  ];

  // Частичные замены внутри длинных или комбинированных строк
  const SUBS = [
    ['Без фильтра', 'No filter', 'Sin filtro', 'Bez filtra'],
    ['Билинейный', 'Bilinear', 'Bilineal', 'Dwuliniowy'],
    [' · тащите, чтобы переставить', ' · drag to reorder', ' · arrastra para reordenar', ' · przeciągnij, aby zmienić kolejność'],
    [' · щёлкните, чтобы запустить', ' · click to launch', ' · clic para iniciar', ' · kliknij, aby uruchomić'],
    [' · щёлкните, чтобы сменить вид', ' · click to switch view', ' · clic para cambiar vista', ' · kliknij, aby zmienić widok'],
    [' · свёрнуто изданий: ', ' · grouped editions: ', ' · ediciones agrupadas: ', ' · zgrupowane wydania: '],
    [' · все релизы (архив ', ' · all releases (archive ', ' · todas las versiones (archivo ', ' · wszystkie wydania (archiwum '],
    [' · все релизы', ' · all releases', ' · todas las versiones', ' · wszystkie wydania'],
    ['Найдено: ', 'Found: ', 'Encontrados: ', 'Znaleziono: '],
    ['Скачиваю ', 'Downloading ', 'Descargando ', 'Pobieranie '],
    ['Сохранено: ', 'Saved: ', 'Guardado: ', 'Zapisano: '],
    ['Скачано: ', 'Downloaded: ', 'Descargado: ', 'Pobrano: '],
    ['Не скачалось: ', 'Download failed: ', 'Error al descargar: ', 'Nie udało się pobrać: '],
    ['Не сохранилось: ', 'Save failed: ', 'Error al guardar: ', 'Nie udało się zapisać: '],
    ['Запустить игру сразу в эмуляторе (', 'Launch game in emulator (', 'Iniciar juego en el emulador (', 'Uruchom grę w emulatorze ('],
    ['Скачать архив игры (', 'Download game archive (', 'Descargar archivo del juego (', 'Pobierz archiwum gry ('],
    [' из ', ' of ', ' de ', ' z '],
    [' · загружаю картинки…', ' · loading thumbnails…', ' · cargando imágenes…', ' · wczytywanie miniatur…'],
    [' · картинки: ', ' · thumbnails: ', ' · imágenes: ', ' · miniatury: '],
    [' · игра: ', ' · game: ', ' · juego: ', ' · gra: '],
    [' · хост', ' · host', ' · anfitrión', ' · host'],
    [' · пауза', ' · paused', ' · pausa', ' · pauza'],
    [' · своё ПЗУ', ' · custom ROM', ' · ROM propia', ' · własny ROM'],
    [' · дальше нет', ' · reached start', ' · inicio alcanzado', ' · osiągnięto początek'],
    [' · управление подстроится само', ' · auto-adapts controls', ' · controles automáticos', ' · sterowanie dopasuje się samo'],
    [' (оригинал)', ' (original)', ' (original)', ' (oryginał)'],
    [' (держать)', ' (hold)', ' (mantener)', ' (przytrzymaj)'],
    [' — загружаю…', ' — loading…', ' — cargando…', ' — wczytywanie…'],
    [' — не подключён', ' — not connected', ' — no conectado', ' — niepodłączony'],
    [' · задержка ', ' · delay ', ' · retardo ', ' · opóźnienie '],
    [' · задержка ввода ', ' · input delay ', ' · retardo ', ' · opóźnienie wejścia '],
    [' · пинг ', ' · ping ', ' · ping ', ' · ping '],
    [' · темп ', ' · tempo ', ' · ritmo ', ' · tempo '],
    [' · бесконечные жизни', ' · infinite lives', ' · vidas infinitas', ' · nieskończone życia'],
    [' · без музыки', ' · no music', ' · sin música', ' · bez muzyki'],
    ['Вы — игрок 1', 'You are Player 1', 'Eres el Jugador 1', 'Jesteś Graczem 1'],
    ['Вы — игрок 2', 'You are Player 2', 'Eres el Jugador 2', 'Jesteś Graczem 2'],
    ['Вы — игрок 3', 'You are Player 3', 'Eres el Jugador 3', 'Jesteś Graczem 3'],
    [' · пароль', ' · password', ' · contraseña', ' · hasło'],
    ['МГц', 'MHz', 'MHz', 'MHz'],
    ['КБ', 'KB', 'KB', 'KB'],
    ['МБ', 'MB', 'MB', 'MB'],
    ['мс', 'ms', 'ms', 'ms'],
    ['игр', 'games', 'juegos', 'gier'],
    ['кадра', 'frames', 'fotogramas', 'klatek'],
    ['кадр.', 'fr.', 'fot.', 'kl.'],
    ['огонь', 'fire', 'disparo', 'ogień'],
    ['турбо', 'turbo', 'turbo', 'turbo'],
    ['Огонь', 'Fire', 'Disparo', 'Ogień'],
    ['Вверх', 'Up', 'Arriba', 'Góra'],
    ['Вниз', 'Down', 'Abajo', 'Dół'],
    ['Влево', 'Left', 'Izquierda', 'Lewo'],
    ['Вправо', 'Right', 'Derecha', 'Prawo'],
    ['Пробел', 'Space', 'Espacio', 'Spacja'],
    ['клавиша Спектрума', 'Spectrum key', 'tecla Spectrum', 'klawisz Spectrum'],
    ['не назначено', 'unbound', 'sin asignar', 'nieprzypisane'],
    ['Перемотка назад', 'Rewind', 'Rebobinar', 'Przewijanie wstecz'],
    ['Перемотка вперёд', 'Fast forward', 'Avance rápido', 'Przewijanie do przodu'],
    ['Сохранить состояние', 'Save state', 'Guardar estado', 'Zapisz stan'],
    ['Загрузить состояние', 'Load state', 'Cargar estado', 'Wczytaj stan'],
    ['Открыть файл', 'Open file', 'Abrir archivo', 'Otwórz plik'],
    ['Перезапустить игру', 'Restart game', 'Reiniciar juego', 'Uruchom grę ponownie'],
    ['Сброс к стартовому экрану', 'Reset to start screen', 'Volver al inicio', 'Reset do ekranu startowego'],
    ['Клавиатура Спектрума', 'Spectrum keyboard', 'Teclado Spectrum', 'Klawiatura Spectrum'],
    ['Управление', 'Controls', 'Controles', 'Sterowanie'],
    ['Настройки', 'Settings', 'Ajustes', 'Ustawienia'],
    ['Пауза', 'Pause', 'Pausa', 'Pauza'],
    ['Продолжить', 'Resume', 'Continuar', 'Wznów'],
    ['Авто', 'Auto', 'Auto', 'Auto'],
    ['Своя', 'Custom', 'Personalizado', 'Własna'],
    ['своя', 'custom', 'personalizado', 'własna'],
    ['выключен', 'off', 'apagado', 'wyłączony'],
    ['Хост', 'Host', 'Anfitrión', 'Host'],
    ['хост', 'host', 'anfitrión', 'host'],
    ['напрямую', 'direct', 'directo', 'bezpośrednio'],
    ['через сервер', 'via server', 'por servidor', 'przez serwer'],
    ['по IP', 'by IP', 'por IP', 'przez IP'],
    ['По IP', 'By IP', 'Por IP', 'Przez IP'],
    ['онлайн', 'online', 'en línea', 'online'],
    ['не в сети', 'offline', 'sin conexión', 'offline'],
    ['Игрок 1', 'Player 1', 'Jugador 1', 'Gracz 1'],
    ['Игрок 2', 'Player 2', 'Jugador 2', 'Gracz 2'],
    ['Игрок 3', 'Player 3', 'Jugador 3', 'Gracz 3'],
    ['игрок 1', 'player 1', 'jugador 1', 'gracz 1'],
    ['игрок 2', 'player 2', 'jugador 2', 'gracz 2'],
    ['игрок 3', 'player 3', 'jugador 3', 'gracz 3'],
    ['Игрок', 'Player', 'Jugador', 'Gracz'],
    ['Комната', 'Room', 'Sala', 'Pokój'],
    ['Переводы', 'Translations', 'Traducciones', 'Tłumaczenia'],
    ['Русские', 'Russian', 'Rusos', 'Rosyjskie'],
    ['Ремиксы', 'Remixes', 'Remixes', 'Remiksy'],
    ['Демо', 'Demos', 'Demos', 'Dema'],
    [' или ', ' or ', ' o ', ' lub '],
    [' из ', ' of ', ' de ', ' z '],
  ];

  const CYR = /[А-Яа-яЁё]/;
  let lang = 'en';
  try {
    const saved = localStorage.getItem('zx.lang');
    if (LANG_IDX[saved] !== undefined || saved === 'ru') lang = saved;
  } catch (e) { }

  // Кэш готовых переводов: повторная строка не прогоняется через все шаблоны заново
  const memo = new Map();
  function trCore(s, L) {
    if (!s || L === 'ru' || !CYR.test(s)) return s;
    const mk = L + '\u0001' + s, hit = memo.get(mk);
    if (hit !== undefined) return hit;
    const out = trRaw(s, L);
    if (memo.size > 4000) memo.clear();            // строки с числами (пинг, счётчики) не должны раздувать кэш
    memo.set(mk, out);
    return out;
  }
  function trRaw(s, L) {
    const idx = LANG_IDX[L] || 0;
    const pick = (arr, off) => { const v = arr[idx + off]; return v === undefined ? arr[off] : v; };
    const exact = D[s];
    if (exact) return pick(exact, 0);
    // Попробуем построчно, если есть переносы строк (например, tooltip Update)
    if (s.includes('\n')) {
      const lines = s.split('\n').map(l => trCore(l, L));
      const joined = lines.join('\n');
      if (joined !== s) return joined;
    }
    for (let i = 0; i < R.length; i++) {
      const rule = R[i];
      if (rule[0].test(s)) {
        let out = s.replace(rule[0], pick(rule, 1));
        // Если внутри $1 остались русские подстроки (например название фильтра или клавиши) — допереводим
        if (CYR.test(out)) {
          for (let j = 0; j < SUBS.length; j++) {
            if (out.includes(SUBS[j][0])) out = out.split(SUBS[j][0]).join(pick(SUBS[j], 1));
          }
        }
        return out;
      }
    }
    let out = s;
    for (let j = 0; j < SUBS.length; j++) {
      if (out.includes(SUBS[j][0])) out = out.split(SUBS[j][0]).join(pick(SUBS[j], 1));
    }
    return out;
  }

  function t(s) {
    if (!s || lang === 'ru') return s;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    if (!m || !m[2]) return s;
    const core = trCore(m[2], lang);
    return core === m[2] ? s : (m[1] + core + m[3]);
  }

  function skipEl(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CANVAS' || tag === 'TEXTAREA') return true;
    if (el.id === 'fbText' || el.id === 'fbAuthor' || el.id === 'netNickInp' || el.id === 'bLang' || el.id === 'mLang' || el.id === 'setLang') return true;
    if (el.closest && el.closest('#mLang, #setLang')) return true;
    if (el.classList && el.classList.contains('chatMsg') && !el.classList.contains('sys')) return true;
    return false;
  }

  let mutating = false;
  function translateTextNode(tn) {
    if (!tn || tn.nodeType !== 3) return;
    const p = tn.parentElement;
    if (!p || skipEl(p)) return;
    const cur = tn.nodeValue || '';
    if (CYR.test(cur)) {
      tn.__ru = cur;
    } else if (!tn.__ru) {
      return;
    }
    const want = lang === 'ru' ? tn.__ru : t(tn.__ru);
    if (cur !== want) tn.nodeValue = want;
  }

  function translateAttrs(el) {
    if (!el || el.nodeType !== 1) return;
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CANVAS') return;
    if (el.id === 'bLang') return;
    for (const [attr, key, trKey] of [['title', 'ruTitle', 'trTitle'], ['placeholder', 'ruPh', 'trPlaceholder']]) {
      const cur = el.getAttribute(attr);
      if (cur == null) {
        delete el.dataset[key];
        delete el.dataset[trKey];
        continue;
      }
      if (CYR.test(cur)) {
        el.dataset[key] = cur;
      } else if (!el.dataset[key]) {
        continue;
      } else if (el.dataset[trKey] !== undefined && cur !== el.dataset[trKey]) {
        delete el.dataset[key];
        delete el.dataset[trKey];
        continue;
      }
      const want = lang === 'ru' ? el.dataset[key] : t(el.dataset[key]);
      el.dataset[trKey] = want;
      if (cur !== want) el.setAttribute(attr, want);
    }
  }

  function translateTree(rootNode) {
    if (!rootNode) return;
    mutating = true;
    try {
      if (rootNode.nodeType === 3) { translateTextNode(rootNode); return; }
      if (rootNode.nodeType === 1) translateAttrs(rootNode);
      if (skipEl(rootNode)) return;
      const w = document.createTreeWalker(rootNode, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        if (n.nodeType === 3) translateTextNode(n);
        else if (n.nodeType === 1) translateAttrs(n);
      }
    } finally {
      mutating = false;
    }
  }

  function syncBtn() {
    const b = document.getElementById('bLang');
    if (b) {
      const info = LANGS.find(x => x[0] === lang) || LANGS[0];
      b.textContent = info[1];
      b.title = lang === 'ru' ? 'Язык интерфейса' : lang === 'es' ? 'Idioma de la interfaz' : lang === 'pl' ? 'Język interfejsu' : 'Interface language';
    }
    document.documentElement.lang = lang;
  }

  function setLang(code) {
    if (code !== 'ru' && LANG_IDX[code] === undefined) code = 'en';
    lang = code;
    try { localStorage.setItem('zx.lang', lang); } catch (e) { }
    syncBtn();
    translateTree(document.body);
  }

  let obs = null;
  function start() {
    const target = document.body;
    syncBtn();
    translateTree(target);
    if (obs) return;
    obs = new MutationObserver(muts => {
      if (mutating) return;
      mutating = true;
      try {
        for (let i = 0; i < muts.length; i++) {
          const m = muts[i];
          if (m.type === 'characterData') {
            translateTextNode(m.target);
          } else if (m.type === 'attributes') {
            translateAttrs(m.target);
          } else if (m.type === 'childList') {
            for (let j = 0; j < m.addedNodes.length; j++) {
              const nd = m.addedNodes[j];
              if (nd.nodeType === 3) translateTextNode(nd);
              else if (nd.nodeType === 1) translateTree(nd);
            }
          }
        }
      } finally {
        mutating = false;
      }
    });
    obs.observe(target, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
  }

  window.ZXI18n = {
    LANGS,
    get lang() { return lang; },
    setLang,
    t,
    apply: () => translateTree(document.body),
    start,
  };
})();
