export interface TranslationDictionary {
  common: {
    cancel: string;
    save: string;
    close: string;
    done: string;
    reset: string;
    system: string;
    english: string;
    starterLtr: string;
    starterRtl: string;
    on: string;
    off: string;
  };
  nav: {
    library: string;
    folders: string;
    collections: string;
    files: string;
    annotations: string;
    vocabulary: string;
    statistics: string;
    settings: string;
    about: string;
    support: string;
  };
  library: {
    title: string;
    continueReading: string;
    myLibrary: string;
    filterAll: string;
    filterReading: string;
    filterFavorites: string;
    filterFinished: string;
    markFinished: string;
    markUnread: string;
    markedFinishedToast: string;
    markedUnreadToast: string;
    undo: string;
    bookCount_one: string;
    bookCount_other: string;
    emptyTitle: string;
    searchPlaceholder: string;
  };
  settings: {
    title: string;
    sectionGeneral: string;
    sectionAppearance: string;
    sectionReaderDefaults: string;
    sectionAccessibility: string;
    languageLabel: string;
    languageSubtitle: string;
    dailyGoalLabel: string;
    dailyGoalSubtitle: string;
    tapZonesLabel: string;
    tapZonesSubtitle: string;
    tapZonesSwapLabel: string;
    tapZonesSwapSubtitle: string;
    tapZonesWidthLabel: string;
    resetReaderDefaults: string;
    welcomeGuide: string;
  };
  statistics: {
    title: string;
    subtitle: string;
    dailyGoalTitle: string;
    dailyGoalProgress: string;
    dailyGoalReachedToast: string;
    readingTime: string;
    currentStreak: string;
    bestStreak: string;
    finishedYearAll: string;
    pagesToday30d: string;
    wordsToday: string;
    last30Days: string;
    todayPrefix: string;
    dayStreak_one: string;
    dayStreak_other: string;
  };
  reader: {
    previousPage: string;
    nextPage: string;
    toggleControls: string;
    sleepTimer: string;
    sleepTimerOff: string;
    sleepTimerEndOfChapter: string;
    warmFilter: string;
    warmFilterIntensity: string;
    warmFilterSchedule: string;
  };
}

export const en: TranslationDictionary = {
  common: {
    cancel: 'Cancel',
    save: 'Save',
    close: 'Close',
    done: 'Done',
    reset: 'Reset',
    system: 'System default',
    english: 'English',
    starterLtr: 'Español (Preview)',
    starterRtl: 'العربية (Preview RTL)',
    on: 'On',
    off: 'Off',
  },
  nav: {
    library: 'Library',
    folders: 'Folders',
    collections: 'Collections',
    files: 'Files',
    annotations: 'Annotations',
    vocabulary: 'Vocabulary',
    statistics: 'Statistics',
    settings: 'Settings',
    about: 'About',
    support: 'Buy Me a Coffee',
  },
  library: {
    title: 'My Library',
    continueReading: 'Continue Reading',
    myLibrary: 'My Library',
    filterAll: 'All',
    filterReading: 'Reading',
    filterFavorites: 'Favorites',
    filterFinished: 'Finished',
    markFinished: 'Mark as Finished',
    markUnread: 'Mark as Unread',
    markedFinishedToast: 'Marked as finished',
    markedUnreadToast: 'Marked as unread',
    undo: 'Undo',
    bookCount_one: '{{count}} book',
    bookCount_other: '{{count}} books',
    emptyTitle: 'Ready for your first chapter?',
    searchPlaceholder: 'Search title or author...',
  },
  settings: {
    title: 'Settings',
    sectionGeneral: 'General',
    sectionAppearance: 'Appearance',
    sectionReaderDefaults: 'Reader Defaults',
    sectionAccessibility: 'Accessibility',
    languageLabel: 'Language',
    languageSubtitle: 'Choose interface language and text direction',
    dailyGoalLabel: 'Daily Reading Goal',
    dailyGoalSubtitle: '{{minutes}} min/day',
    tapZonesLabel: 'Edge Tap Zones',
    tapZonesSubtitle: 'Tap left or right screen edges to turn pages',
    tapZonesSwapLabel: 'Swap Tap Sides',
    tapZonesSwapSubtitle: 'Left side advances forward, right side goes back',
    tapZonesWidthLabel: 'Tap Zone Width',
    resetReaderDefaults: 'Reset Reader Appearance Defaults',
    welcomeGuide: 'Welcome to Lirune Guide',
  },
  statistics: {
    title: 'Reading Statistics',
    subtitle: 'Your reading activity stays on this device',
    dailyGoalTitle: 'Daily reading goal',
    dailyGoalProgress: '{{today}} / {{goal}} min today',
    dailyGoalReachedToast: 'Daily reading goal reached',
    readingTime: 'Reading time',
    currentStreak: 'Current streak',
    bestStreak: 'Best streak',
    finishedYearAll: 'Finished (year / all)',
    pagesToday30d: 'Pages today / 30d',
    wordsToday: 'Words today',
    last30Days: 'Last 30 days',
    todayPrefix: 'Today: {{duration}}',
    dayStreak_one: '{{count}} day',
    dayStreak_other: '{{count}} days',
  },
  reader: {
    previousPage: 'Previous page',
    nextPage: 'Next page',
    toggleControls: 'Toggle reader controls',
    sleepTimer: 'Sleep Timer',
    sleepTimerOff: 'Off',
    sleepTimerEndOfChapter: 'End of chapter',
    warmFilter: 'Warm Reading Light',
    warmFilterIntensity: 'Warmth intensity',
    warmFilterSchedule: 'Night Schedule',
  },
};
