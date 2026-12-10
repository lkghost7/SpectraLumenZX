"use strict";
(function () {
  // ---------- Мультиязычность (EN по умолчанию, ES, RU) ----------
  const LANGS = [
    ['en', 'EN', 'English'],
    ['ru', 'RU', 'Русский'],
    ['es', 'ES', 'Español'],
  ];

  // Точные совпадения: русский -> [English, Español]
  const D = {
    // --- index.html / верхняя и нижняя панели / стартовый экран ---
    'Каталог игр': ['Game Catalog', 'Catálogo de juegos'],
    'Каталог игр (Ctrl+L)': ['Game Catalog (Ctrl+L)', 'Catálogo de juegos (Ctrl+L)'],
    'Игра по сети': ['Netplay', 'Juego en red'],
    'Игра по сети вдвоём (Ctrl+N)': ['2-Player Netplay (Ctrl+N)', 'Juego en red para 2 (Ctrl+N)'],
    'Улучшенные версии': ['Enhanced Versions', 'Versiones mejoradas'],
    'Улучшенные версии (Ctrl+A)': ['Enhanced Versions (Ctrl+A)', 'Versiones mejoradas (Ctrl+A)'],
    'Обратная связь': ['Feedback', 'Comentarios'],
    'Обратная связь: баг-репорт или пожелание': ['Feedback: bug report or suggestion', 'Comentarios: reportar error o sugerencia'],
    'Свернуть': ['Minimize', 'Minimizar'],
    'На весь экран и обратно (Alt+Enter, F11)': ['Toggle fullscreen (Alt+Enter, F11)', 'Pantalla completa (Alt+Enter, F11)'],
    'Вернуть окно (Alt+Enter, F11)': ['Exit fullscreen (Alt+Enter, F11)', 'Salir de pantalla completa (Alt+Enter, F11)'],
    'Закрыть': ['Close', 'Cerrar'],
    'Закрыть (Esc)': ['Close (Esc)', 'Cerrar (Esc)'],
    'Открыть игру': ['Open game', 'Abrir juego'],
    'Открыть файл': ['Open file', 'Abrir archivo'],
    'Открыть файл…': ['Open file…', 'Abrir archivo…'],
    'Вставить диск / ленту…': ['Insert disk / tape…', 'Insertar disco / cinta…'],
    'Перетащите файл в окно или откройте меню правой кнопкой мыши.': ['Drag a file into the window or right-click to open the menu.', 'Arrastra un archivo a la ventana o haz clic derecho para abrir el menú.'],
    'Щёлкните правой кнопкой по верхней панели, чтобы добавить значки.': ['Right-click the top bar to customize icons.', 'Haz clic derecho en la barra superior para personalizar los iconos.'],
    'Этот пресет может мешать нестандартному управлению в играх.': ['This preset may interfere with custom game controls.', 'Este ajuste puede interferir con controles personalizados en algunos juegos.'],
    'Дополнительное управление': ['Secondary controls', 'Controles secundarios'],
    'Основное управление': ['Primary controls', 'Controles principales'],
    'включить без игры (BASIC)': ['boot without a game (BASIC)', 'iniciar sin juego (BASIC)'],
    'Открывать файлы Спектрума двойным щелчком в этой программе?': ['Open Spectrum files in this app on double-click?', '¿Abrir archivos de Spectrum con doble clic en esta app?'],
    'Связать': ['Associate', 'Asociar'],
    'не сейчас': ['not now', 'ahora no'],
    'Отпустите — игра запустится': ['Drop to launch the game', 'Suelta para iniciar el juego'],
    'файл или архив, формат определится сам · с Shift — сменить ленту/диск без сброса': ['file or archive, auto-detected · hold Shift to swap tape/disk without reset', 'archivo o ZIP, detección automática · mantén Shift para cambiar cinta/disco sin reiniciar'],
    'выключен': ['off', 'apagado'],
    'Какое ядро сейчас загружено': ['Currently loaded Spectrum core', 'Núcleo de Spectrum cargado actualmente'],
    'Файлы в архиве': ['Files in archive', 'Archivos en el ZIP'],
    'Частота процессора': ['CPU frequency', 'Frecuencia de CPU'],
    'ЦП': ['CPU', 'CPU'],
    'Frame Mesh — смешивание кадров': ['Frame Mesh — frame blending', 'Frame Mesh — mezcla de fotogramas'],
    'Фильтр картинки — щёлкните, чтобы сменить': ['Picture filter — click to change', 'Filtro de imagen — haz clic para cambiar'],
    'фильтр': ['filter', 'filtro'],
    'Тип управления — щёлкните, чтобы сменить': ['Control type — click to change', 'Tipo de control — haz clic para cambiar'],
    'управление': ['controls', 'controles'],
    'Громкость': ['Volume', 'Volumen'],
    'Выключить / включить звук': ['Mute / unmute audio', 'Silenciar / activar sonido'],
    'Звук выключен': ['Sound muted', 'Sonido silenciado'],
    'Звук выключить / включить': ['Mute / unmute sound', 'Silenciar / activar sonido'],
    'Управление': ['Controls', 'Controles'],
    'Настройки': ['Settings', 'Ajustes'],
    'Геймпад': ['Gamepad', 'Mando'],
    'Клавиатура': ['Keyboard', 'Teclado'],
    'Горячие клавиши': ['Hotkeys', 'Atajos'],
    'Дополнительные настройки: лента, перемотка, кэш, журнал сбоев': ['Advanced settings: tape, rewind, cache, crash log', 'Ajustes avanzados: cinta, rebobinado, caché, registro de errores'],
    'Назначить': ['Assign', 'Asignar'],
    'Снять назначение': ['Clear binding', 'Quitar asignación'],
    '← к сетевой игре': ['← back to netplay', '← volver al juego en red'],
    '🐞 Баг-репорт': ['🐞 Bug report', '🐞 Reportar error'],
    '💡 Пожелание': ['💡 Suggestion', '💡 Sugerencia'],
    'Опишите, что произошло и в какой игре/момент…': ['Describe what happened and in which game/moment…', 'Describe qué ocurrió y en qué juego o momento…'],
    'Напишите, что хотелось бы улучшить или добавить…': ['Write what you would like to improve or add…', 'Escribe qué te gustaría mejorar o añadir…'],
    'Имя или ник (необязательно)': ['Name or nickname (optional)', 'Nombre o apodo (opcional)'],
    'Отправить': ['Send', 'Enviar'],
    'Отправка…': ['Sending…', 'Enviando…'],
    'Отправлено!': ['Sent!', '¡Enviado!'],
    'Напишите хотя бы пару слов': ['Please write at least a few words', 'Escribe al menos unas palabras'],
    'Напишите хотя бы пару слов перед отправкой.': ['Please write at least a few words before sending.', 'Escribe al menos unas palabras antes de enviar.'],
    'Спасибо! Баг-репорт отправлен.': ['Thank you! Bug report sent.', '¡Gracias! Reporte de error enviado.'],
    'Спасибо! Пожелание отправлено.': ['Thank you! Suggestion sent.', '¡Gracias! Sugerencia enviada.'],
    'Спасибо! Сообщение отправлено.': ['Thank you! Message sent.', '¡Gracias! Mensaje enviado.'],
    'Не удалось отправить': ['Failed to send', 'No se pudo enviar'],
    'Ошибка при отправке': ['Error while sending', 'Error al enviar'],
    'Ошибка сервера': ['Server error', 'Error del servidor'],
    'Нет связи с сервером': ['No connection to server', 'Sin conexión con el servidor'],
    'Сервер приёма сообщений ещё не подключён': ['Feedback server is not connected yet', 'El servidor de comentarios aún no está conectado'],

    // --- Автообновление ---
    'Нажмите, чтобы обновить без перезапуска': ['Click to update without restarting', 'Haz clic para actualizar sin reiniciar'],
    'Нажмите, чтобы обновить интерфейс': ['Click to update interface', 'Haz clic para actualizar la interfaz'],
    'Обновления': ['Updates', 'Actualizaciones'],
    'Автообновление': ['Auto-update', 'Autoactualización'],
    'Проверить обновления': ['Check for updates', 'Buscar actualizaciones'],
    'Проверить сейчас': ['Check now', 'Buscar ahora'],
    'Проверяю…': ['Checking…', 'Comprobando…'],
    'Проверяю обновления…': ['Checking for updates…', 'Buscando actualizaciones…'],
    'Обновляю…': ['Updating…', 'Actualizando…'],
    'Обновлений нет': ['No updates available', 'No hay actualizaciones'],
    'Не удалось проверить обновления': ['Could not check for updates', 'No se pudieron comprobar actualizaciones'],
    'Нет связи с GitHub': ['No connection to GitHub', 'Sin conexión con GitHub'],
    'Сначала выйдите из сетевой игры': ['Leave the netplay game first', 'Sal primero de la partida en red'],
    'Не удалось применить обновление': ['Failed to apply update', 'No se pudo aplicar la actualización'],
    'Ошибка при установке обновления': ['Error installing update', 'Error al instalar la actualización'],

    // --- Контекстное меню и панель ---
    'Пауза': ['Pause', 'Pausa'],
    'Продолжить': ['Resume', 'Continuar'],
    'Сохранить состояние': ['Save state', 'Guardar estado'],
    'Загрузить состояние': ['Load state', 'Cargar estado'],
    'Перемотать назад': ['Rewind', 'Rebobinar'],
    'Перемотать вперёд': ['Fast forward', 'Avance rápido'],
    'Перемотка назад (держать)': ['Rewind (hold)', 'Rebobinar (mantener)'],
    'Перемотка вперёд (держать)': ['Fast forward (hold)', 'Avance rápido (mantener)'],
    'Перезапустить игру': ['Restart game', 'Reiniciar juego'],
    'Сброс к стартовому экрану': ['Reset to start screen', 'Volver al inicio'],
    'Клавиатура Спектрума': ['Spectrum keyboard', 'Teclado Spectrum'],
    'Прервать сетевую игру': ['Leave netplay game', 'Salir de la partida en red'],
    'Значки в панели': ['Toolbar icons', 'Iconos de la barra'],
    'Значки и разделители переставляются мышью. Разделитель — пустое место шириной со значок.': ['Drag icons and spacers to reorder. A spacer is an icon-wide gap.', 'Arrastra iconos y separadores para reordenar. Un separador es un espacio vacío del ancho de un icono.'],
    'Закрепить панель': ['Lock toolbar', 'Bloquear barra'],
    'Панель закреплена: значки не перетаскиваются.': ['Toolbar locked: icons cannot be dragged.', 'Barra bloqueada: los iconos no se pueden arrastrar.'],
    'Убрать этот разделитель': ['Remove this spacer', 'Quitar este separador'],
    'Убрать все разделители': ['Remove all spacers', 'Quitar todos los separadores'],
    'Разделитель · пустое место шириной со значок': ['Spacer · empty gap one icon wide', 'Separador · espacio del ancho de un icono'],

    // --- Фильтры, CPU, Frame Mesh ---
    'Фильтр картинки': ['Picture filter', 'Filtro de imagen'],
    'Без фильтра': ['No filter', 'Sin filtro'],
    'Билинейный': ['Bilinear', 'Bilineal'],
    'Кадры Спектрума смешиваются между собой: движение идёт плавнее.': ['Spectrum frames blend together for smoother motion.', 'Los fotogramas de Spectrum se mezclan para un movimiento más suave.'],
    'Frame Mesh: 0 (выкл)': ['Frame Mesh: 0 (off)', 'Frame Mesh: 0 (apagado)'],
    'Frame Mesh: режим Plus': ['Frame Mesh: Plus mode', 'Frame Mesh: modo Plus'],
    'Шаг — 0.05 (по 0.175 МГц), от 3.5 до 7 МГц. Игра идёт быстрее, картинка и звук остаются ровными. Многие игры ломаются от разгона — тогда верните 3.5 МГц.': [
      'Step 0.05 (0.175 MHz), from 3.5 to 7 MHz. Runs faster with steady video and sound. Some games break when overclocked — reset to 3.5 MHz if needed.',
      'Paso de 0.05 (0.175 MHz), de 3.5 a 7 MHz. Va más rápido con imagen y sonido estables. Algunos juegos fallan con overclock — vuelve a 3.5 MHz si ocurre.'
    ],
    'От −30% до +30% от базового темпа. Двойной щелчок по ползунку — сброс на 0%. Плавность 60–240 Гц остаётся прежней.': [
      'From −30% to +30% of base speed. Double-click slider to reset to 0%. 60–240 Hz smoothness stays intact.',
      'De −30% a +30% de la velocidad base. Doble clic en el deslizador para 0%. La fluidez 60–240 Hz se mantiene.'
    ],
    'Темп': ['Tempo', 'Ritmo'],
    'Темп игры: от −30% (×0.70) до +30% (×1.30). Двойной щелчок — 0%. Меняется прямо во время игры.': [
      'Game speed: −30% (×0.70) to +30% (×1.30). Double-click for 0%. Can be changed mid-game.',
      'Velocidad del juego: −30% (×0.70) a +30% (×1.30). Doble clic para 0%. Se puede cambiar en partida.'
    ],

    // --- Настройки, Advanced, Управление ---
    'Тема': ['Theme', 'Tema'],
    'О программе': ['About', 'Acerca de'],
    'Эмулятор ZX Spectrum с каталогом игр, улучшенными версиями и игрой по сети': ['ZX Spectrum emulator with a game catalog, enhanced versions and netplay', 'Emulador de ZX Spectrum con catálogo de juegos, versiones mejoradas y juego en red'],
    'Разработал': ['Developed by', 'Desarrollado por'],
    'Почта': ['Email', 'Correo'],
    'Исходный код': ['Source code', 'Código fuente'],
    'Скопировать почту': ['Copy email', 'Copiar correo'],
    'Идеи, ошибки и предложения — пишите на почту или в GitHub.': ['Ideas, bug reports and suggestions — reach out by email or on GitHub.', 'Ideas, errores y sugerencias: escribe por correo o en GitHub.'],
    '© 2026 LkGhost · Лицензия MIT': ['© 2026 LkGhost · MIT License', '© 2026 LkGhost · Licencia MIT'],
    'Лента': ['Tape', 'Cinta'],
    'Показывать ленту и звук': ['Show tape loading & sound', 'Mostrar carga de cinta y sonido'],
    'Скорость:': ['Speed:', 'Velocidad:'],
    'мгновенно': ['instant', 'instantánea'],
    'Перемотка': ['Rewind / Fast forward', 'Rebobinado / Avance'],
    'Файлы': ['Files', 'Archivos'],
    'Связать файлы с программой': ['Associate files with app', 'Asociar archivos con la app'],
    'Убрать связь': ['Remove association', 'Quitar asociación'],
    'Файлы рядом с программой': ['Local files', 'Archivos locales'],
    'Кэшировать скачанные игры и картинки каталога': ['Cache downloaded catalog games and thumbnails', 'Guardar en caché juegos e imágenes del catálogo'],
    'Появится папка data: каталог и картинки не будут скачиваться заново. Выключено — всё хранится во временной папке и удаляется при выходе.': [
      'Creates a data folder so catalog thumbnails and games are not re-downloaded. Off — stored temporarily and deleted on exit.',
      'Crea una carpeta data para no volver a descargar el catálogo ni imágenes. Desactivado — se guarda temporalmente y se borra al salir.'
    ],
    'Сохранять журнал сбоев (crash.log)': ['Save crash log (crash.log)', 'Guardar registro de errores (crash.log)'],
    'Ошибки программы, падения и сетевые проблемы пишутся в crash.log рядом с SpectraLumenZX.exe.': [
      'App errors, crashes and network issues are written to crash.log next to SpectraLumenZX.exe.',
      'Los errores de la app, cierres y problemas de red se guardan en crash.log junto a SpectraLumenZX.exe.'
    ],
    'Нажмите на клавишу, чтобы переназначить её.': ['Click any key to rebind it.', 'Haz clic en cualquier tecla para reasignarla.'],
    'Стрелки и огонь:': ['Arrows & fire:', 'Direcciones y disparo:'],
    'Крестовина, стик и A:': ['D-pad, stick & A:', 'Cruceta, stick y A:'],
    'Своя': ['Custom', 'Personalizado'],
    'своя': ['custom', 'personalizado'],
    'Геймпад не найден — подключите его и нажмите любую кнопку. Раскладку можно настроить заранее.': [
      'No gamepad detected — connect one and press any button. You can configure bindings in advance.',
      'No se detectó mando — conéctalo y pulsa cualquier botón. Puedes configurar los botones antes.'
    ],
    '+ Добавить клавишу': ['+ Add key', '+ Añadir tecla'],
    'Добавить клавишу': ['Add key', 'Añadir tecla'],
    'Сбросить по умолчанию': ['Reset to defaults', 'Restablecer por defecto'],
    'Раскладка сброшена': ['Bindings reset', 'Controles restablecidos'],
    'Горячие клавиши сброшены': ['Hotkeys reset', 'Atajos restablecidos'],
    'Щёлкните по клавише и нажмите новую. Одна клавиша — одно действие: если она была занята, прежнее действие остаётся без клавиши.': [
      'Click a key and press a new one. One key per action: if already used, the previous action becomes unbound.',
      'Haz clic en una tecla y pulsa una nueva. Una tecla por acción: si ya estaba usada, la acción anterior queda sin tecla.'
    ],
    'Всегда работают: Ctrl+O — открыть файл, Alt+Enter — полный экран, на геймпаде Select + Start — сброс к стартовому экрану.': [
      'Always active: Ctrl+O — open file, Alt+Enter — fullscreen, gamepad Select + Start — return to start screen.',
      'Siempre activos: Ctrl+O — abrir archivo, Alt+Enter — pantalla completa, mando Select + Start — volver al inicio.'
    ],
    'Щёлкните и нажмите новую клавишу': ['Click and press a new key', 'Haz clic y pulsa una nueva tecla'],
    'Щёлкните и нажмите новую клавишу (правая кнопка — сбросить)': ['Click and press a new key (right-click to reset)', 'Haz clic y pulsa una nueva tecla (clic derecho para restablecer)'],
    'нажмите клавишу…': ['press a key…', 'pulsa una tecla…'],
    'Для всех видов управления': ['For all control types', 'Para todos los tipos de control'],
    'Сбросить · все виды управления': ['Reset · all control types', 'Restablecer · todos los controles'],
    'Отмена': ['Cancel', 'Cancelar'],
    'Клавиша изменена для всех видов управления': ['Key changed for all control types', 'Tecla cambiada para todos los controles'],
    'Клавиша возвращена по умолчанию везде': ['Key reset to default everywhere', 'Tecla restablecida por defecto en todos'],
    'Kempston-джойстик': ['Kempston joystick', 'Joystick Kempston'],
    'Зелёная метка на клавише — она уже назначена на другую кнопку (на какую — написано в метке).': [
      'Green border means this key is already bound to another button (shown in the badge).',
      'El borde verde indica que la tecla ya está asignada a otro botón (mostrado en la etiqueta).'
    ],
    'не назначено': ['unbound', 'sin asignar'],
    'Огонь': ['Fire', 'Disparo'],
    'огонь': ['fire', 'disparo'],
    'Турбо': ['Turbo', 'Turbo'],
    'турбо': ['turbo', 'turbo'],
    'Турбо (автоогонь)': ['Turbo (autofire)', 'Turbo (autodisparo)'],
    'Вверх': ['Up', 'Arriba'],
    'Вниз': ['Down', 'Abajo'],
    'Влево': ['Left', 'Izquierda'],
    'Вправо': ['Right', 'Derecha'],
    'Действие': ['Action', 'Acción'],
    'Пробел': ['Space', 'Espacio'],
    'Убрать': ['Remove', 'Quitar'],
    'Убрать клавишу': ['Remove key', 'Quitar tecla'],
    'Тип управления · клавиатура': ['Control type · keyboard', 'Tipo de control · teclado'],
    'Тип управления · геймпад': ['Control type · gamepad', 'Tipo de control · mando'],
    'Тип управления · сетевая игра': ['Control type · netplay', 'Tipo de control · juego en red'],
    'Kempston · сетевой': ['Kempston · netplay', 'Kempston · en red'],
    'Kempston · сеть': ['Kempston · net', 'Kempston · red'],
    'В сетевой игре у обоих игроков Kempston. Игра получит управление в том виде, какое ей нужно.': [
      'In netplay both players use Kempston. The game receives whichever input scheme it expects.',
      'En juego en red ambos jugadores usan Kempston. El juego recibe el tipo de control que necesita.'
    ],
    'Недоступно в сетевой игре': ['Unavailable during netplay', 'No disponible en juego en red'],
    'В сетевой игре это выключено': ['Disabled during netplay', 'Desactivado en juego en red'],
    'В сетевой игре частота процессора не меняется': ['CPU speed cannot be changed during netplay', 'No se puede cambiar la CPU en juego en red'],
    'В сетевой игре темп меняется только в комнате до старта': ['In netplay, speed is set in the room before starting', 'En red, la velocidad solo se cambia en la sala antes de empezar'],
    'Caps Shift и Symbol Shift залипают до следующей клавиши': ['Caps Shift and Symbol Shift latch until the next key', 'Caps Shift y Symbol Shift se mantienen hasta la siguiente tecla'],
    'Убрать (Tab)': ['Hide (Tab)', 'Ocultar (Tab)'],

    // --- Plus ---
    'Играть Plus': ['Play Plus', 'Jugar Plus'],
    'Оригинал': ['Original', 'Original'],
    'Та же игра без улучшений — для сравнения': ['Same game without enhancements — for comparison', 'El mismo juego sin mejoras — para comparar'],
    'Игра остаётся оригинальной программой: Plus выравнивает темп и дорисовывает движение между кадрами игры.': [
      'The game remains the original program: Plus smooths pacing and interpolates motion between frames.',
      'El juego sigue siendo el original: Plus estabiliza el ritmo e interpola el movimiento entre fotogramas.'
    ],

    // --- Тосты и статусы эмулятора ---
    'Состояние загружено': ['State loaded', 'Estado cargado'],
    'Геймпад отключён': ['Gamepad disconnected', 'Mando desconectado'],
    'Полный экран': ['Fullscreen', 'Pantalla completa'],
    'Полный экран · вернуть: Alt+Enter, F11 или кнопка в правом верхнем углу': ['Fullscreen · press Alt+Enter, F11 or the top-right button to exit', 'Pantalla completa · pulsa Alt+Enter, F11 o el botón superior derecho para salir'],
    'Полный экран недоступен в этом окне': ['Fullscreen is not available in this window', 'Pantalla completa no disponible en esta ventana'],
    'Чтобы включился звук, нажмите любую клавишу или щёлкните в окне': ['Press any key or click inside the window to enable sound', 'Pulsa cualquier tecla o haz clic en la ventana para activar el sonido'],
    'Частота процессора сброшена на 3.5 МГц': ['CPU frequency reset to 3.5 MHz', 'Frecuencia de CPU restablecida a 3.5 MHz'],
    'Игра зациклилась — попробуйте перезапустить её (F1)': ['Game froze — try restarting it (F1)', 'El juego se bloqueó — prueba reiniciarlo (F1)'],
    'На диске нет программы для автозапуска — открыт TR-DOS, наберите команду сами': ['No auto-boot program on disk — TR-DOS opened, enter a command manually', 'No hay autoarranque en el disco — TR-DOS abierto, introduce el comando'],
    'Сетевая игра прервана': ['Netplay game ended', 'Partida en red finalizada'],
    'Запустить · Shift+щелчок — вставить без сброса': ['Launch · Shift+click to insert without reset', 'Iniciar · Shift+clic para insertar sin reiniciar'],
    'Щелчок — вставить без сброса · ↻ — запустить со сбросом': ['Click — insert without reset · ↻ — launch with reset', 'Clic — insertar sin reiniciar · ↻ — iniciar con reinicio'],
    'Запустить файл из архива': ['Launch file from archive', 'Iniciar archivo del ZIP'],
    'Запустить со сбросом': ['Launch with reset', 'Iniciar con reinicio'],
    'диск': ['disk', 'disco'],
    'загрузка…': ['loading…', 'cargando…'],
    'без сброса можно сменить только ленту или диск': ['only tape or disk can be swapped without reset', 'solo se puede cambiar cinta o disco sin reiniciar'],
    'диски +3 (.dsk) пока не поддерживаются': ['+3 disks (.dsk) are not supported yet', 'los discos +3 (.dsk) aún no son compatibles'],
    'архивы RAR и 7z не поддерживаются — распакуйте или упакуйте в ZIP': ['RAR and 7z archives are not supported — extract or repack as ZIP', 'archivos RAR y 7z no compatibles — descomprime o usa ZIP'],
    'этот формат диска пока не поддерживается': ['this disk format is not supported yet', 'este formato de disco aún no es compatible'],
    'в архиве нет файлов Спектрума': ['no Spectrum files found in archive', 'no hay archivos de Spectrum en el ZIP'],
    'на диске не найдено ни одного сектора': ['no sectors found on disk', 'no se encontraron sectores en el disco'],
    'на ленте нет данных': ['no data on tape', 'no hay datos en la cinta'],
    'Файлы Спектрума сейчас не связаны с программой.': ['Spectrum files are not associated with this app.', 'Los archivos de Spectrum no están asociados a esta app.'],

    // --- Каталог игр (cat.js) ---
    'Поиск по названию': ['Search by title', 'Buscar por título'],
    'все релизы': ['all releases', 'todas las versiones'],
    'Показывать все издания игры, а не только первое': ['Show all editions of each game, not just the first', 'Mostrar todas las ediciones de cada juego, no solo la primera'],
    'Полный каталог всех релизов (таблица без картинок с кнопками «Запустить» и «Скачать»)': ['Full archive of all releases (text table with Play & Download buttons)', 'Catálogo completo de todas las versiones (tabla sin imágenes con botones Jugar y Descargar)'],
    'В режиме «все релизы» переключение вида списка недоступно': ['View mode switching is disabled in All Releases mode', 'El cambio de vista no está disponible en el modo Todas las versiones'],
    'Загружаю индекс всех релизов…': ['Loading all releases index…', 'Cargando índice de todas las versiones…'],
    'Игра': ['Game', 'Juego'],
    'Фирма / Год': ['Firm / Year', 'Firma / Año'],
    'Версия': ['Version', 'Versión'],
    'Скачать': ['Download', 'Descargar'],
    'Закрыть каталог (Esc)': ['Close catalog (Esc)', 'Cerrar catálogo (Esc)'],
    'Переводы': ['Translations', 'Traducciones'],
    'Русские': ['Russian', 'Rusos'],
    'Ремиксы': ['Remixes', 'Remixes'],
    'Демо': ['Demos', 'Demos'],
    'Плитки': ['Tiles', 'Mosaico'],
    'Список со значками': ['List with icons', 'Lista con iconos'],
    'Блоки в четыре столбца': ['Four-column grid', 'Cuadrícula en 4 columnas'],
    'Список названий': ['Title list', 'Lista de títulos'],
    'Запустить': ['Launch', 'Iniciar'],
    'В каталоге пока нет игр.': ['No games in the catalog yet.', 'Aún no hay juegos en el catálogo.'],
    'Читаю список разделов…': ['Loading sections…', 'Cargando secciones…'],
    'Читаю список игр…': ['Loading game list…', 'Cargando lista de juegos…'],
    'раздел пока пустой': ['section is empty', 'sección vacía'],
    'каталог работает только в самой программе': ['catalog works only inside the desktop app', 'el catálogo solo funciona en la app de escritorio'],
    'не получилось связаться с программой': ['could not connect to the app backend', 'no se pudo conectar con la aplicación'],
    'не получилось скачать игру': ['failed to download the game', 'no se pudo descargar el juego'],
    'нет связи': ['no connection', 'sin conexión'],
    'кэш картинок': ['thumbnail cache', 'caché de imágenes'],
    'Кэш включён: картинки сохраняются рядом с программой и докачиваются в фоне': ['Cache enabled: thumbnails are saved locally and prefetched in background', 'Caché activado: las imágenes se guardan localmente en segundo plano'],
    'Кэш выключен: картинки хранятся до выхода из программы': ['Cache disabled: thumbnails are kept until exit', 'Caché desactivado: las imágenes se borran al salir'],
    'Сохранять картинки (и скачанные игры) в папку data рядом с программой — каталог будет открываться сразу. Включено — все картинки тихо докачиваются в фоне.': [
      'Save thumbnails and downloaded games in a local data folder so the catalog opens instantly.',
      'Guardar imágenes y juegos descargados en una carpeta data local para abrir el catálogo al instante.'
    ],

    // --- Игра по сети (net.js) ---
    'Имя': ['Name', 'Nombre'],
    'Ваше имя в сетевой игре': ['Your nickname in netplay', 'Tu apodo en juego en red'],
    'Имя можно сменить, выйдя из комнаты': ['Leave the room to change your nickname', 'Sal de la sala para cambiar tu nombre'],
    'Игра для сети': ['Netplay game', 'Juego en red'],
    'Поиск игры…': ['Search game…', 'Buscar juego…'],
    'Очистить поиск': ['Clear search', 'Limpiar búsqueda'],
    'Фильтр игр по букве': ['Filter games by letter', 'Filtrar juegos por letra'],
    'Улучшенные версии вдвоём: без тормозов и плавно': ['Enhanced 2-player versions: smooth & lag-free', 'Versiones mejoradas para 2: suaves y sin tirones'],
    'Ничего не найдено': ['Nothing found', 'No se encontró nada'],
    'Создать комнату': ['Create room', 'Crear sala'],
    'Создать без пароля': ['Create without password', 'Crear sin contraseña'],
    'Создать с паролем': ['Create with password', 'Crear con contraseña'],
    'Открытые комнаты': ['Open rooms', 'Salas abiertas'],
    'Комнаты на сервере хоста': ['Rooms on host server', 'Salas en el servidor del anfitrión'],
    'Обновить': ['Refresh', 'Actualizar'],
    'Пока никто не играет — список обновляется сам.': ['No one is playing yet — list updates automatically.', 'Nadie está jugando aún — la lista se actualiza sola.'],
    'Ищу комнаты…': ['Searching for rooms…', 'Buscando salas…'],
    'Хост ещё не создал комнату — список обновляется сам.': ['Host has not created a room yet — list updates automatically.', 'El anfitrión aún no creó sala — la lista se actualiza sola.'],
    'Введите адрес хоста и нажмите «Подключиться».': ['Enter the host address and click "Connect".', 'Introduce la dirección del anfitrión y pulsa «Conectar».'],
    'СПОСОБ СВЯЗИ': ['CONNECTION MODE', 'MODO DE CONEXIÓN'],
    'Способ связи можно сменить, только выйдя из комнаты': ['Leave the room to change connection mode', 'Sal de la sala para cambiar el modo de conexión'],
    'напрямую': ['direct', 'directo'],
    'через сервер': ['via server', 'por servidor'],
    'по IP': ['by IP', 'por IP'],
    'По IP': ['By IP', 'Por IP'],
    'онлайн': ['online', 'en línea'],
    'не в сети': ['offline', 'sin conexión'],
    'подключается…': ['connecting…', 'conectando…'],
    'переподключение…': ['reconnecting…', 'reconectando…'],
    'отключено': ['disconnected', 'desconectado'],
    'Отключено': ['Disconnected', 'Desconectado'],
    'Игроки': ['Players', 'Jugadores'],
    'Игроки · до трёх': ['Players · up to 3', 'Jugadores · hasta 3'],
    'Хост': ['Host', 'Anfitrión'],
    'хост': ['host', 'anfitrión'],
    'Игрок': ['Player', 'Jugador'],
    'Игрок 1': ['Player 1', 'Jugador 1'],
    'Игрок 2': ['Player 2', 'Jugador 2'],
    'Третий игрок': ['Player 3', 'Jugador 3'],
    'Второй игрок': ['Player 2', 'Jugador 2'],
    'Вы': ['You', 'Tú'],
    'свободно — ждём второго игрока': ['open — waiting for player 2', 'libre — esperando al jugador 2'],
    'свободно — третий игрок (можно начать и без него)': ['open — player 3 (optional)', 'libre — jugador 3 (opcional)'],
    'Управление · у обоих Kempston': ['Controls · Kempston for both', 'Controles · Kempston para ambos'],
    'Управление · у всех Kempston': ['Controls · Kempston for all', 'Controles · Kempston para todos'],
    'у обоих Kempston': ['both use Kempston', 'ambos usan Kempston'],
    'НАЧАТЬ ИГРУ': ['START GAME', 'INICIAR JUEGO'],
    'НАЧАТЬ': ['START', 'INICIAR'],
    'ПРОДОЛЖИТЬ': ['RESUME', 'CONTINUAR'],
    'Рестарт': ['Restart', 'Reiniciar'],
    'Начать игру (Enter)': ['Start game (Enter)', 'Iniciar juego (Enter)'],
    'Только хост может запустить игру': ['Only the host can start the game', 'Solo el anfitrión puede iniciar el juego'],
    'Игру начинает хост': ['Host starts the game', 'El anfitrión inicia la partida'],
    'Ждём второго игрока': ['Waiting for player 2', 'Esperando al jugador 2'],
    'Ждём второго игрока — кнопка загорится, когда он войдёт.': ['Waiting for player 2 — button lights up when they join.', 'Esperando al jugador 2 — el botón se activará al entrar.'],
    'Ждём второго игрока — как только он вернётся, игра начнётся заново.': ['Waiting for player 2 — the game will restart when they return.', 'Esperando al jugador 2 — el juego se reiniciará al volver.'],
    'Ждём ответа второго игрока…': ['Waiting for player 2 to respond…', 'Esperando respuesta del jugador 2…'],
    'Ждём ответа остальных игроков…': ['Waiting for other players…', 'Esperando a los demás jugadores…'],
    'Задержка ввода подберётся сама, когда второй игрок подключится.': ['Input delay adjusts automatically once player 2 joins.', 'El retardo de entrada se ajustará al unirse el jugador 2.'],
    'Соединяюсь напрямую — кнопка загорится, когда соединение откроется.': ['Connecting directly — button lights up once connected.', 'Conectando directamente — el botón se activará al conectar.'],
    'Игра загружена и стоит на первом кадре. Начнётся, когда хост нажмёт «Начать игру».': ['Game is loaded on frame 1. Starts when the host clicks "Start game".', 'Juego cargado en el primer fotograma. Empezará cuando el anfitrión pulse «Iniciar juego».'],
    'Частота ЦП для обоих': ['CPU speed for both', 'CPU para ambos'],
    'Частота ЦП для всех': ['CPU speed for all', 'CPU para todos'],
    'Частота ЦП (выбирает хост)': ['CPU speed (chosen by host)', 'CPU (elegida por el anfitrión)'],
    'Темп Plus для обоих': ['Plus tempo for both', 'Ritmo Plus para ambos'],
    'Темп Plus (выбирает хост)': ['Plus tempo (chosen by host)', 'Ritmo Plus (elegido por el anfitrión)'],
    'Бесконечные жизни': ['Infinite lives', 'Vidas infinitas'],
    'Мышка': ['Mouse', 'Ratón'],
    'Мышь': ['Mouse', 'Ratón'],
    'Управление обычной мышью ПК (ЛКМ и ПКМ). Esc — пауза и возврат курсора.': [
      'Control with a standard PC mouse (LMB & RMB). Esc pauses and releases the cursor.',
      'Control con ratón estándar de PC (clic izq. y der.). Esc pausa y libera el cursor.'
    ],
    'Мышка включена: нажмите на экран игры · Esc — пауза и курсор': [
      'Mouse enabled: click the game screen · Esc — pause & cursor',
      'Ratón activado: haz clic en la pantalla · Esc — pausa y cursor'
    ],
    'Kempston Mouse активна: нажмите на экран для захвата мыши · Esc — вернуть курсор': [
      'Kempston Mouse active: click the game screen to capture · Esc — release cursor',
      'Kempston Mouse activo: haz clic en la pantalla para capturar · Esc — liberar cursor'
    ],
    'Kempston Mouse выключена': ['Kempston Mouse disabled', 'Kempston Mouse desactivado'],
    'Захват мыши ПК для игр с поддержкой Kempston Mouse (включается автоматически при опросе игрой)': [
      'Capture PC mouse for Kempston Mouse games (auto-enables when polled by a game)',
      'Capturar ratón de PC para juegos con Kempston Mouse (se activa automáticamente)'
    ],
    'пауза · нажмите на экран игры, чтобы вернуть мышь': [
      'paused · click the game screen to recapture mouse',
      'pausa · haz clic en el juego para recuperar el ratón'
    ],
    'Бесконечные жизни: вкл': ['Infinite lives: on', 'Vidas infinitas: sí'],
    'Бесконечные жизни: выкл': ['Infinite lives: off', 'Vidas infinitas: no'],
    'Бесконечные жизни для обоих игроков. Включается до старта.': ['Infinite lives for both players. Set before starting.', 'Vidas infinitas para ambos jugadores. Se activa antes de empezar.'],
    'Хост включил бесконечные жизни': ['Host enabled infinite lives', 'El anfitrión activó vidas infinitas'],
    'Хост выключил бесконечные жизни': ['Host disabled infinite lives', 'El anfitrión desactivó vidas infinitas'],
    'Вы включили бесконечные жизни': ['You enabled infinite lives', 'Has activado vidas infinitas'],
    'Вы выключили бесконечные жизни': ['You disabled infinite lives', 'Has desactivado vidas infinitas'],
    'Без музыки': ['No music', 'Sin música'],
    'Музыка: выкл': ['Music: off', 'Música: no'],
    'Музыка: вкл': ['Music: on', 'Música: sí'],
    'Выключить фоновую музыку, оставив все звуки игры': ['Disable background music while keeping all game sound effects', 'Desactivar la música de fondo manteniendo todos los efectos de sonido'],
    'Выключить фоновую музыку для обоих игроков, оставив все звуки игры.': ['Disable background music for both players while keeping all game sound effects.', 'Desactivar la música de fondo para ambos jugadores manteniendo los efectos de sonido.'],
    'Хост выключил музыку': ['Host muted music', 'El anfitrión desactivó la música'],
    'Хост включил музыку': ['Host enabled music', 'El anfitrión activó la música'],
    'Вы выключили музыку': ['You muted music', 'Has desactivado la música'],
    'Вы включили музыку': ['You enabled music', 'Has activado la música'],
    'От 3.5 до 7 МГц, шаг 0.175 МГц. У второго игрока частота подтянется сама. Не все игры выдерживают разгон.': [
      '3.5 to 7 MHz, step 0.175 MHz. Syncs automatically to player 2. Not all games support overclocking.',
      'De 3.5 a 7 MHz, paso 0.175 MHz. Se sincroniza con el jugador 2. No todos los juegos soportan overclock.'
    ],
    'От −30% до +30% от базового темпа. Двойной щелчок — 0%. В процессе игры не меняется.': [
      '−30% to +30% of base speed. Double-click for 0%. Fixed during the match.',
      'De −30% a +30% de la velocidad base. Doble clic para 0%. No cambia durante la partida.'
    ],
    'Чат': ['Chat', 'Chat'],
    'Сообщение… Enter — отправить': ['Message… Enter to send', 'Mensaje… Enter para enviar'],
    'Отправить (Enter)': ['Send (Enter)', 'Enviar (Enter)'],
    'Показывать системные сообщения: вход и выход игроков, пауза, рестарт': ['Show system messages: joins, leaves, pause, restart', 'Mostrar mensajes del sistema: entradas, salidas, pausa, reinicio'],
    'Выйти': ['Leave', 'Salir'],
    'выйти': ['leave', 'salir'],
    'пауза': ['pause', 'pausa'],
    'продолжить': ['resume', 'continuar'],
    'Назад': ['Back', 'Atrás'],
    'Войти': ['Join', 'Entrar'],
    'Прервать': ['Leave', 'Salir'],
    'Прервать игру': ['End game', 'Terminar partida'],
    'Вы точно хотите прервать сетевую игру?': ['Leave the netplay game?', '¿Seguro que quieres salir de la partida en red?'],
    'Второй игрок тоже выйдет из игры. Вы вернётесь к списку сетевых игр.': ['Player 2 will also leave. You will return to the netplay game list.', 'El jugador 2 también saldrá. Volverás a la lista de juegos en red.'],
    'Выйти в меню с играми?': ['Return to the game list?', '¿Volver a la lista de juegos?'],
    'Выйти из игры по сети?': ['Leave netplay?', '¿Salir del juego en red?'],
    'Вы вернётесь в главное меню.': ['You will return to the main screen.', 'Volverás a la pantalla principal.'],
    'Выйти из сетевой игры': ['Leave netplay game', 'Salir del juego en red'],
    'Поставить игру на паузу у обоих (Esc)': ['Pause game for both players (Esc)', 'Pausar partida para ambos (Esc)'],
    'Продолжить игру (Esc)': ['Resume game (Esc)', 'Continuar partida (Esc)'],
    'или Esc': ['or Esc', 'o Esc'],
    'или Enter': ['or Enter', 'o Enter'],
    'Напрямую (WebRTC), Photon отключён': ['Direct (WebRTC), Photon disconnected', 'Directo (WebRTC), Photon desconectado'],
    'Напрямую (WebRTC), Epic отключён': ['Direct (WebRTC), Epic disconnected', 'Directo (WebRTC), Epic desconectado'],
    'Напрямую (WebRTC): нет ответа от второго': ['Direct (WebRTC): no response from player 2', 'Directo (WebRTC): sin respuesta del jugador 2'],
    'Начать игру заново — второй игрок должен согласиться': ['Restart game — player 2 must agree', 'Reiniciar juego — el jugador 2 debe aceptar'],
    'Да, заново': ['Yes, restart', 'Sí, reiniciar'],
    'Нет': ['No', 'No'],
    'Пароль комнаты': ['Room password', 'Contraseña de la sala'],
    'Комната с паролем': ['Password-protected room', 'Sala con contraseña'],
    'пароль, если нужен': ['password (optional)', 'contraseña (opcional)'],
    'Пароль не подошёл.': ['Wrong password.', 'Contraseña incorrecta.'],
    'Я хост — открыть игру': ['I am host — open game', 'Soy anfitrión — abrir juego'],
    'Ввести IP-адрес': ['Enter IP address', 'Introducir dirección IP'],
    'Подключиться': ['Connect', 'Conectar'],
    'Остановить': ['Stop', 'Detener'],
    'Скопировать': ['Copy', 'Copiar'],
    'Скопировано в буфер обмена': ['Copied to clipboard', 'Copiado al portapapeles'],
    'Подключение по IP': ['Direct IP connection', 'Conexión por IP'],
    'IP-адрес хоста, например 93.184.216.34': ['Host IP address, e.g. 93.184.216.34', 'IP del anfitrión, ej. 93.184.216.34'],
    'Подключиться к другу, который открыл игру как хост': ['Connect to a friend hosting a game', 'Conectar con un amigo que aloja la partida'],
    'Остановить сервер и закрыть порт': ['Stop server and close port', 'Detener servidor y cerrar puerto'],
    'Запускаю сервер…': ['Starting server…', 'Iniciando servidor…'],
    'Открываю порт на роутере…': ['Opening router port…', 'Abriendo puerto en el router…'],
    'Подключаюсь к своему серверу…': ['Connecting to local server…', 'Conectando al servidor local…'],
    'Подключаюсь к хосту…': ['Connecting to host…', 'Conectando al anfitrión…'],
    'Соединяюсь с сервером…': ['Connecting to server…', 'Conectando al servidor…'],
    'Соединяюсь…': ['Connecting…', 'Conectando…'],
    'Перезапускаю…': ['Restarting…', 'Reiniciando…'],
    'Перезахожу…': ['Rejoining…', 'Volviendo a entrar…'],
    'Перезайти заново': ['Rejoin from scratch', 'Volver a entrar'],
    'ВЕРНУТЬСЯ В ИГРУ': ['RETURN TO GAME', 'VOLVER AL JUEGO'],
    'Связь: напрямую — как только второй игрок войдёт': ['Connection: direct — once player 2 joins', 'Conexión: directa — al entrar el jugador 2'],
    'Связь: напрямую, WebRTC': ['Connection: direct (WebRTC)', 'Conexión: directa (WebRTC)'],
    'Связь: напрямую, WebRTC — нет ответа от второго игрока…': ['Connection: direct (WebRTC) — waiting for player 2…', 'Conexión: directa (WebRTC) — esperando al jugador 2…'],
    'Связь: через сервер Photon': ['Connection: via Photon server', 'Conexión: por servidor Photon'],
    'Связь: через сервер Photon — игра на троих идёт через сервер': ['Connection: via Photon server (3-player uses server)', 'Conexión: por servidor Photon (3 jugadores usa servidor)'],
    'Связь: по IP, через сервер хоста': ['Connection: by IP via host server', 'Conexión: por IP vía servidor del anfitrión'],
    'Связь: напрямую, Epic P2P': ['Connection: direct (Epic P2P)', 'Conexión: directa (Epic P2P)'],
    'Связь: напрямую, Epic P2P (игра на троих)': ['Connection: direct (Epic P2P, 3 players)', 'Conexión: directa (Epic P2P, 3 jugadores)'],
    'Связь: через ретранслятор Epic': ['Connection: via Epic relay', 'Conexión: por repetidor Epic'],
    'Связь: через ретранслятор Epic (игра на троих)': ['Connection: via Epic relay (3 players)', 'Conexión: por repetidor Epic (3 jugadores)'],
    'Связь: через Epic Online Services — игра на троих': ['Connection: via Epic Online Services (3 players)', 'Conexión: vía Epic Online Services (3 jugadores)'],
    'Связь: Epic Online Services — соединяюсь…': ['Connection: Epic Online Services — connecting…', 'Conexión: Epic Online Services — conectando…'],
    'Связь: Epic Online Services — ждём второго игрока': ['Connection: Epic Online Services — waiting for player 2', 'Conexión: Epic Online Services — esperando al jugador 2'],
    'Напрямую (Epic P2P)': ['Direct (Epic P2P)', 'Directo (Epic P2P)'],
    'Напрямую (Epic P2P · игра на троих)': ['Direct (Epic P2P · 3 players)', 'Directo (Epic P2P · 3 jugadores)'],
    'Через Epic Online Services (игра на троих)': ['Via Epic Online Services (3 players)', 'Por Epic Online Services (3 jugadores)'],
    'Через ретранслятор Epic': ['Via Epic relay', 'Por repetidor Epic'],
    'P2P / ретранслятор': ['P2P / relay', 'P2P / repetidor'],
    'Epic · P2P / ретранслятор': ['Epic · P2P / relay', 'Epic · P2P / repetidor'],
    'Прямое соединение с минимальным пингом (знакомство через Photon, запас — Epic). Если напрямую не выйдет — выберите Epic.': [
      'Direct peer-to-peer with lowest ping (paired via Photon, Epic backup). If direct fails, pick Epic.',
      'Conexión directa con ping mínimo (emparejado vía Photon, respaldo Epic). Si falla, elige Epic.'
    ],
    'Photon недоступен — знакомлю WebRTC через Epic…': [
      'Photon unavailable — pairing WebRTC via Epic…',
      'Photon no disponible — emparejando WebRTC vía Epic…'
    ],
    'Прямое соединение с минимальным пингом (знакомство через Photon). Если напрямую не выйдет — выберите Epic.': [
      'Direct peer-to-peer with lowest ping (paired via Photon). If direct fails, pick Epic.',
      'Conexión directa con ping mínimo (emparejado vía Photon). Si falla, elige Epic.'
    ],
    'ИДЁТ СОЕДИНЕНИЕ…': ['CONNECTING…', 'CONECTANDO…'],
    'Идёт соединение…': ['Connecting…', 'Conectando…'],
    'Ждём второго игрока — кнопка загорится, когда соединение установится.': [
      'Waiting for player 2 — the button will activate once connected.',
      'Esperando al jugador 2 — el botón se activará al establecer conexión.'
    ],
    'Идёт установка прямого соединения (WebRTC) — кнопка загорится, когда канал откроется.': [
      'Establishing direct connection (WebRTC) — the button will activate once open.',
      'Estableciendo conexión directa (WebRTC) — el botón se activará al abrirse.'
    ],
    'Идёт установка соединения через Epic — кнопка загорится, когда связь установится.': [
      'Establishing Epic connection — the button will activate once connected.',
      'Estableciendo conexión por Epic — el botón se activará al conectar.'
    ],
    'Идёт проверка соединения со вторым игроком — кнопка станет активной, когда связь установится.': [
      'Verifying connection with player 2 — the button will activate once ready.',
      'Comprobando conexión con el jugador 2 — el botón se activará al estar listo.'
    ],
    'Задержка ввода': ['Input delay', 'Retardo de entrada'],
    'Задержка ввода (выбирает хост)': ['Input delay (set by host)', 'Retardo de entrada (anfitrión)'],
    'Задержка ввода подберётся сама (Авто), когда второй игрок подключится.': [
      'Input delay will be set automatically (Auto) once player 2 connects.',
      'El retardo de entrada se ajustará automáticamente (Auto) cuando se conecte el jugador 2.'
    ],
    '0 — Авто (подбирается по пингу). 1–8 кадров (20–160 мс) — вручную для обоих игроков. Двойной щелчок — Авто.': [
      '0 — Auto (adjusted by ping). 1–8 frames (20–160 ms) — manual for both players. Double-click for Auto.',
      '0 — Auto (según el ping). 1–8 fotogramas (20–160 ms) — manual para ambos. Doble clic para Auto.'
    ],
    'Подключаюсь к серверу Photon…': ['Connecting to Photon server…', 'Conectando al servidor Photon…'],
    'Соединяюсь с Photon (знакомство WebRTC)…': ['Connecting to Photon (WebRTC pairing)…', 'Conectando a Photon (emparejando WebRTC)…'],
    'Соединяюсь с сервером Photon…': ['Connecting to Photon server…', 'Conectando al servidor Photon…'],
    'Скрыть': ['Dismiss', 'Ocultar'],
    'Прямое соединение с минимальным пингом; если напрямую не выйдет — автоматически переходит на Epic.': [
      'Direct peer-to-peer with lowest ping; automatically falls back to Epic if direct connection fails.',
      'Conexión directa con ping mínimo; si falla, cambia automáticamente a Epic.'
    ],
    'Напрямую (WebRTC) не получилось — автоматически перешли на Epic': [
      'Direct (WebRTC) failed — automatically switched to Epic',
      'Conexión directa (WebRTC) falló — cambio automático a Epic'
    ],
    'Напрямую не вышло — игра идёт через Epic': [
      'Direct failed — playing via Epic',
      'Directo falló — jugando vía Epic'
    ],
    'Связь: напрямую, Epic P2P (перешли после WebRTC)': ['Connection: direct Epic P2P (fallback from WebRTC)', 'Conexión: Epic P2P directo (tras WebRTC)'],
    'Связь: через ретранслятор Epic (перешли после WebRTC)': ['Connection: via Epic relay (fallback from WebRTC)', 'Conexión: por repetidor Epic (tras WebRTC)'],
    'Связь: Epic Online Services (перешли после WebRTC)': ['Connection: Epic Online Services (fallback from WebRTC)', 'Conexión: Epic Online Services (tras WebRTC)'],
    'Напрямую (Epic P2P · запас после WebRTC)': ['Direct (Epic P2P · WebRTC fallback)', 'Directo (Epic P2P · respaldo WebRTC)'],
    'Через ретранслятор Epic (запас после WebRTC)': ['Via Epic relay (WebRTC fallback)', 'Por repetidor Epic (respaldo WebRTC)'],
    'Прямое соединение между игроками (знакомство через Epic, запас — Photon). Минимальный пинг.': [
      'Direct peer-to-peer connection (paired via Epic, Photon fallback). Lowest ping.',
      'Conexión directa entre jugadores (vía Epic, respaldo Photon). Ping mínimo.'
    ],
    'Всё идёт через европейский сервер. Запасной вариант, если напрямую и через Epic не выходит.': [
      'Everything goes through the European server. Fallback when direct and Epic do not work.',
      'Todo pasa por el servidor europeo. Opción de respaldo si directo y Epic no funcionan.'
    ],
    'Прямое соединение между игроками. Минимальный пинг, но может не сработать из-за настроек сети.': [
      'Direct peer-to-peer connection. Lowest ping, though some network setups may block it.',
      'Conexión directa entre jugadores. Ping mínimo, aunque algunas redes pueden bloquearla.'
    ],
    'Всё идёт через европейский сервер. Стабильный вариант, если напрямую подключиться не выходит.': [
      'Everything goes through the European server. Reliable fallback when direct connection fails.',
      'Todo pasa por el servidor europeo. Opción estable si no funciona la conexión directa.'
    ],
    'Подключение по IP-адресу хоста. Нужны «белый» IP и открытый порт.': [
      'Connect directly to the host IP address. Requires a public IP and open port.',
      'Conexión a la IP del anfitrión. Requiere IP pública y puerto abierto.'
    ],
    'Скоро появится.': ['Coming soon.', 'Próximamente.'],
    'Прямая связь, а при проблемах — запасной сервер Epic. Аккаунт не нужен.': [
      'Direct P2P with automatic Epic relay fallback. No Epic account needed.',
      'Conexión directa con repetidor automático de Epic. No requiere cuenta de Epic.'
    ],
    'Photon занят — знакомлю WebRTC через Epic…': ['Photon busy — pairing WebRTC via Epic…', 'Photon ocupado — conectando WebRTC vía Epic…'],
    'Знакомлю WebRTC через Epic…': ['Pairing WebRTC via Epic…', 'Conectando WebRTC vía Epic…'],
    'Связь: напрямую, WebRTC (знакомство через Epic)…': ['Connection: direct WebRTC (paired via Epic)…', 'Conexión: WebRTC directo (vía Epic)…'],
    'Связь: напрямую, WebRTC (знакомство через Epic) — ждём второго игрока': ['Connection: direct WebRTC (via Epic) — waiting for player 2', 'Conexión: WebRTC directo (vía Epic) — esperando al jugador 2'],
    'Очистить': ['Clear', 'Limpiar'],
    'Очистить все сообщения чата': ['Clear all chat messages', 'Borrar todos los mensajes del chat'],
    'Общий чат… Enter — отправить': ['Global chat… Enter to send', 'Chat global… Enter para enviar'],
    'Оффлайн': ['Offline', 'Desconectado'],
    'Онлайн': ['Online', 'En línea'],
    'Подключение…': ['Connecting…', 'Conectando…'],
    'Включить общий чат и видимость игроков': ['Enable global chat and player visibility', 'Activar chat global y visibilidad de jugadores'],
    'Отключить общий чат (Оффлайн)': ['Disable global chat (Offline)', 'Desactivar chat global (Desconectado)'],
    'Чат отключён (Оффлайн)': ['Chat disabled (Offline)', 'Chat desactivado (Desconectado)'],
    'Вы видите игры и комнаты, но чат и статусы скрыты. Нажмите «Оффлайн» выше, чтобы вернуться.': [
      'You can still see games and rooms, while chat and statuses are hidden. Click "Offline" above to return.',
      'Sigues viendo juegos y salas, pero el chat y los estados están ocultos. Pulsa «Desconectado» arriba para volver.'
    ],
    'Общий чат недоступен': ['Global chat unavailable', 'Chat global no disponible'],
    'Доступен в приложении SpectraLumenZX.exe': ['Available in the SpectraLumenZX.exe desktop app', 'Disponible en la aplicación SpectraLumenZX.exe'],
    'Играют сейчас': ['Playing now', 'Jugando ahora'],
    'Ждут в комнате': ['Waiting in room', 'Esperando en sala'],
    'В сети': ['Online', 'En línea'],
    'Все игроки сейчас в играх': ['All players are currently in games', 'Todos los jugadores están jugando'],
    'Цвет ника': ['Nickname color', 'Color del apodo'],
    'Выбрать цвет ника в чате': ['Choose chat nickname color', 'Elegir color del apodo en el chat'],
    'Epic Online Services: комнаты и прямое соединение с запасным ретранслятором Epic (аккаунт Epic не нужен).': [
      'Epic Online Services: lobbies and direct P2P with automatic Epic relay fallback (no Epic account needed).',
      'Epic Online Services: salas y P2P directo con repetidor automático de Epic (sin cuenta de Epic).'
    ],
    'Epic работает только в окне программы (SpectraLumenZX.exe или ZX.cmd).': [
      'Epic works only in the desktop app (SpectraLumenZX.exe or ZX.cmd).',
      'Epic solo funciona en la app de escritorio (SpectraLumenZX.exe o ZX.cmd).'
    ],
    'Подключаюсь к Epic Online Services…': ['Connecting to Epic Online Services…', 'Conectando a Epic Online Services…'],
    'Не получилось соединиться с Epic Online Services.': ['Could not connect to Epic Online Services.', 'No se pudo conectar a Epic Online Services.'],
    'Не удалось запустить Epic Online Services.': ['Could not start Epic Online Services.', 'No se pudo iniciar Epic Online Services.'],
    'Нельзя войти в свою комнату Epic с того же ПК': ['Cannot join your own Epic room from the same PC', 'No puedes unirte a tu propia sala Epic desde el mismo PC'],
    'Связь: соединяюсь напрямую…': ['Connection: connecting directly…', 'Conexión: conectando directamente…'],
    'Связь: WebRTC в этом окне недоступен — выберите Epic, Photon или По IP': ['Connection: WebRTC unavailable here — pick Epic, Photon or By IP', 'Conexión: WebRTC no disponible — elige Epic, Photon o Por IP'],
    'Связь: WebRTC в этом окне недоступен — выберите Photon или По IP': ['Connection: WebRTC unavailable here — pick Photon or By IP', 'Conexión: WebRTC no disponible — elige Photon o Por IP'],
    'Через сервер Photon': ['Via Photon server', 'Por servidor Photon'],
    'Через сервер Photon (игра на троих)': ['Via Photon server (3 players)', 'Por servidor Photon (3 jugadores)'],
    'По IP: через сервер хоста': ['By IP: via host server', 'Por IP: vía servidor del anfitrión'],
    'Всё через сервер Photon (Европа), как было раньше.': ['Everything goes through the Photon server (Europe).', 'Todo pasa por el servidor Photon (Europa).'],
    'Сервер Photon только знакомит игроков и отключается, игра идёт напрямую. Не соединились напрямую — игры не будет (тогда Photon или По IP).': [
      'Photon only pairs players and disconnects; gameplay runs peer-to-peer. If direct fails, use Photon or By IP.',
      'Photon solo conecta a los jugadores y se desconecta; el juego va directo P2P. Si falla, usa Photon o Por IP.'
    ],
    'Хост открывает игру у себя, гость вводит его IP-адрес. Нужен «белый» IP и открытый порт.': [
      'Host runs the server locally; guest enters host IP. Requires a public IP and open port.',
      'El anfitrión abre el servidor local y el invitado introduce su IP. Requiere IP pública y puerto abierto.'
    ],
    'Хостом можно быть только в окне программы (ZX.cmd или exe)': ['Hosting works only in the desktop app (ZX.cmd or exe)', 'Solo se puede alojar desde la app de escritorio (ZX.cmd o exe)'],
    'Хостом можно быть только в окне программы (ZX.cmd или exe). Подключиться к хосту можно и отсюда.': ['Hosting works only in the desktop app. You can still join a host from here.', 'Solo se puede alojar desde la app de escritorio. Desde aquí sí puedes unirte.'],
    'Игра началась': ['Game started', 'Partida iniciada'],
    'Игра началась заново': ['Game restarted', 'Partida reiniciada'],
    'Игра перезапущена': ['Game restarted', 'Juego reiniciado'],
    'Игра окончена — нажмите «НАЧАТЬ»': ['Game over — click "START"', 'Partida terminada — pulsa «INICIAR»'],
    'Игра окончена — хост начнёт заново': ['Game over — host will restart', 'Partida terminada — el anfitrión reiniciará'],
    'Вы поставили игру на паузу': ['You paused the game', 'Has pausado la partida'],
    'Вы продолжили игру': ['You resumed the game', 'Has reanudado la partida'],
    'Вы предложили начать игру заново': ['You proposed a restart', 'Has propuesto reiniciar'],
    'Вы согласились начать заново': ['You agreed to restart', 'Has aceptado reiniciar'],
    'Вы отказались начинать заново': ['You declined to restart', 'Has rechazado reiniciar'],
    'Второй игрок вышел': ['Player 2 left', 'El jugador 2 salió'],
    'Второй игрок вышел.': ['Player 2 left.', 'El jugador 2 salió.'],
    'Второй игрок потерял связь': ['Player 2 lost connection', 'El jugador 2 perdió la conexión'],
    'Второй игрок согласился — начинаем заново': ['Player 2 agreed — restarting', 'El jugador 2 aceptó — reiniciando'],
    'Второй игрок отказался начинать заново': ['Player 2 declined to restart', 'El jugador 2 rechazó reiniciar'],
    'Второй игрок перезапустил игру': ['Player 2 restarted the game', 'El jugador 2 reinició la partida'],
    'Хост вышел из игры': ['Host left the game', 'El anfitrión salió de la partida'],
    'Хост вышел из игры.': ['Host left the game.', 'El anfitrión salió de la partida.'],
    'Игрок вышел из комнаты': ['Player left the room', 'Un jugador salió de la sala'],
    'Связь восстановлена': ['Connection restored', 'Conexión restablecida'],
    'Связь с сервером потеряна': ['Lost connection to server', 'Conexión con el servidor perdida'],
    'Сетевая игра прервана: второй игрок вышел': ['Netplay ended: player 2 left', 'Partida terminada: el jugador 2 salió'],
    'Сетевая игра прервана: прямое соединение со вторым игроком потеряно': ['Netplay ended: direct connection lost', 'Partida terminada: conexión directa perdida'],
    'Сетевая игра прервана: связь разорвана': ['Netplay ended: connection lost', 'Partida terminada: conexión perdida'],
    'Машины разошлись, выравниваю…': ['Desync detected, resyncing…', 'Desincronización detectada, resincronizando…'],
    'Выровнялись, продолжаем.': ['Resynced, continuing.', 'Resincronizado, continuando.'],
    'Не удалось выровнять состояние.': ['Failed to resync state.', 'No se pudo resincronizar.'],
    'Пытаюсь вернуться в игру сам…': ['Trying to reconnect…', 'Intentando reconectar…'],
    'Вернуться само не получилось': ['Automatic reconnect failed', 'La reconexión automática falló'],
    'Геймпад: крестовина или стик — движение, A — огонь.': ['Gamepad: D-pad or stick — move, A — fire.', 'Mando: cruceta o stick — mover, A — disparo.'],
    'Можно начать вдвоём — третьей машиной поедет компьютер. Или подождите третьего игрока.': [
      'You can start with 2 players (CPU drives car 3), or wait for a 3rd player.',
      'Podéis empezar 2 (la CPU conduce el 3.º) o esperar a un 3.er jugador.'
    ],
    'В комнате трое — гонка без компьютера.': ['3 players in room — full human race.', '3 jugadores en sala — carrera sin CPU.'],
    'В этой комнате уже идёт гонка или нет мест — зайдите, когда она закончится.': ['This room is full or already racing — try again after it finishes.', 'La sala está llena o en carrera — inténtalo al terminar.'],
    'Игра не найдена — комната уже закрыта.': ['Game not found — room is closed.', 'Juego no encontrado — la sala ya cerró.'],
    'Не получилось соединиться с сервером Photon.': ['Could not connect to Photon server.', 'No se pudo conectar al servidor Photon.'],
    'Не получилось соединиться с сервером хоста.': ['Could not connect to host server.', 'No se pudo conectar al servidor del anfitrión.'],
    'Сетевой модуль не загрузился.': ['Netplay module failed to load.', 'No se cargó el módulo de red.'],
    'Будет позже': ['Coming later', 'Más adelante'],
    'позже': ['later', 'más tarde'],
    'меряю…': ['measuring…', 'midiendo…'],
    'мс': ['ms', 'ms'],
    'МГц': ['MHz', 'MHz'],
    'КБ': ['KB', 'KB'],
    'МБ': ['MB', 'MB'],
    'или': ['or', 'o'],
    'свой сервер': ['own server', 'servidor propio'],
    'Подключение': ['Connection', 'Conexión'],
    'Адрес для друга': ['Address for friend', 'Dirección para amigo'],
    'Адрес для друга:': ['Address for friend:', 'Dirección para amigo:'],
    'Локальная сеть, Radmin VPN, ZeroTier:': ['LAN, Radmin VPN, ZeroTier:', 'Red local, Radmin VPN, ZeroTier:'],
    'Выберите: «Я хост» или «Ввести IP-адрес».': ['Choose "I am host" or "Enter IP address".', 'Elige «Soy anfitrión» o «Introducir dirección IP».'],
    'Порт на роутере не открыт': ['Router port is not open', 'Puerto del router no abierto'],
    'узнаю внешний адрес…': ['detecting public IP…', 'detectando IP pública…'],
    'внешний адрес не узнать': ['could not detect public IP', 'no se pudo detectar la IP pública'],
    '✓ Компьютер подключён к интернету напрямую — роутер не мешает.': ['✓ Direct internet connection — no router NAT blocking.', '✓ Conexión directa a internet — sin bloqueo de router.'],
    'Сеть': ['Net', 'Red'],
  };

  // Шаблоны и составные фразы: [RegExp, enReplacement, esReplacement]
  const R = [
    [/^ЦП: (.+)$/, 'CPU: $1', 'CPU: $1'],
    [/^фильтр: (.+)$/, 'filter: $1', 'filtro: $1'],
    [/^клавиатура: (.+) \+ мышь$/, 'keyboard: $1 + mouse', 'teclado: $1 + ratón'],
    [/^геймпад: (.+) \+ мышь$/, 'gamepad: $1 + mouse', 'mando: $1 + ratón'],
    [/^клавиатура: (.+)$/, 'keyboard: $1', 'teclado: $1'],
    [/^геймпад: (.+)$/, 'gamepad: $1', 'mando: $1'],
    [/^Управление: (.+)$/, 'Controls: $1', 'Controles: $1'],
    [/^Громкость (\d+)%$/, 'Volume $1%', 'Volumen $1%'],
    [/^Версия: (.+)$/, 'Version: $1', 'Versión: $1'],
    [/^Почта скопирована: (.+)$/, 'Email copied: $1', 'Correo copiado: $1'],
    [/^Версия (.+)$/, 'Version $1', 'Versión $1'],
    [/^Обновить до (.+)$/, 'Update to $1', 'Actualizar a $1'],
    [/^Загружаю обновление (.+)$/, 'Downloading update $1', 'Descargando actualización $1'],
    [/^Обновлено до (.+)$/, 'Updated to $1', 'Actualizado a $1'],
    [/^Обновляю приложение до (.+)$/, 'Updating app to $1', 'Actualizando app a $1'],
    [/^У вас последняя версия \((.+)\)$/, 'You have the latest version ($1)', 'Tienes la última versión ($1)'],
    [/^Обновлений нет \(версия (.+)\)$/, 'No updates available (version $1)', 'No hay actualizaciones (versión $1)'],
    [/^Найдена новая версия (.+) — нажмите Update внизу$/, 'New version $1 found — click Update below', 'Nueva versión $1 disponible — pulsa Update abajo'],
    [/^Доступна версия (.+)\nНажмите, чтобы обновить интерфейс$/, 'Version $1 available\nClick to update interface', 'Versión $1 disponible\nHaz clic para actualizar la interfaz'],
    [/^Доступна версия ([^\n]+)/, 'Version $1 available', 'Versión $1 disponible'],
    [/^Вперёд \((.+)\):$/, 'Forward ($1):', 'Avance ($1):'],
    [/^Назад \((.+)\):$/, 'Rewind ($1):', 'Rebobinar ($1):'],
    [/^Настройки \((.+)\)$/, 'Settings ($1)', 'Ajustes ($1)'],
    [/^Новая клавиша: (.+) — применить$/, 'New key: $1 — apply', 'Nueva tecla: $1 — aplicar'],
    [/^(.+) — вернуть клавишу по умолчанию$/, '$1 — reset key to default', '$1 — restablecer tecla por defecto'],
    [/^Только для «(.+)»$/, 'Only for "$1"', 'Solo para «$1»'],
    [/^Сбросить · только «(.+)»$/, 'Reset · only "$1"', 'Restablecer · solo «$1»'],
    [/^Клавиша изменена для «(.+)»$/, 'Key changed for "$1"', 'Tecla cambiada para «$1»'],
    [/^Клавиша возвращена по умолчанию для «(.+)»$/, 'Key reset to default for "$1"', 'Tecla restablecida por defecto para «$1»'],
    [/^(.+) уже занята: (.+)\. Выберите другую клавишу\.$/, '$1 is already used by: $2. Pick another key.', '$1 ya está usada por: $2. Elige otra tecla.'],
    [/^Назначить на клавишу «(.+)»$/, 'Assign to key "$1"', 'Asignar a tecla «$1»'],
    [/^Назначить на кнопку геймпада «(.+)»$/, 'Assign to gamepad button "$1"', 'Asignar al botón «$1»'],
    [/^Назначить на (.+)$/, 'Assign to $1', 'Asignar a $1'],
    [/^уже назначено: (.+)$/, 'already assigned: $1', 'ya asignado: $1'],
    [/^Добавить разделитель \((\d+) из (\d+)\)$/, 'Add spacer ($1 of $2)', 'Añadir separador ($1 de $2)'],
    [/^Состояние сохранено · (.+) — загрузить$/, 'State saved · $1 to load', 'Estado guardado · $1 para cargar'],
    [/^Сохранения ещё нет · (.+) — сохранить$/, 'No save state yet · $1 to save', 'Sin estado guardado · $1 para guardar'],
    [/^Геймпад подключён: (.+)$/, 'Gamepad connected: $1', 'Mando conectado: $1'],
    [/^Подключён: (.+)\. Тип управления быстро меняется и щелчком по надписи справа внизу\.$/, 'Connected: $1. Control type can also be switched at the bottom-right.', 'Conectado: $1. El tipo de control también se cambia abajo a la derecha.'],
    [/^Лента сменена: (.+)$/, 'Tape swapped: $1', 'Cinta cambiada: $1'],
    [/^Диск сменён: (.+)$/, 'Disk swapped: $1', 'Disco cambiado: $1'],
    [/^Лента вставлена \(без сброса\): (.+)$/, 'Tape inserted (no reset): $1', 'Cinta insertada (sin reiniciar): $1'],
    [/^Диск вставлен \(без сброса\): (.+)$/, 'Disk inserted (no reset): $1', 'Disco insertado (sin reiniciar): $1'],
    [/^Не запустилось: (.+)$/, 'Failed to start: $1', 'Error al iniciar: $1'],
    [/^файлов в архиве: (\d+)$/, 'files in archive: $1', 'archivos en ZIP: $1'],
    [/^пауза · (.+)$/, 'paused · $1', 'pausa · $1'],
    [/^вперёд ×(.+)$/, 'forward ×$1', 'avance ×$1'],
    [/^назад ×(.+)$/, 'rewind ×$1', 'rebobinar ×$1'],
    [/^Темп (.+)$/, 'Tempo $1', 'Ritmo $1'],
    [/^Комната (R?\d+)$/, 'Room $1', 'Sala $1'],
    [/^Онлайн: (\d+)$/, 'Online: $1', 'En línea: $1'],
    [/^Сервер Photon заполнен \((\d+)\/(\d+) MAX\) — 2 слота в резерве для WebRTC\. Выберите WebRTC или Epic\.$/, 'Photon server is full ($1/$2 MAX) — 2 slots reserved for WebRTC. Choose WebRTC or Epic.', 'Servidor Photon lleno ($1/$2 MAX) — 2 plazas reservadas para WebRTC. Elige WebRTC o Epic.'],
    [/^Идёт сетевая игра · комната (R?\d+)$/, 'Netplay active · room $1', 'Partida en red · sala $1'],
    [/^Вы вошли в комнату (R?\d+)$/, 'You joined room $1', 'Entraste en la sala $1'],
    [/^Вы снова в комнате (R?\d+)$/, 'You returned to room $1', 'Volviste a la sala $1'],
    [/^Пинг: (.+)$/, 'Ping: $1', 'Ping: $1'],
    [/^Способ связи: (.+)$/, 'Connection: $1', 'Conexión: $1'],
    [/^Игра по сети вдвоём \(Ctrl\+N\) · (.+)$/, '2-Player Netplay (Ctrl+N) · $1', 'Juego en red (Ctrl+N) · $1'],
    [/^Найдено: (\d+)$/, 'Found: $1', 'Encontrados: $1'],
    [/^Загружаю (.+)$/, 'Loading $1', 'Cargando $1'],
    [/^Загрузка (.+)$/, 'Loading $1', 'Cargando $1'],
    [/^Все игры каталога · (.+)$/, 'All catalog games · $1', 'Todos los juegos · $1'],
    [/^Все латинские разделы: 0–9 и A–Z · (.+)$/, 'All Latin sections: 0–9 & A–Z · $1', 'Todas las secciones 0–9 y A–Z · $1'],
    [/^Не загрузилось: (.+)$/, 'Failed to load: $1', 'Error al cargar: $1'],
    [/^Не получилось открыть каталог: (.+)$/, 'Could not open catalog: $1', 'No se pudo abrir el catálogo: $1'],
    [/^Не получилось: (.+)$/, 'Failed: $1', 'Error: $1'],
    [/^Ошибка связи: (.+)$/, 'Connection error: $1', 'Error de conexión: $1'],
    [/^Подключено к серверу: (.+)$/, 'Connected to server: $1', 'Conectado al servidor: $1'],
    [/^Соединяюсь с (.+)$/, 'Connecting to $1', 'Conectando a $1'],
    [/^Скопировано: (.+)$/, 'Copied: $1', 'Copiado: $1'],
    [/^Хост поставил частоту (.+)$/, 'Host set CPU speed to $1', 'El anfitrión fijó la CPU en $1'],
    [/^Хост поставил темп (.+)$/, 'Host set speed to $1', 'El anfitrión fijó el ritmo en $1'],
    [/^Связано расширений: (\d+) из (\d+)(.*)$/, 'Associated extensions: $1 of $2$3', 'Extensiones asociadas: $1 de $2$3'],
    [/^(.+) · это вы$/, '$1 · you', '$1 · tú'],
    [/^(.+) присоединился$/, '$1 joined', '$1 se unió'],
    [/^(.+) вышел$/, '$1 left', '$1 salió'],
    [/^(.+) поставил игру на паузу$/, '$1 paused the game', '$1 pausó la partida'],
    [/^(.+) продолжил игру$/, '$1 resumed the game', '$1 reanudó la partida'],
    [/^(.+) хочет начать игру заново$/, '$1 wants to restart', '$1 quiere reiniciar'],
    [/^(.+) согласился начать заново$/, '$1 agreed to restart', '$1 aceptó reiniciar'],
    [/^(.+) отказался начинать заново$/, '$1 declined to restart', '$1 rechazó reiniciar'],
    [/^с паролем · игроков (\d+) из (\d+)$/, 'password · $1 of $2 players', 'con clave · $1 de $2 jugadores'],
    [/^игроков (\d+) из (\d+)$/, '$1 of $2 players', '$1 de $2 jugadores'],
  ];

  // Частичные замены внутри длинных или комбинированных строк
  const SUBS = [
    ['Без фильтра', 'No filter', 'Sin filtro'],
    ['Билинейный', 'Bilinear', 'Bilineal'],
    [' · тащите, чтобы переставить', ' · drag to reorder', ' · arrastra para reordenar'],
    [' · щёлкните, чтобы запустить', ' · click to launch', ' · clic para iniciar'],
    [' · щёлкните, чтобы сменить вид', ' · click to switch view', ' · clic para cambiar vista'],
    [' · свёрнуто изданий: ', ' · grouped editions: ', ' · ediciones agrupadas: '],
    [' · все релизы (архив ', ' · all releases (archive ', ' · todas las versiones (archivo '],
    [' · все релизы', ' · all releases', ' · todas las versiones'],
    ['Найдено: ', 'Found: ', 'Encontrados: '],
    ['Скачиваю ', 'Downloading ', 'Descargando '],
    ['Сохранено: ', 'Saved: ', 'Guardado: '],
    ['Скачано: ', 'Downloaded: ', 'Descargado: '],
    ['Не скачалось: ', 'Download failed: ', 'Error al descargar: '],
    ['Не сохранилось: ', 'Save failed: ', 'Error al guardar: '],
    ['Запустить игру сразу в эмуляторе (', 'Launch game in emulator (', 'Iniciar juego en el emulador ('],
    ['Скачать архив игры (', 'Download game archive (', 'Descargar archivo del juego ('],
    [' из ', ' of ', ' de '],
    [' · загружаю картинки…', ' · loading thumbnails…', ' · cargando imágenes…'],
    [' · картинки: ', ' · thumbnails: ', ' · imágenes: '],
    [' · игра: ', ' · game: ', ' · juego: '],
    [' · хост', ' · host', ' · anfitrión'],
    [' · пауза', ' · paused', ' · pausa'],
    [' · своё ПЗУ', ' · custom ROM', ' · ROM propia'],
    [' · дальше нет', ' · reached start', ' · inicio alcanzado'],
    [' · управление подстроится само', ' · auto-adapts controls', ' · controles automáticos'],
    [' (оригинал)', ' (original)', ' (original)'],
    [' (держать)', ' (hold)', ' (mantener)'],
    [' — загружаю…', ' — loading…', ' — cargando…'],
    [' — не подключён', ' — not connected', ' — no conectado'],
    [' · задержка ', ' · delay ', ' · retardo '],
    [' · задержка ввода ', ' · input delay ', ' · retardo '],
    [' · пинг ', ' · ping ', ' · ping '],
    [' · темп ', ' · tempo ', ' · ritmo '],
    [' · бесконечные жизни', ' · infinite lives', ' · vidas infinitas'],
    [' · без музыки', ' · no music', ' · sin música'],
    ['Вы — игрок 1', 'You are Player 1', 'Eres el Jugador 1'],
    ['Вы — игрок 2', 'You are Player 2', 'Eres el Jugador 2'],
    ['Вы — игрок 3', 'You are Player 3', 'Eres el Jugador 3'],
    [' · пароль', ' · password', ' · contraseña'],
    ['МГц', 'MHz', 'MHz'],
    ['КБ', 'KB', 'KB'],
    ['МБ', 'MB', 'MB'],
    ['мс', 'ms', 'ms'],
    ['игр', 'games', 'juegos'],
    ['кадра', 'frames', 'fotogramas'],
    ['кадр.', 'fr.', 'fot.'],
    ['огонь', 'fire', 'disparo'],
    ['турбо', 'turbo', 'turbo'],
    ['Огонь', 'Fire', 'Disparo'],
    ['Вверх', 'Up', 'Arriba'],
    ['Вниз', 'Down', 'Abajo'],
    ['Влево', 'Left', 'Izquierda'],
    ['Вправо', 'Right', 'Derecha'],
    ['Пробел', 'Space', 'Espacio'],
    ['клавиша Спектрума', 'Spectrum key', 'tecla Spectrum'],
    ['не назначено', 'unbound', 'sin asignar'],
    ['Перемотка назад', 'Rewind', 'Rebobinar'],
    ['Перемотка вперёд', 'Fast forward', 'Avance rápido'],
    ['Сохранить состояние', 'Save state', 'Guardar estado'],
    ['Загрузить состояние', 'Load state', 'Cargar estado'],
    ['Открыть файл', 'Open file', 'Abrir archivo'],
    ['Перезапустить игру', 'Restart game', 'Reiniciar juego'],
    ['Сброс к стартовому экрану', 'Reset to start screen', 'Volver al inicio'],
    ['Клавиатура Спектрума', 'Spectrum keyboard', 'Teclado Spectrum'],
    ['Управление', 'Controls', 'Controles'],
    ['Настройки', 'Settings', 'Ajustes'],
    ['Пауза', 'Pause', 'Pausa'],
    ['Продолжить', 'Resume', 'Continuar'],
    ['Авто', 'Auto', 'Auto'],
    ['Своя', 'Custom', 'Personalizado'],
    ['своя', 'custom', 'personalizado'],
    ['выключен', 'off', 'apagado'],
    ['Хост', 'Host', 'Anfitrión'],
    ['хост', 'host', 'anfitrión'],
    ['напрямую', 'direct', 'directo'],
    ['через сервер', 'via server', 'por servidor'],
    ['по IP', 'by IP', 'por IP'],
    ['По IP', 'By IP', 'Por IP'],
    ['онлайн', 'online', 'en línea'],
    ['не в сети', 'offline', 'sin conexión'],
    ['Игрок 1', 'Player 1', 'Jugador 1'],
    ['Игрок 2', 'Player 2', 'Jugador 2'],
    ['Игрок 3', 'Player 3', 'Jugador 3'],
    ['игрок 1', 'player 1', 'jugador 1'],
    ['игрок 2', 'player 2', 'jugador 2'],
    ['игрок 3', 'player 3', 'jugador 3'],
    ['Игрок', 'Player', 'Jugador'],
    ['Комната', 'Room', 'Sala'],
    ['Переводы', 'Translations', 'Traducciones'],
    ['Русские', 'Russian', 'Rusos'],
    ['Ремиксы', 'Remixes', 'Remixes'],
    ['Демо', 'Demos', 'Demos'],
    [' или ', ' or ', ' o '],
    [' из ', ' of ', ' de '],
  ];

  const CYR = /[А-Яа-яЁё]/;
  let lang = 'en';
  try {
    const saved = localStorage.getItem('zx.lang');
    if (saved === 'en' || saved === 'ru' || saved === 'es') lang = saved;
  } catch (e) { }

  function trCore(s, L) {
    if (!s || L === 'ru' || !CYR.test(s)) return s;
    const idx = L === 'es' ? 1 : 0;
    const exact = D[s];
    if (exact) return exact[idx];
    // Попробуем построчно, если есть переносы строк (например, tooltip Update)
    if (s.includes('\n')) {
      const lines = s.split('\n').map(l => trCore(l, L));
      const joined = lines.join('\n');
      if (joined !== s) return joined;
    }
    for (let i = 0; i < R.length; i++) {
      const rule = R[i];
      if (rule[0].test(s)) {
        let out = s.replace(rule[0], rule[idx + 1]);
        // Если внутри $1 остались русские подстроки (например название фильтра или клавиши) — допереводим
        if (CYR.test(out)) {
          for (let j = 0; j < SUBS.length; j++) {
            if (out.includes(SUBS[j][0])) out = out.split(SUBS[j][0]).join(SUBS[j][idx + 1]);
          }
        }
        return out;
      }
    }
    let out = s;
    for (let j = 0; j < SUBS.length; j++) {
      if (out.includes(SUBS[j][0])) out = out.split(SUBS[j][0]).join(SUBS[j][idx + 1]);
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
    if (el.id === 'fbText' || el.id === 'fbAuthor' || el.id === 'netNickInp' || el.id === 'bLang' || el.id === 'mLang') return true;
    if (el.closest && el.closest('#mLang')) return true;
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
      b.title = lang === 'ru' ? 'Язык интерфейса' : lang === 'es' ? 'Idioma de la interfaz' : 'Interface language';
    }
    document.documentElement.lang = lang;
  }

  function setLang(code) {
    if (code !== 'en' && code !== 'ru' && code !== 'es') code = 'en';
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
