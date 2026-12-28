/**
 * Lirune Reader Desktop — Offline i18n Catalog & Localization Helper
 * Starter non-English locales (xx, yy) are clearly marked unreviewed until verified natively.
 */
(function initLiruneI18n(globalScope) {
  'use strict';

  const EN = {
    common: {
      system: 'System default',
      english: 'English',
      starterLtr: 'Español (Preview)',
      starterRtl: 'العربية (Preview RTL)',
      cancel: 'Cancel',
      save: 'Save',
      close: 'Close',
    },
    nav: {
      library: 'My Library',
      collections: 'Collections',
      settings: 'Settings',
      about: 'About Lirune Reader',
      addBookTitle: 'Add a book or folder',
      viewToggleTitle: 'Toggle Grid / List View',
      infoTitle: 'About Lirune Reader',
      backToLibrary: 'Back to Library',
      toc: 'Table of Contents',
      searchBook: 'Search book',
      annotations: 'Annotations',
      bookmarkPage: 'Bookmark Page',
      highlights: 'Highlights',
      notes: 'Notes',
      bookmarks: 'Bookmarks',
    },
    library: {
      searchPlaceholder: 'Search title or author...',
      filterAll: 'All',
      filterReading: 'Reading',
      filterFavorites: 'Favorites',
      filterFinished: 'Finished',
      detailsTitle: 'Book Details',
      editDetails: 'Edit details',
      saveDetails: 'Save details',
      markFinished: 'Mark as Finished',
      markUnread: 'Mark as Unread',
      deleteBook: 'Delete from Library',
      bookCount_one: '{{count}} book',
      bookCount_other: '{{count}} books',
      archiveCount_one: '{{count}} archive',
      archiveCount_other: '{{count}} archives',
      booksInside_one: '{{count}} book inside',
      booksInside_other: '{{count}} books inside',
      continueReading: 'Continue Reading',
      myLibrary: 'My Library',
      sort: 'Sort',
      sortBooks: 'Sort books',
      sortAsc: '↑ Ascending',
      sortDesc: '↓ Descending',
      groupBySeries: 'Group by series',
      allCollections: 'All collections',
      renameCollection: 'Rename collection',
      sortRecent: 'Recently Read',
      sortAdded: 'Recently Added',
      sortTitle: 'Title (A–Z)',
      sortAuthor: 'Author (A–Z)',
      sortType: 'Type (Format)',
      sortSeries: 'Series reading order',
      sortProgress: 'Reading Progress',
      resume: 'Resume',
      read: 'Read',
      readNow: 'Read Now',
      open: 'Open',
      unread: 'Unread',
      completed: 'Completed',
      unknownAuthor: 'Unknown',
      noSearchMatches: 'No books match your search',
      noFilterMatches: 'No books match this filter',
      noBooksFilterDesc: 'Show all books to return to your library.',
      clearSearch: 'Clear search',
      showAll: 'Show all books',
      noBooksFound: 'No Books Found',
      noBooksSearchDesc: 'No books match your search query. Try searching by title or author name.',
      clearFilter: 'Clear Filter',
      welcomeTitle: 'Welcome to Lirune!',
      welcomeDesc: 'Open EPUB, PDF, TXT, DOCX, CBZ, archives, and more stored right on your computer.',
      addFiles: 'Add files',
      importFolder: 'Import folder',
      dragDropTitle: 'Prefer drag and drop?',
      dragDropDesc: 'Drop book files anywhere in this window.',
      addToLirune: 'Add to Lirune Reader',
      addToLiruneDesc: 'Choose files or a folder to add books or archives.',
      filesOptionTitle: 'Files',
      filesOptionDesc: 'Choose books or archive files from your PC',
      folderOptionTitle: 'Folder',
      folderOptionDesc: 'Scan a folder for books and archives',
      tocFilterPlaceholder: 'Filter chapters...',
    },
    settings: {
      panelTitle: 'Settings',
      generalTitle: 'General',
      generalDesc: 'Application behaviour that applies everywhere.',
      appearanceTitle: 'Appearance',
      appearanceDesc: 'Application theme, accent and the colours used inside books.',
      readingTitle: 'Reading',
      readingDesc: 'Typography, spacing, layout and display preferences for your books.',
      libraryTitle: 'Library',
      accessibilityTitle: 'Accessibility',
      aboutTitle: 'About',
      aboutDesc: 'Project information and licences.',
      languageLabel: 'Language',
      languageSublabel: 'Choose interface language and text direction (LTR / RTL)',
      quickLibraryHint: 'Settings for your shelf',
      quickReaderTitle: 'Reader',
      quickReaderHint: 'Settings for the book you are reading',
      expandSettings: 'Expand Settings',
      defaultReaderTitle: 'Default book reader',
      defaultReaderDesc: 'Set Lirune as your default reader for EPUB, PDF, and reading formats in Windows',
      makeDefaultBtn: 'Make Lirune my default reader',
      confirmDelete: 'Confirm book removal',
      confirmDeleteDesc: 'Show a confirmation dialog before deleting books from your library',
      restoreLastBook: 'Reopen last book on startup',
      restoreLastBookDesc: 'Automatically open the most recently read book when Lirune launches',
      saveProgress: 'Auto-save reading position',
      saveProgressDesc: 'Continuously record exact reading progress across reading sessions',
      escToLibrary: 'Press Escape to return to library',
      escToLibraryDesc: 'Close the active book and return to shelf using the Esc key',
      titleProgress: 'Show progress in window title',
      titleProgressDesc: 'Display active book title and percentage completion in title bar',
      openShelf: 'Open library shelf after import',
      openShelfDesc: 'Immediately return to the shelf view whenever new books are imported',
      readingStatsTitle: 'Reading statistics',
      readingStatsDesc: 'Time is counted while Lirune is visible and focused. Totals stay on this device.',
      appThemeTitle: 'App theme',
      appThemeHint: 'Light, system default, or dark mode for the whole application.',
      themeDark: 'Dark',
      themeLight: 'Light',
      accentTitle: 'Application accent',
      accentHint: 'Choose the color used for controls and focus states.',
      applyAccent: 'Apply accent',
      resetAccent: 'Reset to Lirune default',
      viewLabel: 'View',
      defaultViewLabel: 'Default view',
      grid: 'Grid',
      list: 'List',
      sortBy: 'Sort by',
      order: 'Order',
      sortOrder: 'Sort order',
      descending: 'Descending',
      ascending: 'Ascending',
      density: 'Density',
      displayDensity: 'Display density',
      comfortable: 'Comfortable',
      compact: 'Compact',
      showMetadata: 'Show book metadata',
      showMetadataDesc: 'Author and file format on every cover',
      resetLibraryView: 'Reset library view',
      resetReaderPrefs: 'Reset reading preferences',
      dyslexicFont: 'Dyslexic-friendly typeface',
      dyslexicFontDesc: 'Override reading text with high-legibility letterforms',
      highContrast: 'High contrast mode',
      highContrastDesc: 'Increases text contrast and sharpens border dividers',
      largeControls: 'Larger UI controls',
      largeControlsDesc: 'Increases touch and click target sizes for buttons and menus',
      reduceMotion: 'Reduce motion',
      reduceMotionDesc: 'Turns off interface animations and transitions',
      focusOutlines: 'Stronger focus visibility',
      focusOutlinesDesc: 'Highlights active keyboard focus outlines prominently',
      underlineLinks: 'Underline all hyperlinks',
      underlineLinksDesc: 'Enforce distinct visible underlines on every link and button',
      keyboardCues: 'Keyboard navigation cues',
      keyboardCuesDesc: 'Display prominent shortcut badges and focus hints',
    },
  };

  // UNREVIEWED MACHINE/PLACEHOLDER LOCALE — Do not publish without native review.
  const XX = {
    common: {
      system: 'Sistema',
      english: 'English',
      starterLtr: 'Español (Preview)',
      starterRtl: 'العربية (Preview RTL)',
      cancel: 'Cancelar',
      save: 'Guardar',
      close: 'Cerrar',
    },
    nav: {
      library: 'Mi biblioteca',
      collections: 'Colecciones',
      settings: 'Ajustes',
      about: 'Acerca de Lirune Reader',
      addBookTitle: 'Añadir libro o carpeta',
      viewToggleTitle: 'Cambiar vista de cuadrícula o lista',
      infoTitle: 'Acerca de Lirune Reader',
      backToLibrary: 'Volver a la biblioteca',
      toc: 'Tabla de contenido',
      searchBook: 'Buscar en el libro',
      annotations: 'Anotaciones',
      bookmarkPage: 'Marcar página',
      highlights: 'Resaltados',
      notes: 'Notas',
      bookmarks: 'Marcadores',
    },
    library: {
      searchPlaceholder: 'Buscar título o autor...',
      filterAll: 'Todos',
      filterReading: 'Leyendo',
      filterFavorites: 'Favoritos',
      filterFinished: 'Terminados',
      detailsTitle: 'Detalles del libro',
      editDetails: 'Editar detalles',
      saveDetails: 'Guardar detalles',
      markFinished: 'Marcar terminado',
      markUnread: 'Marcar no leído',
      deleteBook: 'Eliminar de la biblioteca',
      bookCount_one: '{{count}} libro',
      bookCount_other: '{{count}} libros',
      archiveCount_one: '{{count}} archivo',
      archiveCount_other: '{{count}} archivos',
      booksInside_one: '{{count}} libro incluido',
      booksInside_other: '{{count}} libros incluidos',
      continueReading: 'Seguir leyendo',
      myLibrary: 'Mi biblioteca',
      sort: 'Ordenar',
      sortBooks: 'Ordenar libros',
      sortAsc: '↑ Ascendente',
      sortDesc: '↓ Descendente',
      groupBySeries: 'Agrupar por serie',
      allCollections: 'Todas las colecciones',
      renameCollection: 'Renombrar colección',
      sortRecent: 'Leídos recientemente',
      sortAdded: 'Añadidos recientemente',
      sortTitle: 'Título (A–Z)',
      sortAuthor: 'Autor (A–Z)',
      sortType: 'Tipo (Formato)',
      sortSeries: 'Orden de serie',
      sortProgress: 'Progreso de lectura',
      resume: 'Continuar',
      read: 'Leer',
      readNow: 'Leer ahora',
      open: 'Abrir',
      unread: 'Sin leer',
      completed: 'Completado',
      unknownAuthor: 'Desconocido',
      noSearchMatches: 'Ningún libro coincide con la búsqueda',
      noFilterMatches: 'Ningún libro coincide con el filtro',
      noBooksFilterDesc: 'Muestra todos los libros para volver a la biblioteca.',
      clearSearch: 'Borrar búsqueda',
      showAll: 'Mostrar todos los libros',
      noBooksFound: 'No se encontraron libros',
      noBooksSearchDesc: 'Ningún libro coincide con tu búsqueda. Prueba con otro título o autor.',
      clearFilter: 'Limpiar filtro',
      welcomeTitle: '¡Bienvenido a Lirune!',
      welcomeDesc: 'Abre archivos EPUB, PDF, TXT, DOCX, CBZ y más guardados en tu equipo.',
      addFiles: 'Añadir archivos',
      importFolder: 'Importar carpeta',
      dragDropTitle: '¿Prefieres arrastrar y soltar?',
      dragDropDesc: 'Suelta archivos de libros en esta ventana.',
      addToLirune: 'Añadir a Lirune Reader',
      addToLiruneDesc: 'Elige archivos o una carpeta para añadir libros o archivos.',
      filesOptionTitle: 'Archivos',
      filesOptionDesc: 'Elige libros o archivos desde tu equipo',
      folderOptionTitle: 'Carpeta',
      folderOptionDesc: 'Explora una carpeta en busca de libros',
      tocFilterPlaceholder: 'Filtrar capítulos...',
    },
    settings: {
      panelTitle: 'Ajustes',
      generalTitle: 'General',
      generalDesc: 'Comportamiento de la aplicación en todas las vistas.',
      appearanceTitle: 'Apariencia',
      appearanceDesc: 'Tema de la aplicación, acento y colores dentro del libro.',
      readingTitle: 'Lectura',
      readingDesc: 'Tipografía, espaciado, diseño y preferencias de lectura.',
      libraryTitle: 'Biblioteca',
      accessibilityTitle: 'Accesibilidad',
      aboutTitle: 'Acerca de',
      aboutDesc: 'Información del proyecto y licencias.',
      languageLabel: 'Idioma',
      languageSublabel: 'Elegir idioma de interfaz y dirección de texto (LTR / RTL)',
      quickLibraryHint: 'Ajustes para tu estantería',
      quickReaderTitle: 'Lector',
      quickReaderHint: 'Ajustes para el libro actual',
      expandSettings: 'Más ajustes',
      defaultReaderTitle: 'Lector predeterminado',
      defaultReaderDesc: 'Configurar Lirune como lector predeterminado para EPUB, PDF y formatos en Windows',
      makeDefaultBtn: 'Usar Lirune como lector predeterminado',
      confirmDelete: 'Confirmar eliminación de libro',
      confirmDeleteDesc: 'Mostrar confirmación antes de eliminar libros de la biblioteca',
      restoreLastBook: 'Reabrir último libro al iniciar',
      restoreLastBookDesc: 'Abrir automáticamente el libro leído más recientemente al iniciar Lirune',
      saveProgress: 'Guardar posición automáticamente',
      saveProgressDesc: 'Registrar continuamente el progreso exacto entre sesiones',
      escToLibrary: 'Pulsar Escape para volver a la biblioteca',
      escToLibraryDesc: 'Cerrar el libro activo y volver a la estantería con Esc',
      titleProgress: 'Mostrar progreso en el título de la ventana',
      titleProgressDesc: 'Mostrar título del libro activo y porcentaje en la barra superior',
      openShelf: 'Abrir biblioteca tras importar',
      openShelfDesc: 'Volver inmediatamente a la estantería al importar nuevos libros',
      readingStatsTitle: 'Estadísticas de lectura',
      readingStatsDesc: 'El tiempo se cuenta mientras Lirune está visible y activo. Todo permanece en tu equipo.',
      appThemeTitle: 'Tema de la aplicación',
      appThemeHint: 'Modo claro, sistema u oscuro para toda la aplicación.',
      themeDark: 'Oscuro',
      themeLight: 'Claro',
      accentTitle: 'Color de acento',
      accentHint: 'Elige el color para controles y foco.',
      applyAccent: 'Aplicar acento',
      resetAccent: 'Restablecer acento',
      viewLabel: 'Vista',
      defaultViewLabel: 'Vista predeterminada',
      grid: 'Cuadrícula',
      list: 'Lista',
      sortBy: 'Ordenar por',
      order: 'Orden',
      sortOrder: 'Orden de clasificación',
      descending: 'Descendente',
      ascending: 'Ascendente',
      density: 'Densidad',
      displayDensity: 'Densidad de visualización',
      comfortable: 'Cómoda',
      compact: 'Compacta',
      showMetadata: 'Mostrar metadatos',
      showMetadataDesc: 'Autor y formato en cada portada',
      resetLibraryView: 'Restablecer vista de biblioteca',
      resetReaderPrefs: 'Restablecer ajustes de lectura',
      dyslexicFont: 'Tipografía para dislexia',
      dyslexicFontDesc: 'Usar letras de alta legibilidad al leer',
      highContrast: 'Modo de alto contraste',
      highContrastDesc: 'Aumenta el contraste y nitidez de los bordes',
      largeControls: 'Controles más grandes',
      largeControlsDesc: 'Aumenta el tamaño de botones y menús',
      reduceMotion: 'Reducir movimiento',
      reduceMotionDesc: 'Desactiva animaciones y transiciones',
      focusOutlines: 'Mayor visibilidad de foco',
      focusOutlinesDesc: 'Resalta los contornos de foco del teclado',
      underlineLinks: 'Subrayar todos los enlaces',
      underlineLinksDesc: 'Muestra subrayado visible en enlaces y botones',
      keyboardCues: 'Indicadores de atajos de teclado',
      keyboardCuesDesc: 'Muestra insignias de atajos y ayudas de foco',
    },
  };

  // UNREVIEWED MACHINE/PLACEHOLDER LOCALE — Do not publish without native review.
  const YY = {
    isRTL: true,
    common: {
      system: 'افتراضي النظام',
      english: 'English',
      starterLtr: 'Español (Preview)',
      starterRtl: 'العربية (Preview RTL)',
      cancel: 'إلغاء',
      save: 'حفظ',
      close: 'إغلاق',
    },
    nav: {
      library: 'مكتبتي',
      collections: 'المجموعات',
      settings: 'الإعدادات',
      about: 'حول Lirune Reader',
      addBookTitle: 'إضافة كتاب أو مجلد',
      viewToggleTitle: 'تبديل العرض الشبكي أو القائمة',
      infoTitle: 'حول Lirune Reader',
      backToLibrary: 'العودة إلى المكتبة',
      toc: 'جدول المحتويات',
      searchBook: 'بحث في الكتاب',
      annotations: 'التعليقات التوضيحية',
      bookmarkPage: 'حفظ علامة صفحة',
      highlights: 'التمييزات',
      notes: 'الملاحظات',
      bookmarks: 'العلامات المرجعية',
    },
    library: {
      searchPlaceholder: 'ابحث عن العنوان أو المؤلف...',
      filterAll: 'الكل',
      filterReading: 'قيد القراءة',
      filterFavorites: 'المفضلة',
      filterFinished: 'المكتملة',
      detailsTitle: 'تفاصيل الكتاب',
      editDetails: 'تعديل التفاصيل',
      saveDetails: 'حفظ التفاصيل',
      markFinished: 'تحديد كمقروء',
      markUnread: 'تحديد كغير مقروء',
      deleteBook: 'حذف من المكتبة',
      bookCount_one: 'كتاب واحد ({{count}})',
      bookCount_other: '{{count}} كتب',
      archiveCount_one: 'أرشيف واحد ({{count}})',
      archiveCount_other: '{{count}} أرشيفات',
      booksInside_one: 'كتاب واحد بالداخل ({{count}})',
      booksInside_other: '{{count}} كتب بالداخل',
      continueReading: 'متابعة القراءة',
      myLibrary: 'مكتبتي',
      sort: 'ترتيب',
      sortBooks: 'ترتيب الكتب',
      sortAsc: '↑ تصاعدي',
      sortDesc: '↓ تنازلي',
      groupBySeries: 'تجميع حسب السلسلة',
      allCollections: 'كل المجموعات',
      renameCollection: 'إعادة تسمية المجموعة',
      sortRecent: 'المقروءة حديثاً',
      sortAdded: 'المضافة حديثاً',
      sortTitle: 'العنوان (أ–ي)',
      sortAuthor: 'المؤلف (أ–ي)',
      sortType: 'النوع (التنسيق)',
      sortSeries: 'ترتيب السلسلة',
      sortProgress: 'تقدم القراءة',
      resume: 'متابعة',
      read: 'قراءة',
      readNow: 'اقرأ الآن',
      open: 'فتح',
      unread: 'غير مقروء',
      completed: 'مكتمل',
      unknownAuthor: 'مجهول',
      noSearchMatches: 'لا توجد كتب تطابق البحث',
      noFilterMatches: 'لا توجد كتب تطابق التصفية',
      noBooksFilterDesc: 'اعرض جميع الكتب للعودة إلى مكتبتك.',
      clearSearch: 'مسح البحث',
      showAll: 'عرض جميع الكتب',
      noBooksFound: 'لم يتم العثور على كتب',
      noBooksSearchDesc: 'لا توجد كتب تطابق بحثك. جرّب البحث باسم آخر.',
      clearFilter: 'مسح التصفية',
      welcomeTitle: 'مرحباً بك في Lirune!',
      welcomeDesc: 'افتح كتب EPUB و PDF و TXT و DOCX و CBZ والأرشيفات المحفوظة على جهازك.',
      addFiles: 'إضافة ملفات',
      importFolder: 'استيراد مجلد',
      dragDropTitle: 'تفضل السحب والإفلات؟',
      dragDropDesc: 'أسقط ملفات الكتب في أي مكان في هذه النافذة.',
      addToLirune: 'إضافة إلى Lirune Reader',
      addToLiruneDesc: 'اختر ملفات أو مجلداً لإضافة الكتب أو الأرشيفات.',
      filesOptionTitle: 'ملفات',
      filesOptionDesc: 'اختر الكتب أو الأرشيفات من جهازك',
      folderOptionTitle: 'مجلد',
      folderOptionDesc: 'افحص مجلداً بحثاً عن الكتب',
      tocFilterPlaceholder: 'تصفية الفصول...',
    },
    settings: {
      panelTitle: 'الإعدادات',
      generalTitle: 'عام',
      generalDesc: 'سلوك التطبيق في جميع الشاشات.',
      appearanceTitle: 'المظهر',
      appearanceDesc: 'مظهر التطبيق واللون الرئيسي وألوان القراءة.',
      readingTitle: 'القراءة',
      readingDesc: 'الخطوط والتباعد والتخطيط وخيارات العرض.',
      libraryTitle: 'المكتبة',
      accessibilityTitle: 'إمكانية الوصول',
      aboutTitle: 'حول',
      aboutDesc: 'معلومات المشروع والتراخيص.',
      languageLabel: 'اللغة',
      languageSublabel: 'اختر لغة الواجهة واتجاه النص (LTR / RTL)',
      quickLibraryHint: 'إعدادات رف المكتبة',
      quickReaderTitle: 'القارئ',
      quickReaderHint: 'إعدادات الكتاب المفتوح',
      expandSettings: 'توسيع الإعدادات',
      defaultReaderTitle: 'قارئ الكتب الافتراضي',
      defaultReaderDesc: 'تعيين Lirune كقارئ افتراضي لملفات EPUB و PDF في Windows',
      makeDefaultBtn: 'تعيين Lirune كقارئ افتراضي',
      confirmDelete: 'تأكيد حذف الكتاب',
      confirmDeleteDesc: 'إظهار نافذة تأكيد قبل حذف الكتب من مكتبتك',
      restoreLastBook: 'إعادة فتح آخر كتاب عند التشغيل',
      restoreLastBookDesc: 'فتح أحدث كتاب مقروء تلقائياً عند تشغيل Lirune',
      saveProgress: 'حفظ موضع القراءة تلقائياً',
      saveProgressDesc: 'حفظ تقدمك الدقيق باستمرار عبر الجلسات',
      escToLibrary: 'الضغط على Esc للعودة للمكتبة',
      escToLibraryDesc: 'إغلاق الكتاب الحالي والعودة للرف بمفتاح Esc',
      titleProgress: 'إظهار التقدم في عنوان النافذة',
      titleProgressDesc: 'عرض اسم الكتاب والنسبة المئوية في شريط العنوان',
      openShelf: 'فتح رف المكتبة بعد الاستيراد',
      openShelfDesc: 'العودة مباشرة إلى الرف عند إضافة كتب جديدة',
      readingStatsTitle: 'إحصاءات القراءة',
      readingStatsDesc: 'يُحتسب الوقت أثناء تركيز نافذة Lirune. تبقى البيانات محلياً على جهازك.',
      appThemeTitle: 'سمة التطبيق',
      appThemeHint: 'الوضع الفاتح أو النظام أو الداكن للتطبيق بالكامل.',
      themeDark: 'داكن',
      themeLight: 'فاتح',
      accentTitle: 'لون تمييز التطبيق',
      accentHint: 'اختر اللون المستخدم للأزرار وحالات التركيز.',
      applyAccent: 'تطبيق اللون',
      resetAccent: 'استعادة اللون الافتراضي',
      viewLabel: 'العرض',
      defaultViewLabel: 'العرض الافتراضي',
      grid: 'شبكة',
      list: 'قائمة',
      sortBy: 'ترتيب حسب',
      order: 'الترتيب',
      sortOrder: 'اتجاه الترتيب',
      descending: 'تنازلي',
      ascending: 'تصاعدي',
      density: 'الكثافة',
      displayDensity: 'كثافة العرض',
      comfortable: 'مريح',
      compact: 'مضغوط',
      showMetadata: 'إظهار بيانات الكتاب',
      showMetadataDesc: 'المؤلف والتنسيق على كل غلاف',
      resetLibraryView: 'إعادة ضبط عرض المكتبة',
      resetReaderPrefs: 'إعادة ضبط تفضيلات القراءة',
      dyslexicFont: 'خط مناسب لعسر القراءة',
      dyslexicFontDesc: 'استخدام حروف واضحة ومريحة للعين أثناء القراءة',
      highContrast: 'وضع التباين العالي',
      highContrastDesc: 'يزيد وضوح النصوص والفواصل',
      largeControls: 'عناصر تحكم أكبر',
      largeControlsDesc: 'يزيد حجم الأزرار والقوائم',
      reduceMotion: 'تقليل الحركة',
      reduceMotionDesc: 'إيقاف التأثيرات والانتقالات الحركية',
      focusOutlines: 'توضيح حدود التركيز',
      focusOutlinesDesc: 'إبراز التركيز عند التنقل بلوحة المفاتيح',
      underlineLinks: 'تسطير جميع الروابط',
      underlineLinksDesc: 'إظهار تسطير واضح تحت كل الروابط والأزرار',
      keyboardCues: 'تلميحات اختصارات المفاتيح',
      keyboardCuesDesc: 'عرض شارات الاختصارات وتلميحات التركيز',
    },
  };

  const LOCALES = { en: EN, xx: XX, yy: YY };
  let activePref = 'system';

  function resolveLocale(pref, navigatorLanguage) {
    const requested = pref || activePref;
    if (requested === 'en' || requested === 'xx' || requested === 'yy') return requested;
    const raw = String(
      navigatorLanguage ||
      (typeof globalScope.navigator !== 'undefined' && globalScope.navigator.language) ||
      'en'
    ).toLowerCase();
    if (raw.startsWith('xx') || raw.startsWith('es')) return 'xx';
    if (raw.startsWith('yy') || raw.startsWith('ar') || raw.startsWith('he') || raw.startsWith('fa')) return 'yy';
    return 'en';
  }

  function isLocaleRTL(locale) {
    return Boolean(LOCALES[locale]?.isRTL);
  }

  function lookup(dict, key) {
    const parts = String(key || '').split('.');
    let cur = dict;
    for (const part of parts) {
      if (!cur || typeof cur !== 'object' || !(part in cur)) return undefined;
      cur = cur[part];
    }
    return typeof cur === 'string' ? cur : undefined;
  }

  function format(str, vars) {
    if (!vars) return str;
    return str.replace(/\{\{(\w+)\}\}/g, (_, k) =>
      Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : ''
    );
  }

  function translate(locale, key, vars) {
    const dict = LOCALES[locale] || EN;
    const template = lookup(dict, key) ?? lookup(EN, key) ?? key;
    return format(template, vars);
  }

  function t(key, vars) {
    return translate(resolveLocale(activePref), key, vars);
  }

  function tPlural(baseKey, count, vars, localeOverride) {
    const locale = localeOverride || resolveLocale(activePref);
    const suffix = count === 1 ? '_one' : '_other';
    return translate(locale, `${baseKey}${suffix}`, { ...(vars || {}), count });
  }

  function applyDocumentLocale(doc, pref) {
    if (pref !== undefined) activePref = pref;
    const locale = resolveLocale(activePref);
    const rtl = isLocaleRTL(locale);
    if (doc?.documentElement) {
      doc.documentElement.lang = locale;
      doc.documentElement.dir = rtl ? 'rtl' : 'ltr';
    }
    if (doc?.querySelectorAll) {
      for (const el of doc.querySelectorAll('[data-i18n]')) {
        const key = el.getAttribute?.('data-i18n');
        if (key) el.textContent = translate(locale, key);
      }
      for (const el of doc.querySelectorAll('[data-i18n-placeholder]')) {
        const key = el.getAttribute?.('data-i18n-placeholder');
        if (key && 'placeholder' in el) el.placeholder = translate(locale, key);
      }
      for (const el of doc.querySelectorAll('[data-i18n-title]')) {
        const key = el.getAttribute?.('data-i18n-title');
        if (key && 'title' in el) el.title = translate(locale, key);
      }
      for (const el of doc.querySelectorAll('[data-i18n-aria-label]')) {
        const key = el.getAttribute?.('data-i18n-aria-label');
        if (key && el.setAttribute) el.setAttribute('aria-label', translate(locale, key));
      }
    }
    const win = doc?.defaultView;
    if (win && typeof win.dispatchEvent === 'function' && typeof win.CustomEvent === 'function') {
      try {
        win.dispatchEvent(new win.CustomEvent('lirune:localechange', { detail: { locale, isRTL: rtl } }));
      } catch {
        // Non-browser test runtimes ignore CustomEvent dispatch errors
      }
    }
    return { locale, isRTL: rtl };
  }

  const api = {
    LOCALES,
    resolveLocale,
    isLocaleRTL,
    translate,
    t,
    tPlural,
    applyDocumentLocale,
    setLanguagePreference(pref) {
      activePref = pref || 'system';
      return resolveLocale(activePref);
    },
    getLanguagePreference() {
      return activePref;
    },
  };

  globalScope.LiruneI18n = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
