import { formatNumber, plural } from './format'
import type { Messages } from './index'

const num = (n: number): string => formatNumber('ar', n)

/** The noun forms a count takes: one and two stand alone ("أغنية واحدة", "أغنيتان"), the rest follow the number. */
interface Counted {
  one: string
  two: string
  /** 3 to 10 (and 103 to 110…): the plural, "3 أغانٍ". */
  few: string
  /** 11 to 99: the singular, accusative where it shows ("11 شخصًا"). */
  many: string
  /** 0, 100, 101…: the singular, genitive ("100 شخص"). Defaults to `many`. */
  other?: string
}
function counted(n: number, f: Counted): string {
  return plural('ar', n, {
    one: f.one,
    two: f.two,
    few: `${num(n)} ${f.few}`,
    many: `${num(n)} ${f.many}`,
    other: `${num(n)} ${f.other ?? f.many}`,
  })
}

/** "N songs" as the subject or on its own (nominative dual). */
const songs = (n: number): string => counted(n, { one: 'أغنية واحدة', two: 'أغنيتان', few: 'أغانٍ', many: 'أغنية' })
/** "N songs" after a preposition or a verbal noun such as إضافة (genitive dual). */
const songsOf = (n: number): string => counted(n, { one: 'أغنية واحدة', two: 'أغنيتين', few: 'أغانٍ', many: 'أغنية' })
/** After أول / آخر ("the first/last N songs"): "أول أغنية", "أول أغنيتين", "أول 3 أغانٍ", "أول 50 أغنية". */
const songsAfterOrdinal = (n: number): string => counted(n, { one: 'أغنية', two: 'أغنيتين', few: 'أغانٍ', many: 'أغنية' })
/** "N more songs" after إضافة: "أغنية أخرى", "أغنيتين أخريين", "3 أغانٍ أخرى", "50 أغنية أخرى". */
const moreSongs = (n: number): string => counted(n, { one: 'أغنية أخرى', two: 'أغنيتين أخريين', few: 'أغانٍ أخرى', many: 'أغنية أخرى' })
/** "N seconds" after كل or بعد (genitive): "كل ثانية", "بعد ثانيتين", "كل 5 ثوانٍ", "بعد 11 ثانية". */
const secondsOf = (n: number): string => counted(n, { one: 'ثانية', two: 'ثانيتين', few: 'ثوانٍ', many: 'ثانية' })

/** Spoken seconds for a value that arrives already formatted ("3", "1.5"). Whole numbers take their plural form. */
function spokenSeconds(n: string): string {
  const v = Number(n.replace(/,/g, ''))
  if (!Number.isInteger(v)) return `${n} ثانية`
  return plural('ar', v, { one: 'ثانية واحدة', two: 'ثانيتان', few: `${n} ثوانٍ`, many: `${n} ثانية`, other: `${n} ثانية` })
}

/**
 * Arabic (written right to left), Modern Standard Arabic as app interfaces use it. Counts take Arabic's six plural
 * forms through `counted`, with the dual in the case the sentence needs. Runtime names never take a suffix or the
 * article: they stand alone, in «», or after a noun ("إعلان X"). Menu paths use ← (U+2190). `\u200E` keeps the dot
 * of `.deb` on its left. Discord has no Arabic interface, so its own setting keeps its English name.
 */
export const ar: Messages = {
  common: {
    close: 'إغلاق',
    cancel: 'إلغاء',
    show: 'إظهار',
    open: 'فتح',
    reset: 'إعادة تعيين',
    play: 'تشغيل',
    on: 'مفعّل',
    off: 'متوقف',
    percent: (n: string) => `${n}%`,
    performanceMode: 'وضع الأداء',
    performanceHint: 'يوقف التمويه والحركات والمؤثرات المرئية',
  },

  privacy: {
    discord: {
      title: 'إظهار ما أستمع إليه على Discord',
      hint: 'تظهر الأغنية والفنان والغلاف في ملفك الشخصي على Discord ليراها أصدقاؤك',
    },
    lyrics: {
      title: 'الكلمات عبر الإنترنت',
      hint: 'يبحث عن الكلمات على lrclib.net، الذي يتلقى عنوان الأغنية واسم الفنان (لا شيء عنك)',
    },
    lyricsFirstRun: {
      title: 'الكلمات عبر الإنترنت',
      hint: 'يبحث عن الكلمات على lrclib.net و unison.betterlyrics.org. يتلقى الموقعان عنوان الأغنية واسم الفنان ومعرّف الفيديو على YouTube، ولا شيء عنك.',
    },
    unison: {
      title: 'الكلمات كلمةً بكلمة (Unison)',
      hint: 'يبحث عن كلمات موقّتة كلمةً بكلمة على unison.betterlyrics.org، الذي يتلقى معرّف فيديو الأغنية على YouTube (لا شيء عنك)',
    },
    rooms: {
      title: 'غرف الاستماع',
      hint: 'استمع مع أصدقائك. تمرّ معرّفات الأغاني وعناوينها وقائمة انتظار الغرفة والاسم الذي تختاره عبر خادم غرف YouputDesk على Cloudflare، فقط أثناء وجودك في غرفة. لا يُحتفظ بشيء بعد انتهاء الغرفة',
    },
    stats: {
      title: 'إحصاءات الاستماع',
      hint: 'يحتفظ بسجل الأغاني التي تشغّلها من أجل لوحة «الإحصاءات». يبقى السجل على هذا الكمبيوتر',
    },
    updates: {
      title: 'التحديثات التلقائية',
      hint: 'يبحث على GitHub عن إصدارات جديدة ويثبّتها عند فتح التطبيق. يُنصح به: التحديثات تتضمن إصلاحات أمنية',
    },
  },

  settings: {
    language: {
      title: 'اللغة',
      hint: 'يتبع لغة YouTube Music ما لم تختر لغة.',
      auto: 'لغة YouTube Music',
    },
    playback: {
      title: 'التشغيل',
      smooth: {
        title: 'انتقالات سلسة',
        hint: 'عندما تتصل أغنية بالتي تليها، يخفت صوت الأولى تدريجيًا ويعلو صوت التالية. يبقى تخطي الأغنية فوريًا',
      },
      fadeOut: { title: 'خفوت الصوت', hint: 'المدة التي يستغرقها خفوت صوت الأغنية في نهايتها' },
      fadeIn: { title: 'ارتفاع الصوت', hint: 'المدة التي تستغرقها الأغنية التالية لتبلغ مستوى الصوت الكامل. عند 0 ث تبدأ بالصوت الكامل' },
      skipSilence: {
        title: 'تخطي الصمت في النهاية',
        hint: 'ينتقل إلى التالية بمجرد أن تصمت الأغنية في ثوانيها الأخيرة، بدلًا من تشغيل الصمت',
      },
      // ث is the usual short form of ثانية, so the short label needs no plural.
      seconds: (n: string) => `${n} ث`,
      secondsSpoken: (n: string) => spokenSeconds(n),
    },
    notifications: {
      title: 'الإشعارات',
      ads: { title: 'تنبيهات الإعلانات', hint: 'شريط وإشعار على سطح المكتب عند تشغيل إعلان، مع اختصار للتخطي ({keys})' },
      trackChange: {
        title: 'إشعارات «قيد التشغيل الآن»',
        hint: 'إشعار على سطح المكتب عند تغيّر الأغنية. يظهر فقط حين يكون YouputDesk مصغّرًا أو في علبة النظام أو خلف نوافذ أخرى',
      },
      test: { title: 'تجربة الإشعارات', button: 'إرسال إشعار تجريبي' },
      help: {
        linux: 'لا يظهر شيء؟ تحقق من إعدادات الإشعارات في سطح المكتب لديك، ومن وضع «عدم الإزعاج»',
        // Windows' own Arabic names: الإعدادات ← النظام ← الإعلامات.
        windows: 'لا يظهر شيء؟ تحقق من إعدادات Windows ← النظام ← الإعلامات، ومن وضع «عدم الإزعاج»',
      },
    },
    accessibility: {
      title: 'تسهيل الاستخدام',
      chime: {
        title: 'نغمة تخطي الإعلان',
        hint: (everySeconds: number, times: number) =>
          `يُصدر نغمة عندما يصبح تخطي الإعلان ممكنًا، ثم كل ${secondsOf(everySeconds)} (حتى ${counted(times, { one: 'مرة واحدة', two: 'مرتين', few: 'مرات', many: 'مرة' })}) إلى أن يُتخطّى`,
      },
      chimeVolume: { title: 'مستوى صوت النغمة', spoken: (percent: string) => `${percent} بالمئة` },
      scale: {
        title: 'حجم النص والواجهة',
        hint: 'يكبّر أو يصغّر YouTube Music ولوحات YouputDesk',
        option: (percent: string, isDefault: boolean) => `${percent}%${isDefault ? ' (افتراضي)' : ''}`,
      },
      contrast: { title: 'تباين عالٍ', hint: 'نص أسطع ولوحات غير شفافة وإطار تركيز أصفر عريض للوحة المفاتيح' },
      motion: { title: 'تقليل الحركة', hint: 'يوقف الحركات والانتقالات في كل مكان، بما في ذلك المشغّل المصغّر' },
      announce: {
        // تنبيهات, not إعلانات, which would read as "ads".
        title: 'تنبيهات قارئ الشاشة',
        hint: 'ينطق قارئ الشاشة تغيّر الأغنية ووقت إمكانية تخطي الإعلان (NVDA، Narrator، JAWS)',
      },
    },
    discord: {
      title: 'Discord',
      connected: 'متصل',
      waiting: 'بانتظار Discord…',
      hint: (privacyHint: string) =>
        `${privacyHint}. يتطلب تفعيل «Share your detected activities» في قسم «Activity Privacy» بإعدادات Discord`,
      switchLabel: 'حالتك على Discord',
      paused: { title: 'إبقاء الحالة أثناء الإيقاف المؤقت', hint: 'متوقف: تختفي الحالة عند الإيقاف المؤقت' },
    },
    privacyTitle: 'الخصوصية',
    noTracking: {
      title: 'بلا تتبّع',
      hint: 'لا يجمع YouputDesk أي بيانات تحليلية. خادمه الوحيد هو خادم الغرف، ولا يُستخدم إلا أثناء وجودك في غرفة استماع. تبقى إعداداتك وسجل الاستماع وذاكرة الكلمات المؤقتة وتسجيل دخولك إلى Google (مشفّرًا) على هذا الكمبيوتر',
      button: 'سياسة الخصوصية',
    },
    deleteData: {
      title: 'حذف كل بياناتي',
      hint: 'يسجّل خروجك من Google ويمحو الإعدادات والسمات والإعدادات المسبقة وسجل الاستماع وذاكرة الكلمات المؤقتة. ثم يُعاد تشغيل YouputDesk',
      ask: 'حذف…',
      confirm: 'حذف كل شيء',
    },
    window: {
      title: 'النافذة',
      tray: {
        title: 'متابعة التشغيل في علبة النظام عند الإغلاق',
        hint: 'انقر بزر الماوس الأيمن على أيقونة العلبة للخروج',
        label: 'الإغلاق إلى العلبة',
      },
      mini: { title: 'المشغّل المصغّر', hint: 'انقر بزر الماوس الأيمن على أيقونة العلبة، أو اضغط {keys}. اسحبه إلى أي مكان ليبقى فيه' },
      miniPosition: { title: 'موضع المشغّل المصغّر', hint: 'يعيده إلى مكانه فوق أيقونة العلبة' },
      layout: {
        title: 'تخطيط المشغّل',
        hint: 'يضع المشغّل الجديد أزرار التحكم في المنتصف. يسري التغيير في المرة القادمة التي يُحمَّل فيها YouTube Music',
        options: { new: 'الجديد (افتراضي)', auto: 'حسب YouTube Music' },
      },
    },
    help: {
      title: 'المساعدة',
      whatsNew: { title: 'ما الجديد', hint: 'ما الذي تغيّر في الإصدارات الأخيرة' },
      welcome: { title: 'جولة الترحيب', hint: 'تعرّف على ما يضيفه YouputDesk إلى YouTube Music' },
      shortcuts: { title: 'كل الاختصارات' },
      about: (version: string) => `YouputDesk ${version}`,
      signIn: 'خيارات تسجيل الدخول: اضغط Alt، ثم التطبيق ← هوية تسجيل الدخول',
    },
  },

  eq: {
    switchLabel: 'تشغيل/إيقاف معادل الصوت',
    preset: (name: string) => `الإعداد المسبق: ${name}`,
    custom: 'صوت مخصّص',
    off: 'متوقف: تسمع الصوت الأصلي',
    presets: 'الإعدادات المسبقة',
    presetNames: {
      Flat: 'مستوٍ',
      'Bass Boost': 'تعزيز الجهير',
      'Bass & Treble': 'جهير وحادّ',
      Vocal: 'الغناء',
      Rock: 'روك',
      Pop: 'بوب',
      Electronic: 'إلكتروني',
      'Hip-Hop': 'هيب هوب',
      Acoustic: 'أكوستيك',
      Classical: 'كلاسيكي',
      Jazz: 'جاز',
      Podcast: 'بودكاست',
      'Late Night': 'آخر الليل',
    },
    deletePreset: (name: string) => `حذف «${name}»`,
    resetBand: 'انقر نقرًا مزدوجًا لإعادة التعيين',
    band: (label: string) => `${label} Hz`,
    tone: {
      title: 'طابع الصوت',
      preamp: { title: 'التضخيم المسبق', hint: 'اخفضه إذا بدت النطاقات المعزَّزة خشنة' },
      bass: { title: 'تعزيز الجهير', hint: 'جهير أعمق' },
      normalize: { title: 'توحيد مستوى الصوت', hint: 'يُبقي الأغاني الهادئة والصاخبة بمستوى صوت متقارب' },
    },
    limiterNote: 'يمنع مُحدِّد مدمج التعزيزات الكبيرة من تشويه الصوت. للحصول على أنقى صوت، اخفض التضخيم المسبق قليلًا.',
    noAudio: 'شغّل أغنية وسيبدأ معادل الصوت عمله تلقائيًا.',
    presetName: 'اسم الإعداد المسبق',
    save: 'حفظ',
    saveAs: 'حفظ كإعداد مسبق',
    nameTaken: 'هذا الاسم مستخدم لإعداد مسبق مدمج',
    saved: (name: string) => `تم حفظ الإعداد المسبق «${name}»`,
  },

  themes: {
    names: {
      original: 'YouTube Music',
      dynamic: 'غلاف الألبوم',
      amoled: 'AMOLED',
      midnight: 'منتصف الليل',
      sakura: 'ساكورا',
      forest: 'الغابة',
      sunset: 'الغروب',
      violet: 'بنفسجي',
    },
    colors: { accent: 'لون التمييز', background: 'الخلفية', surface: 'اللوحات وشريط المشغّل', text: 'النص' },
    nameLabel: 'اسم السمة',
    myTheme: 'سمتي',
    livePreview: 'معاينة مباشرة',
    corners: { title: 'استدارة الزوايا', hint: 'غلاف الألبوم والبطاقات' },
    font: { title: 'الخط', default: 'خط YouTube Music الافتراضي' },
    saveTheme: 'حفظ السمة',
    saveChanges: 'حفظ التغييرات',
    edit: 'تعديل',
    delete: 'حذف',
    create: 'إنشاء سمة',
    effects: {
      title: 'التأثيرات',
      art: { title: 'خلفية غلاف الألبوم', hint: 'غلاف ناعم ومموّه خلف كل شيء' },
    },
    share: {
      title: 'مشاركة',
      paste: 'الصق JSON السمة هنا',
      import: 'استيراد',
      copy: 'نسخ السمة الحالية',
      importTheme: 'استيراد سمة',
    },
    saved: (name: string) => `تم حفظ السمة «${name}»`,
    deleted: (name: string) => `تم حذف «${name}»`,
    copied: 'تم نسخ السمة إلى الحافظة',
    imported: (name: string) => `تم استيراد «${name}»`,
    invalid: 'لا يبدو هذا سمة YouputDesk',
  },

  shortcuts: {
    lead: 'انقر على اختصار لتغييره. فعّل {global} ليعمل حتى عندما يكون YouputDesk في الخلفية.',
    globalName: 'عام',
    notSet: 'غير معيّن',
    recording: 'اضغط المفاتيح…',
    cancelHint: 'Esc للإلغاء',
    alsoUsed: (action: string) => `مستخدم أيضًا في «${action}»`,
    taken: 'يستخدم تطبيق آخر هذه المجموعة من المفاتيح',
    needsModifier: (superKey: string) => `تحتاج الاختصارات العامة إلى Ctrl أو Alt أو ${superKey}`,
    change: (action: string) => `تغيير اختصار «${action}»`,
    globalOn: 'عام: يعمل في كل مكان',
    globalOff: 'فقط عندما يكون YouputDesk في المقدمة',
    resetAll: 'استعادة الافتراضي',
    resetDone: 'أُعيدت الاختصارات إلى الافتراضي',
    groups: { playback: 'التشغيل', panels: 'اللوحات', app: 'التطبيق' },
    actions: {
      playPause: 'تشغيل / إيقاف مؤقت',
      next: 'الأغنية التالية',
      previous: 'الأغنية السابقة',
      volumeUp: 'رفع الصوت',
      volumeDown: 'خفض الصوت',
      seekForward: 'تقديم 10 ثوانٍ',
      seekBack: 'ترجيع 10 ثوانٍ',
      like: 'أعجبني',
      dislike: 'لم يعجبني',
      shuffle: 'ترتيب عشوائي',
      repeat: 'التكرار (متوقف / الكل / أغنية واحدة)',
      skipAd: 'تخطي الإعلان',
      toggleEq: 'تشغيل / إيقاف معادل الصوت',
      openEqualizer: 'فتح معادل الصوت',
      openLyrics: 'فتح الكلمات',
      fullLyrics: 'الكلمات بملء الشاشة',
      openThemes: 'فتح السمات',
      openShortcuts: 'تعديل الاختصارات',
      openSettings: 'فتح الإعدادات',
      openRoom: 'فتح غرفة الاستماع',
      openStats: 'فتح إحصاءات الاستماع',
      cheatSheet: 'قائمة الاختصارات',
      toggleWindow: 'إظهار / إخفاء النافذة',
      miniPlayer: 'المشغّل المصغّر',
    },
  },

  stats: {
    intro: {
      title: 'اعرف ما تستمع إليه',
      text: 'أكثر الأغاني والفنانين استماعًا، ووقت استماعك، وبطاقة ملخّص للمشاركة. يبدأ العدّ من لحظة تفعيله.',
      privacy: 'يبقى سجلّك على هذا الكمبيوتر. يمكنك حذفه في أي وقت.',
      start: 'بدء العدّ',
    },
    period: 'الفترة',
    periods: { week: '7 أيام', month: '30 يومًا', all: 'كل الأوقات' },
    hoursMinutes: (hours: string, minutes: string) => `${hours} س ${minutes} د`,
    minutes: (minutes: string) => `${minutes} د`,
    time: 'وقت الاستماع',
    plays: 'مرات التشغيل',
    songs: 'الأغاني',
    artists: 'الفنانون',
    topSongs: 'أكثر الأغاني استماعًا',
    topArtists: 'أكثر الفنانين استماعًا',
    playCount: (count: number) => counted(count, { one: 'مرة واحدة', two: 'مرتان', few: 'مرات', many: 'مرة' }),
    playSong: (title: string) => `تشغيل «${title}»`,
    empty: 'لم يُحتسب شيء بعد. تُحتسب الأغنية بعد 30 ثانية.',
    emptyPeriod: 'لم يُشغَّل شيء في هذه الفترة.',
    recapTitle: 'ملخّص استماعي',
    makeRecap: 'إنشاء بطاقة ملخّص',
    copyImage: 'نسخ الصورة',
    saveImage: 'حفظ الصورة',
    copied: 'تم نسخ الصورة',
    imageFailed: 'تعذّر إنشاء الصورة',
    history: 'السجل',
    clear: { title: 'حذف سجل الاستماع', hint: 'تبدأ إحصاءاتك من الصفر', confirm: 'حذف السجل' },
    cleared: 'تم حذف سجل الاستماع',
    clearFailed: 'تعذّر حذف السجل. حاول مرة أخرى',
  },

  toolbar: {
    label: 'YouputDesk',
    panels: { eq: 'معادل الصوت', lyrics: 'الكلمات', room: 'الغرفة', stats: 'الإحصاءات', themes: 'السمات', shortcuts: 'الاختصارات', settings: 'الإعدادات' },
    tip: (label: string, keys: string) => `${label} · ${keys}`,
    eqOn: 'معادل الصوت مفعّل',
    closeLabel: 'إغلاق (Esc)',
    closeTip: 'إغلاق · Esc',
  },

  ambient: {
    ad: {
      tag: 'إعلان',
      canSkip: 'يمكنك تخطي هذا الإعلان',
      skip: 'تخطي',
      soon: 'سيصبح التخطي متاحًا بعد لحظات',
    },
    away: {
      own: 'أنت تستمع بمفردك',
      paused: 'أوقفت التشغيل مؤقتًا بمفردك',
      outOfSync: 'غير متزامن مع الغرفة',
      catchUp: 'اللحاق',
    },
    wait: {
      label: 'الغرفة تنتظر',
      vote: (count: number, needed: number) => `التصويت للمتابعة (${num(count)} من ${num(needed)})`,
      continueWithout: (name: string) => `المتابعة دون ${name}`,
    },
    announce: {
      nowPlaying: (title: string, artist: string) => `قيد التشغيل الآن: ${title}${artist ? `، ${artist}` : ''}`,
      adSkippable: (keys: string) => (keys ? `يمكن تخطي الإعلان. اضغط ${keys}.` : 'يمكن تخطي الإعلان.'),
    },
  },

  modals: {
    privacy: {
      title: 'خصوصيتك',
      intro:
        'لا حسابات ولا تحليلات ولا تتبّع في YouputDesk. لا يذهب تسجيل دخولك إلى Google إلا إلى Google نفسها، ويُخزَّن مشفّرًا على هذا الكمبيوتر. هذه الميزات الاختيارية تتواصل مع خدمات أخرى:',
      choose: 'اختر ما تريد تفعيله',
      later: 'يمكنك تغيير هذه الخيارات في أي وقت من الإعدادات ← الخصوصية.',
      continue: 'متابعة',
    },
    welcome: {
      title: 'مرحبًا بك في YouputDesk',
      intro: 'كل ما يقدّمه YouTube Music، وهذه الإضافات أيضًا. تجدها في أي وقت في الأعلى، ومعظمها تحت رمز الترس.',
      shortcutsHint: 'اضغط {keys} في أي وقت لرؤية كل الاختصارات.',
      start: 'ابدأ الاستماع',
      features: {
        eq: { title: 'معادل الصوت', text: '10 نطاقات وإعدادات مسبقة وتعزيز للجهير ومُحدِّد يمنع التعزيزات من التشويه.' },
        lyrics: { title: 'الكلمات المتزامنة', text: 'تضيء الكلمات مع غنائها. انقر على سطر للانتقال إليه.' },
        themes: { title: 'السمات', text: 'غيّر ألوان التطبيق، أو دع غلاف الألبوم يختار الألوان.' },
        shortcuts: { title: 'الاختصارات', text: 'تحكّم في الموسيقى من أي تطبيق باختصارات عامة.' },
        adAlerts: { title: 'تنبيهات الإعلانات', text: 'اعرف متى يمكن تخطي الإعلان، وتخطَّه بمفتاح واحد.' },
        tray: {
          title: 'علبة النظام والمشغّل المصغّر',
          text: 'الإغلاق لا يوقف الموسيقى. انقر على أيقونة العلبة للعودة، أو انقر عليها بزر الماوس الأيمن لأزرار التحكم.',
        },
      },
    },
    whatsNew: {
      title: 'ما الجديد',
      label: 'ما الجديد في YouputDesk',
      history: 'سجل الإصدارات',
      version: (version: string) => `الإصدار ${version}`,
      newPill: 'جديد',
      fixesPill: 'إصلاحات',
      showMe: 'أرني',
      since: (version: string) => `كل الجديد منذ الإصدار ${version}`,
      current: (version: string) => `YouputDesk ${version}`,
      earlier: 'الإصدارات السابقة',
      fullNotes: 'ملاحظات الإصدار كاملة على GitHub',
      gotIt: 'فهمت',
    },
    cheatSheet: {
      title: 'اختصارات لوحة المفاتيح',
      globalTip: 'يعمل من أي تطبيق',
      globalNote: '{icon} = يعمل حتى عندما يكون YouputDesk في الخلفية',
      edit: 'تعديل الاختصارات',
    },
    songPrompt: {
      title: 'أنت في غرفة استماع',
      playForEveryone: 'تشغيل للجميع',
      addToQueue: 'إضافة إلى قائمة انتظار الغرفة',
      listenOwn: 'الاستماع بمفردي',
    },
  },

  lyrics: {
    jumpHere: 'انتقل إلى هنا',
    loading: 'جارٍ تحميل الكلمات',
    nothingPlaying: 'لا شيء قيد التشغيل',
    adWait: 'ستظهر الكلمات بعد الإعلان.',
    playSong: 'شغّل أغنية لترى كلماتها.',
    instrumental: 'هذه مقطوعة موسيقية بلا كلمات. استمتع!',
    offline: 'الكلمات عبر الإنترنت متوقفة. تفعيلها يرسل عنوان الأغنية واسم الفنان إلى lrclib.net، ومعرّف الفيديو على YouTube إلى unison.betterlyrics.org.',
    turnOn: 'تفعيل',
    ytmLyrics: 'كلمات YouTube Music',
    unreachable: 'تعذّر الوصول إلى خدمة الكلمات.',
    notFound: 'لم يُعثر على كلمات لهذه الأغنية.',
    tryAgain: 'إعادة المحاولة',
    notSynced: 'غير متزامنة',
    notSyncedOtherVersion: 'غير متزامنة: هذه الكلمات لنسخة أخرى من هذه الأغنية',
    textSize: 'حجم النص',
    backToLine: 'العودة إلى السطر الحالي',
    reload: 'إعادة تحميل الكلمات',
    fullScreen: 'الكلمات بملء الشاشة',
    playPause: 'تشغيل / إيقاف مؤقت',
    next: 'التالي',
    credit: {
      lrclib: 'الكلمات من LRCLIB · انقر على سطر للانتقال إليه',
      unison: 'الكلمات من {unison} · انقر على سطر للانتقال إليه',
      unisonBy: 'الكلمات من {unison} · أرسلها {name} · انقر على سطر للانتقال إليه',
    },
    unisonQuestion: {
      title: 'الكلمات كلمةً بكلمة',
      text: 'لدى Unison كلمات موقّتة كلمةً بكلمة لأغانٍ كثيرة. للبحث عنها، يرسل YouputDesk معرّف فيديو الأغنية على YouTube إلى unison.betterlyrics.org. لا شيء عنك.',
      turnOn: 'تفعيل',
      notNow: 'ليس الآن',
    },
  },

  toasts: {
    volume: (percent: string) => `مستوى الصوت ${percent}`,
    playFirst: 'شغّل أغنية أولًا',
    liked: 'تمت الإضافة إلى «الأغاني التي أعجبتني»',
    unliked: 'تمت الإزالة من «الأغاني التي أعجبتني»',
    disliked: 'تم وضع علامة «لم يعجبني»',
    undisliked: 'تمت إزالة «لم يعجبني»',
    repeatOne: 'تكرار أغنية واحدة',
    repeatAll: 'تكرار الكل',
    repeatOff: 'التكرار متوقف',
    shuffled: 'تم ترتيب قائمة الانتظار عشوائيًا',
    shuffleOn: 'الترتيب العشوائي مفعّل',
    shuffleOff: 'الترتيب العشوائي متوقف',
    noAd: 'لا يوجد إعلان قيد التشغيل',
    adSkipped: 'تم تخطي الإعلان',
    adNotSkippable: 'لا يمكن تخطي هذا الإعلان بعد',
    adFailed: 'تعذّر تخطي هذا الإعلان. جرّب زر «تخطي» في YouTube نفسه.',
    eqOn: 'معادل الصوت مفعّل',
    eqOff: 'معادل الصوت متوقف',
  },

  room: {
    modes: {
      accepted: {
        label: 'المستخدمون المقبولون فقط',
        hint: 'تُظهر حالتك على Discord زر الانضمام، وتسمح أنت أو مشرف بدخول كل شخص',
      },
      public: { label: 'عامة', hint: 'تُظهر حالتك على Discord زر الانضمام، ويدخل مباشرةً كل من ينقر عليه' },
      invite: {
        label: 'بالدعوة فقط',
        hint: 'لا زر انضمام على Discord. يدخل من لديهم رابط دعوتك مباشرةً، ويطلب الآخرون الانضمام',
      },
    },
    roles: { host: 'مضيف', officer: 'مشرف' },
    panel: {
      signedOutInvited: 'تمت دعوتك إلى غرفة استماع. تحتاج الغرف إلى حساب YouTube Music: سجّل الدخول، وستنضم مباشرةً بعد ذلك.',
      signedOut: 'تحتاج غرف الاستماع إلى حساب YouTube Music. سجّل الدخول لإنشاء غرفة أو الانضمام إلى واحدة.',
      signIn: 'تسجيل الدخول',
      roomsOffInvited: (hint: string) => `تمت دعوتك إلى غرفة استماع. فعّل الغرف للانضمام إليها. ${hint}.`,
      roomsOff: (title: string, hint: string) => `${title}. ${hint}.`,
      turnOnRooms: 'تفعيل الغرف',
      pending: 'بانتظار أن يسمح لك المضيف بالدخول…',
      connecting: 'جارٍ الاتصال…',
    },
    start: {
      title: 'غرفة استماع',
      invited: 'تمت دعوتك إلى غرفة استماع. أدخل الاسم الذي سيراه الآخرون، ثم انضم.',
      intro: 'استماع مشترك: يسمع الجميع الأغنية نفسها في اللحظة نفسها، كلٌّ من حسابه على YouTube Music.',
      nameTitle: 'اسمك في الغرف',
      nameHint: 'ما يراه الآخرون في الغرفة',
      namePlaceholder: 'اسمك',
      joining: 'جارٍ الانضمام…',
      join: 'الانضمام إلى الغرفة',
      notNow: 'ليس الآن',
      starting: 'جارٍ الإنشاء…',
      start: 'إنشاء غرفة',
      howToJoin: 'للانضمام إلى غرفة صديق، انقر «الانضمام إلى الغرفة» في حالته على Discord، أو افتح رابط دعوته.',
    },
    member: {
      reconnecting: 'يعيد الاتصال…',
      solo: 'بمفرده',
      inAd: 'في إعلان',
      you: (name: string) => `${name} (أنت)`,
      options: (name: string) => `خيارات ${name}`,
      makeOfficer: 'تعيين مشرفًا',
      removeOfficer: 'إلغاء الإشراف',
      kick: 'إزالة من الغرفة',
    },
    queue: {
      // "أضافها X" (X added it): the name follows the verb and takes nothing.
      byLine: (artist: string, by: string, isYou: boolean) => (by ? `${artist} · ${isYou ? 'أضفتها أنت' : `أضافها ${by}`}` : artist),
      moveUp: 'نقل لأعلى',
      moveDown: 'نقل لأسفل',
      remove: (title: string) => `إزالة «${title}»`,
      add: (title: string) => `إضافة «${title}» إلى قائمة انتظار الغرفة`,
    },
    controls: {
      shuffle: 'ترتيب عشوائي',
      repeatQueue: 'تكرار قائمة الانتظار',
      repeatOne: 'تكرار أغنية واحدة',
      voteSkip: (count: number, needed: number) => `التصويت للتخطي (${num(count)} من ${num(needed)})`,
    },
    add: {
      button: 'إضافة',
      playing: 'الأغنية قيد التشغيل',
      myQueue: (n: number) => `قائمة انتظاري (${songs(n)})`,
      queueEmpty: 'كانت قائمة انتظارك فارغة عند انضمامك',
      includePicks: 'تضمين اختيارات YouTube Music',
      tip: 'نصيحة: انقر بزر الماوس الأيمن على أي أغنية أو ألبوم أو قائمة تشغيل لإضافتها',
    },
    inRoom: {
      linkCopied: 'تم نسخ رابط الدعوة',
      linkFailed: 'تعذّر نسخ الرابط',
      head: (n: number) =>
        `الغرفة · ${counted(n, { one: 'مستمع واحد', two: 'مستمعان', few: 'مستمعين', many: 'مستمعًا', other: 'مستمع' })}`,
      reconnecting: 'جارٍ إعادة الاتصال…',
      invite: 'دعوة',
      leave: 'مغادرة',
      asking: 'طلبات الانضمام',
      letIn: 'السماح بالدخول',
      decline: 'رفض',
      settings: 'إعدادات الغرفة',
      whoCanJoin: 'من يمكنه الانضمام',
      everyoneControls: {
        title: 'يمكن للجميع التحكم',
        hint: 'متوقف: أنت وحدك تشغّل وتوقف مؤقتًا وتعيد الترتيب، ويمكن للمشرفين التخطي. يمكن للجميع دائمًا إضافة أغانٍ',
      },
      voting: {
        title: 'السماح للأعضاء بالتصويت',
        hint: 'يمكن للأعضاء الذين لا يستطيعون التخطي أو المتابعة دون أحد أن يصوّتوا لذلك. يُقبل التصويت بأكثر من نصفهم، وبصوتين على الأقل',
      },
      discordJoin: 'إظهار زر الانضمام في حالتك على Discord؟',
      turnOn: 'تفعيل',
      nowPlaying: 'قيد التشغيل الآن',
      nothingYet: 'لا شيء بعد. أضف أغنية لبدء الغرفة.',
      last: (n: number) => `آخر ${songsAfterOrdinal(n)}`,
      upNext: (n: number, max: number) => `التالي · ${num(n)} من ${num(max)}`,
      queueIsEmpty: 'قائمة الانتظار فارغة.',
    },
    notice: {
      next: 'يمكن للمضيف والمشرفين فقط التخطي في هذه الغرفة',
      previous: 'يمكن للمضيف فقط الرجوع في هذه الغرفة',
      seek: 'يمكن للمضيف فقط التقديم والترجيع في هذه الغرفة',
      shuffle: 'يمكن للمضيف فقط الترتيب العشوائي في هذه الغرفة',
      repeat: 'يمكن للمضيف فقط تغيير التكرار في هذه الغرفة',
      paused: 'أوقفت التشغيل مؤقتًا بمفردك. اضغط تشغيل للّحاق بالغرفة',
    },
    cantAdd: {
      noSong: 'شغّل أغنية أولًا',
      ad: 'انتظر حتى ينتهي الإعلان',
      notAddable: 'لا يمكن إضافة هذا إلى غرفة',
      live: 'لا يمكن إضافة البث المباشر إلى غرفة',
    },
    wait: {
      own: 'الجميع بانتظار إعلانك',
      // "إعلان X" (X's ad): the name follows the noun bare.
      line: (name: string, time: string, skip: string) => `بانتظار إعلان ${name} · ${time} · ${skip}`,
      skippableNow: 'يمكن تخطيه الآن',
      skippableIn: (n: number) => `يمكن تخطيه بعد ${secondsOf(n)}`,
      noSkip: 'لا يمكن تخطيه',
      spoken: (name: string) => `الغرفة بانتظار إعلان ${name}`,
    },
    adding: {
      queueFull: (max: number) => `قائمة انتظار الغرفة ممتلئة (${songs(max)}).`,
      already: 'هذه الأغاني موجودة بالفعل في قائمة انتظار الغرفة.',
      partial: (added: number, count: number, max: number) =>
        `تمت إضافة ${num(added)} من ${songsOf(count)}: قائمة انتظار الغرفة ممتلئة (${songs(max)}).`,
      song: (title: string) => `تمت إضافة «${title}» إلى الغرفة.`,
      list: (n: number) => `تمت إضافة ${songsOf(n)} إلى الغرفة.`,
      first: (n: number, title: string) => `تمت إضافة أول ${songsAfterOrdinal(n)} من «${title}».`,
      last: (n: number, title: string) => `تمت إضافة آخر ${songsAfterOrdinal(n)} من «${title}».`,
      next: (n: number, title: string) => `تمت إضافة ${moreSongs(n)} من «${title}».`,
      listFailed: 'تعذّر جلب أغاني قائمة التشغيل هذه من YouTube Music.',
      songFailed: 'تعذّر جلب هذه الأغنية من YouTube Music.',
      noSongs: 'لا توجد أغانٍ لإضافتها.',
      queueEmptyOnJoin: 'كانت قائمة انتظارك فارغة عند انضمامك.',
      offline: 'أنت غير متصل بالغرفة الآن. حاول مرة أخرى بعد قليل.',
      busy: 'لا تزال إضافة أغانيك الأخيرة جارية. حاول مرة أخرى بعد قليل.',
    },
    errors: {
      version: 'حدّث YouputDesk للانضمام إلى هذه الغرفة.',
      ended: 'انتهت هذه الغرفة.',
      full: (max: number) =>
        `هذه الغرفة ممتلئة (${counted(max, { one: 'شخص واحد', two: 'شخصان', few: 'أشخاص', many: 'شخصًا', other: 'شخص' })}).`,
      banned: 'لا يمكنك العودة إلى هذه الغرفة.',
      notAllowed: 'لا يمكنك فعل ذلك في هذه الغرفة.',
      queueFull: (max: number) => `قائمة انتظار الغرفة ممتلئة (${songs(max)}).`,
      generic: 'حدث خطأ ما. حاول مرة أخرى.',
      kicked: 'تمت إزالتك من الغرفة.',
      signedOut: 'سجّلت الخروج من YouTube Music، لذا غادرت الغرفة.',
      unavailable: 'غرف الاستماع غير متاحة في هذا الإصدار بعد.',
    },
    invite: {
      switchPrompt: 'هل تريد مغادرة هذه الغرفة والانضمام إلى الغرفة التي دُعيت إليها؟',
      join: 'انضمام',
    },
    cantPlay: 'هذه الأغنية غير متاحة في حسابك. ستعود إلى الغرفة مع الأغنية التالية.',
    menu: {
      add: 'إضافة إلى قائمة انتظار الغرفة',
      next50: 'إضافة 50 أخرى',
      first50Again: 'إضافة أول 50 مجددًا',
    },
    presence: {
      listen: 'الاستماع على YouTube Music',
      join: 'الانضمام إلى الغرفة',
    },
  },

  tray: {
    nothingPlaying: 'لا شيء قيد التشغيل',
    pause: 'إيقاف مؤقت',
    next: 'التالي',
    previous: 'السابق',
    like: 'أعجبني',
    removeLike: 'إزالة الإعجاب',
    miniPlayer: 'المشغّل المصغّر',
    show: 'إظهار YouputDesk',
    checkUpdates: 'التحقق من وجود تحديثات',
    restartToUpdate: (version: string) => `إعادة التشغيل للتحديث (${version})`,
    quit: 'خروج',
    ad: 'إعلان',
    hintTitle: 'التشغيل مستمر',
    hintWindows: 'يواصل YouputDesk التشغيل في علبة النظام. انقر بزر الماوس الأيمن على أيقونة العلبة للخروج.',
    hintLinux: 'يواصل YouputDesk التشغيل في علبة النظام. افتح قائمة أيقونة العلبة للخروج.',
  },

  menu: {
    app: 'التطبيق',
    reload: 'إعادة التحميل',
    devTools: 'إظهار/إخفاء أدوات المطوّر',
    edit: 'تحرير',
    undo: 'تراجع',
    redo: 'إعادة',
    cut: 'قص',
    copy: 'نسخ',
    paste: 'لصق',
    delete: 'حذف',
    selectAll: 'تحديد الكل',
    signInIdentity: 'هوية تسجيل الدخول',
    identities: {
      native: 'إعداد Electron الافتراضي (موصى به)',
      chrome: 'Chrome',
      firefox: 'Firefox (نافذة تسجيل الدخول فقط)',
    },
    deleteData: 'حذف كل بياناتي…',
    checkUpdates: 'التحقق من وجود تحديثات',
    quit: 'خروج',
  },

  dialogs: {
    ok: 'موافق',
    signInTitle: 'تسجيل الدخول باستخدام Google',
    deleteData: {
      title: 'حذف كل بياناتي',
      message: 'هل تريد حذف كل بياناتك في YouputDesk؟',
      detail: 'سيؤدي هذا إلى تسجيل خروجك من Google ومحو إعداداتك وسماتك وإعداداتك المسبقة وسجل الاستماع وذاكرة الكلمات المؤقتة. ثم يُعاد تشغيل YouputDesk.',
      confirm: 'حذف كل شيء',
    },
    sandbox: {
      message: 'يعمل YouputDesk دون بيئة العزل في Chromium',
      detail:
        'يمنع نظامك ما تحتاج إليه بيئة العزل، لذا بدأ ملف AppImage تشغيل YouputDesk من دونها. وبذلك تعمل صفحات الويب ' +
        'بحماية أقل. على Ubuntu و Debian و Mint، ثبّت حزمة \u200E.deb بدلًا منه: فهي تحافظ على بيئة العزل.',
      getDeb: 'تنزيل حزمة \u200E.deb',
    },
    updates: {
      readyMessage: (version: string) => `تحديث YouputDesk ${version} جاهز`,
      readyDetail: 'أعد التشغيل الآن للتحديث، أو سيُثبَّت التحديث في المرة القادمة التي تفتح فيها YouputDesk.',
      restartNow: 'إعادة التشغيل الآن',
      later: 'لاحقًا',
      portable: 'التحديثات تلقائية في النسخة المثبّتة فقط.',
      portableDetail: 'نزّل أحدث إصدار من github.com/roderio/youputdesk/releases.',
      off: 'التحديثات التلقائية متوقفة.',
      offDetail: 'فعّلها من الإعدادات ← الخصوصية.',
      upToDate: (version: string) => `لديك أحدث إصدار (${version}).`,
    },
  },

  notifications: {
    working: 'الإشعارات تعمل.',
    nowPlaying: (song: string) => `قيد التشغيل الآن: ${song}`,
    updateReadyTitle: 'التحديث جاهز',
    // Arabic first, so a notification that guesses its direction from the first letter reads right to left.
    updateReady: (version: string) => `سيُثبَّت YouputDesk ${version} في المرة القادمة التي تفتح فيها التطبيق. انقر لإعادة التشغيل الآن.`,
    downloadingTitle: 'جارٍ تنزيل التحديث',
    downloading: (version: string) => `جارٍ تنزيل YouputDesk ${version}. سنخبرك عندما يصبح جاهزًا.`,
    canSkipTitle: 'يمكنك تخطي هذا الإعلان',
    canSkipKeys: (keys: string) => `اضغط ${keys} أو انقر هنا للتخطي.`,
    canSkip: 'انقر هنا للتخطي.',
    adTitle: 'إعلان قيد التشغيل',
    adKeys: (keys: string) => `سنخبرك عندما يمكنك تخطيه (${keys}).`,
    ad: 'سنخبرك عندما يمكنك تخطيه.',
  },

  discord: {
    unknownSong: 'أغنية غير معروفة',
    unknownArtist: 'فنان غير معروف',
    waiting: (artist: string) => `بانتظار إعلان · ${artist}`,
    paused: (what: string) => `متوقف مؤقتًا · ${what}`,
  },

  mini: {
    windowTitle: 'مشغّل YouputDesk المصغّر',
    nothingPlaying: 'لا شيء قيد التشغيل',
    startSong: 'شغّل أغنية في YouputDesk',
    adPlaying: 'إعلان قيد التشغيل',
    adContinues: 'تُستأنف موسيقاك بعد الإعلان',
    open: 'فتح YouputDesk',
    keepOpen: 'إبقاء النافذة مفتوحة',
    keepOpenOn: 'إبقاء النافذة مفتوحة: مفعّل',
    seek: 'موضع التشغيل',
    shuffle: 'ترتيب عشوائي',
    previous: 'السابق',
    next: 'التالي',
    pause: 'إيقاف مؤقت',
    repeat: { off: 'التكرار: متوقف', one: 'التكرار: أغنية واحدة', all: 'التكرار: الكل' },
  },

  full: {
    queue: {
      title: 'قائمة الانتظار',
      which: 'قائمة الانتظار المعروضة',
      rooms: 'قائمة الغرفة',
      yours: 'قائمتك',
      upNext: (n: number) => `التالي · ${songs(n)}`,
      empty: 'لا شيء في قائمة الانتظار. شغّل أغنية لتبدأ قائمتك.',
      nothingAfter: 'لا شيء بعد هذه الأغنية.',
      saved: (n: number) => `حُفظت عند انضمامك · ${songs(n)}`,
      addAll: 'إضافة الكل إلى الغرفة',
      gone: 'لم تعد هذه الأغنية في قائمة انتظارك.',
    },
    search: {
      title: 'بحث',
      label: 'البحث في YouTube Music',
      placeholder: 'أغانٍ أو فنانون أو ألبومات',
      yourPlaylists: 'قوائم التشغيل الخاصة بك',
      signIn: 'سجّل الدخول لترى قوائم التشغيل الخاصة بك هنا.',
      noPlaylists: 'ليست لديك قوائم تشغيل بعد.',
      songs: 'الأغاني',
      lists: 'الألبومات وقوائم التشغيل',
      more: 'عرض المزيد',
      none: (query: string) => `لا نتائج لـ«${query}»`,
      failed: 'تعذّر جلب هذا من YouTube Music.',
      loading: 'جارٍ التحميل…',
      back: 'رجوع',
      open: (title: string) => `فتح «${title}»`,
      play: 'تشغيل',
      shuffle: 'ترتيب عشوائي',
      addToRoom: 'إضافة إلى الغرفة',
      playSong: (title: string) => `تشغيل «${title}»`,
      playForEveryone: (title: string) => `تشغيل «${title}» للجميع`,
      add: (title: string) => `إضافة «${title}» إلى قائمة انتظارك`,
      added: (title: string) => `تمت إضافة «${title}» إلى قائمة انتظارك.`,
      addFailed: 'تعذّرت إضافة هذه الأغنية إلى قائمة انتظارك.',
    },
  },

  offline: {
    heading: 'أنت غير متصل',
    line: 'يتعذّر على YouputDesk الوصول إلى YouTube Music. سيعيد الاتصال تلقائيًا فور عودتك إلى الإنترنت.',
    retry: 'إعادة المحاولة',
    connecting: 'جارٍ الاتصال…',
    connectingStatus: 'جارٍ الاتصال بخدمة YouTube Music…',
  },

  updater: {
    cardLabel: 'محدِّث YouputDesk',
    checking: 'جارٍ التحقق من وجود تحديثات…',
    downloading: (version: string) => `جارٍ تنزيل YouputDesk${version ? ` ${version}` : ''}`,
    installing: (version: string) => `جارٍ تثبيت YouputDesk${version ? ` ${version}` : ''}…`,
    backSoon: 'سيعود خلال ثوانٍ',
    opening: 'جارٍ فتح YouputDesk…',
    skip: 'التخطي هذه المرة',
    megabytes: (n: string) => `${n} MB`,
    megabytesOf: (done: string, total: string) => `${done} من ${total} MB`,
    perSecond: (n: string) => `${n} MB/s`,
    quips: {
      bass: 'جارٍ ضبط الجهير…',
      treble: 'جارٍ صقل الطبقات الحادة…',
      cables: 'جارٍ فك تشابك أسلاك السماعات…',
      vinyl: 'جارٍ تسخين أسطوانة الفينيل…',
      beat: 'جارٍ ضبط الإيقاع…',
      speakers: 'جارٍ نفض الغبار عن مكبرات الصوت…',
      fade: 'جارٍ البحث عن أنعم بداية تدريجية…',
    },
  },
}
