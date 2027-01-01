/**
 * What's new: the notes the app shows once after an update, and anytime from Settings → Help.
 *
 * When cutting a release, add an entry for its version at the top. Mark a release of small fixes with `fixes: true`:
 * it joins the history but doesn't open the window by itself. A version without an entry shows nothing.
 * Keep each item to a sentence or two, about what people notice, not how it works.
 *
 * Each title and text has English, and Turkish, Sorani and Arabic where written. A language left out shows the English.
 * Name panels and settings the way that language's UI table (src/shared/i18n) names them. Keep brand names, key names
 * and version numbers in Latin script, with Western digits.
 */

import type { Lang } from './i18n'

/** A note's text in each language. English is required; the others fall back to it. */
export type LocalText = { en: string } & Partial<Record<Exclude<Lang, 'en'>, string>>

/** The text in `lang`, or the English when that language hasn't been written. */
export function localText(t: LocalText, lang: Lang): string {
  return t[lang] || t.en
}

export interface ReleaseNote {
  version: string
  /** Only small fixes: listed in the history, but doesn't open the window on its own. */
  fixes?: boolean
  items: {
    /** One of the overlay's icon names. */
    icon: string
    title: LocalText
    text: LocalText
    /** A panel that shows the feature, so the note can offer to open it. */
    panel?: 'eq' | 'lyrics' | 'room' | 'stats' | 'themes' | 'shortcuts' | 'settings'
  }[]
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '1.0.0',
    items: [
      {
        icon: 'queue',
        title: {
          en: 'Your queue in full screen',
          tr: 'Tam ekranda sıranız',
          ckb: 'ڕیزەکەت لە پڕ بە شاشەدا',
          ar: 'قائمة انتظارك في ملء الشاشة',
        },
        text: {
          en: 'Queue, Search and Room now open beside the lyrics, so you can pick what plays next without leaving full screen. Shuffle and repeat are there too.',
          tr: 'Sıra, Ara ve Oda artık sözlerin yanında açılıyor; sırada ne çalacağını tam ekrandan çıkmadan seçebilirsiniz. Karıştırma ve tekrar da orada.',
          ckb: 'ڕیز، گەڕان و ژوور ئێستا لە تەنیشت دەقەکە دەکرێنەوە، بۆیە دەتوانیت بەبێ دەرچوون لە پڕ بە شاشە گۆرانیی دواتر هەڵبژێریت. تێکەڵکردن و دووبارەکردنەوەش لەوێن.',
          ar: 'تفتح الآن قائمة الانتظار والبحث والغرفة بجانب الكلمات، فتختار ما يُشغّل تاليًا دون الخروج من ملء الشاشة. والترتيب العشوائي والتكرار هناك أيضًا.',
        },
        panel: 'lyrics',
      },
      {
        icon: 'search',
        title: {
          en: 'Search without leaving the song',
          tr: 'Şarkıdan ayrılmadan arayın',
          ckb: 'بگەڕێ بەبێ ئەوەی گۆرانییەکە بەجێبهێڵیت',
          ar: 'ابحث دون مغادرة الأغنية',
        },
        text: {
          en: 'Find songs, albums and playlists in full screen, then play them or add them to the queue. Your own playlists are there before you type.',
          tr: 'Tam ekranda şarkı, albüm ve çalma listesi bulun; çalın ya da sıraya ekleyin. Yazmaya başlamadan önce kendi çalma listeleriniz görünür.',
          ckb: 'لە پڕ بە شاشەدا گۆرانی، ئەلبووم و لیست بدۆزەوە، پاشان لێیان بدە یان زیادیان بکە بۆ ڕیزەکە. پێش نووسین لیستەکانی خۆت لەوێن.',
          ar: 'اعثر على الأغاني والألبومات وقوائم التشغيل في ملء الشاشة، ثم شغّلها أو أضفها إلى قائمة الانتظار. وتظهر قوائم التشغيل الخاصة بك قبل أن تكتب.',
        },
        panel: 'lyrics',
      },
      {
        icon: 'people',
        title: {
          en: 'The room’s last 5 songs',
          tr: 'Odanın son 5 şarkısı',
          ckb: 'دوایین 5 گۆرانیی ژوورەکە',
          ar: 'آخر 5 أغانٍ في الغرفة',
        },
        text: {
          en: 'Listening rooms remember the last 5 songs for everyone, even those who join late. Press + to add one again.',
          tr: 'Dinleme odaları son 5 şarkıyı herkes için saklıyor, sonradan katılanlar için de. Birini yeniden eklemek için + düğmesine basın.',
          ckb: 'ژوورەکانی گوێگرتن دوایین 5 گۆرانی بۆ هەمووان هەڵدەگرن، تەنانەت بۆ ئەوانەش کە درەنگ بەشدار دەبن. بۆ دووبارە زیادکردنی یەکێکیان + دابگرە.',
          ar: 'تحتفظ غرف الاستماع بآخر 5 أغانٍ للجميع، حتى لمن ينضم متأخرًا. اضغط + لإضافة إحداها من جديد.',
        },
        panel: 'room',
      },
      {
        icon: 'reset',
        title: {
          en: 'Smoother updates',
          tr: 'Daha sorunsuz güncellemeler',
          ckb: 'نوێکردنەوەی ئاسانتر',
          ar: 'تحديثات أكثر سلاسة',
        },
        text: {
          en: 'From the next update on, YouputDesk keeps its update window open until the new version is up, and big updates download faster. Changing songs quickly no longer jumps back to an earlier one.',
          tr: 'Bir sonraki güncellemeden itibaren YouputDesk, yeni sürüm açılana kadar güncelleme penceresini açık tutuyor ve büyük güncellemeler daha hızlı iniyor. Hızlıca şarkı değiştirmek artık önceki bir şarkıya geri döndürmüyor.',
          ckb: 'لە نوێکردنەوەی داهاتووەوە، YouputDesk پەنجەرەی نوێکردنەوەکە بە کراوەیی دەهێڵێتەوە تا وەشانە نوێیەکە دەکرێتەوە، و نوێکردنەوە گەورەکان خێراتر دادەبەزن. گۆڕینی خێرای گۆرانی چیتر ناتگەڕێنێتەوە بۆ گۆرانییەکی پێشتر.',
          ar: 'بدءًا من التحديث القادم، يُبقي YouputDesk نافذة التحديث مفتوحة حتى يفتح الإصدار الجديد، وتُنزَّل التحديثات الكبيرة أسرع. ولم يعد تغيير الأغاني بسرعة يعيدك إلى أغنية سابقة.',
        },
      },
    ],
  },
  {
    version: '0.9.0',
    items: [
      {
        icon: 'lyrics',
        title: {
          en: 'A new look for lyrics',
          tr: 'Sözlere yeni bir görünüm',
          ckb: 'ڕووی نوێی دەقی گۆرانی',
          ar: 'مظهر جديد للكلمات',
        },
        text: {
          en: 'Words fill as they’re sung, the current line stands out, and the background takes its colours from the album cover. Full screen now shows the cover, a seek bar and the controls beside the lyrics.',
          tr: 'Kelimeler söylendikçe doluyor, çalan satır öne çıkıyor ve arka plan renklerini albüm kapağından alıyor. Tam ekranda artık sözlerin yanında kapak, ilerleme çubuğu ve oynatma düğmeleri var.',
          ckb: 'وشەکان لەگەڵ وتنیاندا پڕ دەبنەوە، دێڕی ئێستا دیارترە، و پاشبنەما ڕەنگەکانی لە بەرگی ئەلبومەکە وەردەگرێت. لە پڕ بە شاشەدا ئێستا بەرگەکە، هێڵی شوێنی گۆرانی و دوگمەکانی لێدان لە تەنیشت دەقەکەن.',
          ar: 'تمتلئ الكلمات مع غنائها، ويبرز السطر الحالي، وتأخذ الخلفية ألوانها من غلاف الألبوم. وفي ملء الشاشة يظهر الآن الغلاف وشريط التقديم وأزرار التشغيل بجانب الكلمات.',
        },
        panel: 'lyrics',
      },
      {
        icon: 'reset',
        title: {
          en: 'Lyrics don’t stay stuck',
          tr: 'Sözler artık takılı kalmıyor',
          ckb: 'دەقی گۆرانی چیتر گیر نابێت',
          ar: 'الكلمات لا تعلق بعد الآن',
        },
        text: {
          en: 'Scroll ahead as far as you like: the lyrics go back to the current line on their own, or when you press “Back to current line”. A new Reload button looks the lyrics up again.',
          tr: 'İstediğiniz kadar ileri kaydırın: sözler kendiliğinden ya da “Çalan satıra dön” düğmesine basınca çalan satıra döner. Yeni “Sözleri yeniden yükle” düğmesi sözleri yeniden arar.',
          ckb: 'چەندت دەوێت بۆ پێشەوە بڕۆ: دەقەکە خۆی دەگەڕێتەوە بۆ دێڕی ئێستا، یان بە دوگمەی «گەڕانەوە بۆ دێڕی ئێستا». دوگمەی نوێی «دەقی گۆرانی دووبارە باربکەوە» دووبارە بەدوای دەقەکەدا دەگەڕێت.',
          ar: 'مرّر كما تشاء: تعود الكلمات إلى السطر الحالي تلقائيًا، أو بزر «العودة إلى السطر الحالي». ويبحث الزر الجديد «إعادة تحميل الكلمات» عن الكلمات من جديد.',
        },
        panel: 'lyrics',
      },
      {
        icon: 'people',
        title: {
          en: 'Catch up with the room',
          tr: 'Odaya yetişin',
          ckb: 'بگەڕێوە لای ژوورەکە',
          ar: 'الحق بالغرفة',
        },
        text: {
          en: 'If your connection can’t keep up in a listening room, YouputDesk now tells you, and Catch up takes you back to where everyone is.',
          tr: 'Bir dinleme odasında bağlantınız geride kalırsa YouputDesk artık bunu söylüyor; “Odaya dön” sizi herkesin olduğu yere götürüyor.',
          ckb: 'ئەگەر لە ژوورێکی گوێگرتندا هێڵەکەت دوا بکەوێت، YouputDesk ئێستا پێت دەڵێت، و «پێگەیشتنەوە» دەتباتەوە ئەو شوێنەی هەمووانی لێن.',
          ar: 'إذا تأخر اتصالك في إحدى غرف الاستماع، يخبرك YouputDesk الآن بذلك، وزر «اللحاق» يعيدك إلى حيث وصل الجميع.',
        },
        panel: 'room',
      },
    ],
  },
  {
    version: '0.8.0',
    items: [
      {
        icon: 'stats',
        title: {
          en: 'Listening stats',
          tr: 'Dinleme istatistikleri',
          ckb: 'ئاماری گوێگرتن',
          ar: 'إحصاءات الاستماع',
        },
        text: {
          en: 'See your top songs, top artists and listening time by week, month and year, and make a recap card to share. It’s off until you start it, and your history stays on this PC.',
          tr: 'En çok dinlediğiniz şarkıları ve sanatçıları, dinleme sürenizi haftalık, aylık ve yıllık olarak görün; paylaşmak için bir özet kartı oluşturun. Siz başlatana kadar kapalıdır ve geçmişiniz bu bilgisayarda kalır.',
          ckb: 'ئەو گۆرانی و هونەرمەندانەی زۆرترین گوێت لێ گرتوون و کاتی گوێگرتنت بەپێی هەفتە، مانگ و ساڵ ببینە، و کارتێکی پوختە بۆ هاوبەشکردن دروست بکە. تا خۆت دەستی پێنەکەیت کوژاوەیە، و مێژووەکەت لەسەر ئەم کۆمپیوتەرە دەمێنێتەوە.',
          ar: 'اعرض أكثر الأغاني والفنانين استماعًا ووقت استماعك حسب الأسبوع والشهر والسنة، وأنشئ بطاقة ملخّص للمشاركة. تبقى الإحصاءات متوقفة حتى تبدأها، ويبقى سجلّك على هذا الكمبيوتر.',
        },
        panel: 'stats',
      },
      {
        icon: 'settings',
        title: {
          en: 'One window for your options',
          tr: 'Seçenekleriniz tek pencerede',
          ckb: 'یەک پەنجەرە بۆ هەموو هەڵبژاردەکان',
          ar: 'نافذة واحدة لكل الخيارات',
        },
        text: {
          en: 'Equalizer, Themes, Shortcuts and Settings now open in a larger window. Find them all under the gear at the top. Lyrics and Room keep their own buttons.',
          tr: 'Ekolayzer, temalar, kısayollar ve ayarlar artık daha büyük bir pencerede açılıyor. Hepsi üstteki dişli simgesinin altında. Şarkı sözleri ve oda kendi düğmelerini koruyor.',
          ckb: 'ئیکوالایزەر، ڕووکارەکان، کورتبڕەکان و ڕێکخستنەکان ئێستا لە پەنجەرەیەکی گەورەتردا دەکرێنەوە. هەموویان لەژێر ئایکۆنی چەرخەکەی سەرەوەدان. دەقی گۆرانی و ژوور دوگمەی خۆیان هەیە.',
          ar: 'يُفتح الآن معادل الصوت والسمات والاختصارات والإعدادات في نافذة أكبر. تجدها كلها تحت رمز الترس في الأعلى. وتحتفظ الكلمات والغرفة بزرّيهما.',
        },
        panel: 'settings',
      },
    ],
  },
  {
    version: '0.7.1',
    fixes: true,
    items: [
      {
        icon: 'people',
        title: {
          en: 'Skipping works again in rooms',
          tr: 'Odalarda atlama yeniden çalışıyor',
          ckb: 'تێپەڕاندن لە ژوورەکاندا دیسان کار دەکات',
          ar: 'التخطي يعمل من جديد في الغرف',
        },
        text: {
          en: 'With the new player, YouTube Music’s own buttons for skipping, going back, pausing and seeking work in listening rooms again. The ones that aren’t yours to use are dimmed and say why.',
          tr: 'Yeni oynatıcıda YouTube Music’in atlama, geri dönme, duraklatma ve ileri-geri sarma düğmeleri dinleme odalarında yeniden çalışıyor. Kullanma izniniz olmayan düğmeler soluk görünüyor ve nedenini gösteriyor.',
          ckb: 'لە لێدەرە نوێیەکەدا، دوگمەکانی YouTube Music بۆ تێپەڕاندن، گەڕانەوە، ڕاگرتن و چوونە پێش و دواوە لە گۆرانییەکەدا دیسان لە ژوورەکانی گوێگرتندا کار دەکەن. ئەو دوگمانەی بۆ تۆ نین کاڵ دەبنەوە و هۆکارەکەی پیشان دەدەن.',
          ar: 'في المشغّل الجديد، عادت أزرار YouTube Music للتخطي والرجوع والإيقاف المؤقت والتقديم والإرجاع تعمل في غرف الاستماع. والأزرار التي لا يحق لك استخدامها تظهر باهتة وتوضّح السبب.',
        },
        panel: 'room',
      },
    ],
  },
  {
    version: '0.7.0',
    items: [
      {
        icon: 'globe',
        title: {
          en: 'YouputDesk in your language',
          tr: 'YouputDesk kendi dilinizde',
          ckb: 'YouputDesk بە زمانی خۆت',
          ar: 'YouputDesk بلغتك',
        },
        text: {
          en: 'YouputDesk’s own panels, menus and messages now also come in Turkish, Kurdish (Sorani) and Arabic, and Kurdish and Arabic read right to left. It follows YouTube Music’s language unless you pick one in Settings → Language.',
          tr: 'YouputDesk’in kendi panelleri, menüleri ve mesajları artık Türkçe, Kürtçe (Sorani) ve Arapça da var; Kürtçe ve Arapça sağdan sola okunuyor. Ayarlar → Dil bölümünden bir dil seçmezseniz YouTube Music’in dilini kullanır.',
          ckb: 'پانێڵ و مێنیو و پەیامەکانی YouputDesk ئێستا بە تورکی، کوردی (سۆرانی) و عەرەبیش هەن، و کوردی و عەرەبی لە ڕاستەوە بۆ چەپ دەخوێنرێنەوە. ئەگەر لە ڕێکخستنەکان ← زمان زمانێک هەڵنەبژێریت، زمانی YouTube Music بەکاردێت.',
          ar: 'أصبحت لوحات YouputDesk وقوائمه ورسائله متوفرة أيضًا بالتركية والكردية (السورانية) والعربية، وتُقرأ الكردية والعربية من اليمين إلى اليسار. يتبع YouputDesk لغة YouTube Music ما لم تختر لغة من الإعدادات ← اللغة.',
        },
        panel: 'settings',
      },
    ],
  },
  {
    version: '0.6.1',
    items: [
      {
        icon: 'play',
        title: {
          en: 'The new player for everyone',
          tr: 'Herkese yeni oynatıcı',
          ckb: 'لێدەری نوێ بۆ هەمووان',
          ar: 'المشغّل الجديد للجميع',
        },
        text: {
          en: 'YouputDesk now uses YouTube Music’s new player, with the controls in the middle, even if YouTube Music gave you the classic one. To switch back, set Settings → Player layout to YouTube Music’s choice.',
          tr: 'YouputDesk artık, YouTube Music size klasik oynatıcıyı verse bile, YouTube Music’in kontrolleri ortada olan yeni oynatıcısını kullanıyor. Eskisine dönmek için Ayarlar → Oynatıcı düzeni ayarını “YouTube Music’e göre” yapın.',
          ckb: 'YouputDesk ئێستا لێدەرە نوێیەکەی YouTube Music بەکاردەهێنێت کە دوگمەکانی لە ناوەڕاستدان، تەنانەت ئەگەر YouTube Music لێدەرە کۆنەکەت پیشان بدات. بۆ گەڕانەوە، لە ڕێکخستنەکان ← شێوازی لێدەر، «بەپێی YouTube Music» هەڵبژێرە.',
          ar: 'يستخدم YouputDesk الآن مشغّل YouTube Music الجديد مع أزرار التحكم في المنتصف، حتى لو أعطاك YouTube Music المشغّل الكلاسيكي. للعودة إليه، اضبط الإعدادات ← تخطيط المشغّل على «حسب YouTube Music».',
        },
        panel: 'settings',
      },
      {
        icon: 'repeatOne',
        title: {
          en: 'Repeat one shows correctly',
          tr: '“Birini tekrarla” doğru görünüyor',
          ckb: '«دووبارەکردنەوەی یەک» ڕاست دەردەکەوێت',
          ar: '«تكرار أغنية واحدة» يظهر كما يجب',
        },
        text: {
          en: 'With the new player, Repeat one no longer shows as Repeat all, and Skip silence now starts the song again instead of moving on to the next one.',
          tr: 'Yeni oynatıcıda “Birini tekrarla” artık “Tümünü tekrarla” olarak görünmüyor; “Sondaki sessizliği atla” da sonraki şarkıya geçmek yerine şarkıyı baştan başlatıyor.',
          ckb: 'لە لێدەرە نوێیەکەدا، «دووبارەکردنەوەی یەک» چیتر وەک «دووبارەکردنەوەی هەموویان» دەرناکەوێت، و «تێپەڕاندنی بێدەنگیی کۆتایی» ئێستا گۆرانییەکە لە سەرەتاوە لێدەداتەوە، نەک گۆرانیی دواتر.',
          ar: 'في المشغّل الجديد، لم يعد «تكرار أغنية واحدة» يظهر كأنه «تكرار الكل»، وصار «تخطي الصمت في النهاية» يعيد الأغنية من بدايتها بدلًا من الانتقال إلى التالية.',
        },
      },
    ],
  },
  {
    version: '0.6.0',
    items: [
      {
        icon: 'people',
        title: {
          en: 'Listening Rooms',
          tr: 'Dinleme Odaları',
          ckb: 'ژوورەکانی گوێگرتن',
          ar: 'غرف الاستماع',
        },
        text: {
          en: 'Listen together with friends: start a room, share the Join button on your Discord status, and everyone hears the same song at the same moment, with a shared queue you control. Add songs, albums or whole playlists from YouTube Music’s menus, vote to skip when you can’t, and press Catch up after listening on your own.',
          tr: 'Arkadaşlarınızla birlikte dinleyin: bir oda açın, Discord durumunuzdaki “Odaya katıl” düğmesini paylaşın; herkes aynı şarkıyı aynı anda duyar, ortak sırayı siz yönetirsiniz. YouTube Music menülerinden şarkı, albüm ya da bütün bir çalma listesi ekleyin, atlayamadığınızda atlamak için oy verin, kendi başınıza dinledikten sonra “Odaya dön” düğmesine basın.',
          ckb: 'لەگەڵ هاوڕێکانت پێکەوە گوێ بگرە: ژوورێک دەست پێبکە، دوگمەی بەشداربوون لەسەر دۆخەکەت لە Discord هاوبەش بکە، و هەمووان هەمان گۆرانی لە هەمان کاتدا دەبیستن، لەگەڵ ڕیزێکی هاوبەش کە تۆ کۆنترۆڵی دەکەیت. گۆرانی، ئەلبووم یان تەواوی لیستی گۆرانی لە مێنیوەکانی YouTube Music زیاد بکە، کاتێک ناتوانیت تێیپەڕێنیت دەنگ بدە بۆ تێپەڕاندن، و دوای ئەوەی بە تەنیا گوێت گرت، کرتە لەسەر «پێگەیشتنەوە» بکە.',
          ar: 'استمع مع أصدقائك: أنشئ غرفة، وشارك زر الانضمام في حالتك على Discord، فيسمع الجميع الأغنية نفسها في اللحظة نفسها، مع قائمة انتظار مشتركة تتحكم بها. أضف أغاني أو ألبومات أو قوائم تشغيل كاملة من قوائم الخيارات في YouTube Music، وصوّت للتخطي حين لا يمكنك التخطي، واضغط «اللحاق» بعد الاستماع بمفردك.',
        },
        panel: 'room',
      },
    ],
  },
  {
    version: '0.5.5',
    fixes: true,
    items: [
      {
        icon: 'globe',
        title: {
          en: 'A clear offline screen',
          tr: 'Net bir çevrimdışı ekran',
          ckb: 'شاشەیەکی ڕوون بۆ بێ پەیوەندی',
          ar: 'شاشة واضحة لعدم الاتصال',
        },
        text: {
          en: 'Without a connection, YouputDesk now says you’re offline instead of showing a blank window, and reconnects by itself when you’re back online. The screen follows your system’s light or dark setting.',
          tr: 'Bağlantı yokken YouputDesk artık boş bir pencere göstermek yerine çevrimdışı olduğunuzu söylüyor ve yeniden çevrimiçi olduğunuzda kendiliğinden bağlanıyor. Ekran, sisteminizin açık ya da koyu ayarına uyuyor.',
          ckb: 'بەبێ پەیوەندی، YouputDesk ئێستا لەجیاتی پیشاندانی پەنجەرەیەکی بەتاڵ پێت دەڵێت کە پەیوەندیت پچڕاوە، و کاتێک پەیوەندی گەڕایەوە خۆی دووبارە پەیوەست دەبێتەوە. شاشەکە دۆخی ڕووناک یان تاریکی سیستەمەکەت پەیڕەو دەکات.',
          ar: 'عند انقطاع الاتصال، يخبرك YouputDesk الآن بأنك غير متصل بدلًا من عرض نافذة فارغة، ويعيد الاتصال تلقائيًا عند عودة الإنترنت. وتتبع الشاشة الوضع الفاتح أو الداكن في نظامك.',
        },
      },
      {
        icon: 'window',
        title: {
          en: 'The Linux AppImage no longer needs libfuse2',
          tr: 'Linux AppImage artık libfuse2 gerektirmiyor',
          ckb: 'AppImage بۆ Linux چیتر پێویستی بە libfuse2 نییە',
          ar: 'لم تعد نسخة AppImage على Linux تحتاج إلى libfuse2',
        },
        text: {
          en: 'It now runs on Ubuntu 22.04 and later, and other current distros, without installing FUSE 2 first.',
          tr: 'Artık önce FUSE 2 kurmadan Ubuntu 22.04 ve sonrasında, ayrıca diğer güncel dağıtımlarda çalışıyor.',
          ckb: 'ئێستا لەسەر Ubuntu 22.04 و دواتر، و دیسترۆ نوێیەکانی تر کار دەکات، بەبێ ئەوەی سەرەتا FUSE 2 دابمەزرێنیت.',
          ar: 'تعمل الآن على Ubuntu 22.04 وما بعده وعلى التوزيعات الحالية الأخرى، دون الحاجة إلى تثبيت FUSE 2 أولًا.',
        },
      },
    ],
  },
  {
    version: '0.5.4',
    fixes: true,
    items: [
      {
        icon: 'lyrics',
        title: {
          en: 'Lyrics start at the top',
          tr: 'Sözler en üstten başlıyor',
          ckb: 'دەقی گۆرانی لە سەرەوە دەست پێدەکات',
          ar: 'الكلمات تبدأ من الأعلى',
        },
        text: {
          en: 'Synced lyrics no longer open with an empty space above the first line.',
          tr: 'Eşzamanlı sözler artık ilk satırın üstünde boşlukla açılmıyor.',
          ckb: 'دەقی هاوکات چیتر بە بۆشاییەک لە سەرووی دێڕی یەکەمەوە ناکرێتەوە.',
          ar: 'لم تعد الكلمات المتزامنة تُفتح مع فراغ فوق السطر الأول.',
        },
        panel: 'lyrics',
      },
    ],
  },
  {
    version: '0.5.3',
    items: [
      {
        icon: 'bolt',
        title: {
          en: 'Faster long pages',
          tr: 'Uzun sayfalar daha hızlı',
          ckb: 'پەڕە درێژەکان خێراترن',
          ar: 'صفحات طويلة أسرع',
        },
        text: {
          en: 'Playlists and other long pages scroll smoothly again, and panels stay quick on them. YouTube Music kept hidden loading spinners turning, which made the page redraw all the time; YouputDesk now pauses them while they’re out of sight.',
          tr: 'Çalma listeleri ve diğer uzun sayfalar yine akıcı kaydırılıyor, paneller de bu sayfalarda hızlı kalıyor. YouTube Music gizli yükleme simgelerini döndürüp duruyordu ve sayfa sürekli yeniden çiziliyordu; YouputDesk artık bunları görünmezken durduruyor.',
          ckb: 'لیستی گۆرانی و پەڕە درێژەکانی تر دیسان بە نەرمی سکڕۆڵ دەکرێن، و پانێڵەکانیش لەسەریان خێرا دەمێننەوە. YouTube Music نیشانە شاراوەکانی بارکردنی هەر دەسووڕاند، ئەمەش وای دەکرد پەڕەکە بەردەوام دووبارە بکێشرێتەوە؛ ئێستا YouputDesk کاتێک دیار نین ڕایاندەگرێت.',
          ar: 'عادت قوائم التشغيل والصفحات الطويلة الأخرى إلى التمرير بسلاسة، وتبقى اللوحات سريعة فيها. كان YouTube Music يُبقي مؤشرات التحميل المخفية تدور، فيُعاد رسم الصفحة باستمرار؛ والآن يوقفها YouputDesk ما دامت غير ظاهرة.',
        },
      },
      {
        icon: 'lyrics',
        title: {
          en: 'Sharper lyrics',
          tr: 'Daha net sözler',
          ckb: 'دەقی گۆرانیی ڕوونتر',
          ar: 'كلمات أوضح',
        },
        text: {
          en: 'Synced lyrics no longer blur the lines away from the one being sung.',
          tr: 'Eşzamanlı sözlerde söylenen satırın dışındaki satırlar artık bulanıklaşmıyor.',
          ckb: 'لە دەقی هاوکاتدا، دێڕەکانی تر جگە لەو دێڕەی دەگوترێت چیتر لێڵ نابن.',
          ar: 'لم تعد الكلمات المتزامنة تُموّه الأسطر البعيدة عن السطر الذي يُغنّى.',
        },
        panel: 'lyrics',
      },
      {
        icon: 'note',
        title: {
          en: 'Your update history',
          tr: 'Güncelleme geçmişiniz',
          ckb: 'مێژووی نوێکردنەوەکانت',
          ar: 'سجل تحديثاتك',
        },
        text: {
          en: 'This window now lists everything since the version you had before, with earlier versions below.',
          tr: 'Bu pencere artık önceki sürümünüzden bu yana gelen her şeyi, altında da eski sürümleri listeliyor.',
          ckb: 'ئەم پەنجەرەیە ئێستا هەموو ئەو شتانەی لە وەشانی پێشووتەوە هاتوون پیشان دەدات، و وەشانە کۆنترەکانیش لە خوارەوە.',
          ar: 'تعرض هذه النافذة الآن كل ما تغيّر منذ إصدارك السابق، والإصدارات الأقدم تحتها.',
        },
      },
    ],
  },
  {
    version: '0.5.2',
    fixes: true,
    items: [
      {
        icon: 'sparkle',
        title: {
          en: 'Album art background fills the page',
          tr: '“Albüm kapağı arka planı” sayfayı dolduruyor',
          ckb: 'پاشبنەمای بەرگی ئەلبووم پەڕەکە پڕ دەکاتەوە',
          ar: 'خلفية غلاف الألبوم تملأ الصفحة',
        },
        text: {
          en: 'With Album art background on, the home page’s own header picture no longer covers the top of it.',
          tr: '“Albüm kapağı arka planı” açıkken ana sayfanın kendi başlık görseli artık sayfanın üstünü kapatmıyor.',
          ckb: 'کاتێک «پاشبنەمای بەرگی ئەلبووم» هەڵکراوە، وێنەی سەرەوەی خودی پەڕەی سەرەکی چیتر بەشی سەرەوەی داناپۆشێت.',
          ar: 'عند تفعيل «خلفية غلاف الألبوم»، لم تعد صورة رأس الصفحة الرئيسية نفسها تغطي أعلاها.',
        },
        panel: 'themes',
      },
    ],
  },
  {
    version: '0.5.1',
    fixes: true,
    items: [
      {
        icon: 'palette',
        title: {
          en: 'Themes reach the top of the page',
          tr: 'Temalar sayfanın en üstüne ulaşıyor',
          ckb: 'ڕووکارەکان دەگەنە سەرەوەی پەڕە',
          ar: 'السمات تصل إلى أعلى الصفحة',
        },
        text: {
          en: 'With a theme on, the top of the home, artist and album pages takes the theme colour too.',
          tr: 'Bir tema açıkken ana sayfa, sanatçı ve albüm sayfalarının üst kısmı da tema rengini alıyor.',
          ckb: 'کاتێک ڕووکارێک بەکاردێت، بەشی سەرەوەی پەڕەی سەرەکی و پەڕەکانی هونەرمەند و ئەلبوومیش ڕەنگی ڕووکارەکە وەردەگرن.',
          ar: 'عند تفعيل سمة، يأخذ أعلى الصفحة الرئيسية وصفحات الفنانين والألبومات لون السمة أيضًا.',
        },
        panel: 'themes',
      },
    ],
  },
  {
    version: '0.5.0',
    items: [
      {
        icon: 'play',
        title: {
          en: 'Smooth transitions',
          tr: 'Yumuşak geçişler',
          ckb: 'گواستنەوەی نەرم',
          ar: 'انتقالات سلسة',
        },
        text: {
          en: 'When one song leads into the next, it fades out and the next one fades in. Choose how long each fade takes in Settings → Playback.',
          tr: 'Bir şarkı sonrakine bağlanırken sesi yavaşça kısılır, sonraki şarkının sesi yavaşça açılır. Geçiş sürelerini Ayarlar → Oynatma bölümünde seçin.',
          ckb: 'کاتێک گۆرانییەک دەچێتە سەر گۆرانیی دواتر، دەنگی بە هێواشی کز دەبێت و دەنگی دواتر بە هێواشی بەرز دەبێتەوە. ماوەی هەریەکەیان لە ڕێکخستنەکان ← لێدان هەڵبژێرە.',
          ar: 'عندما تتصل أغنية بالتي تليها، يخفت صوتها تدريجيًا ويعلو صوت التالية. اختر مدة كل منهما في الإعدادات ← التشغيل.',
        },
        panel: 'settings',
      },
      {
        icon: 'next',
        title: {
          en: 'Skip silence at the end',
          tr: 'Sondaki sessizlik atlanıyor',
          ckb: 'تێپەڕاندنی بێدەنگیی کۆتایی',
          ar: 'تخطي الصمت في النهاية',
        },
        text: {
          en: 'When a song goes quiet in its last seconds, YouputDesk moves on instead of playing the silence.',
          tr: 'Bir şarkı son saniyelerinde sessizleşince YouputDesk sessizliği çalmak yerine sonrakine geçiyor.',
          ckb: 'کاتێک گۆرانییەک لە چرکە کۆتاییەکانیدا بێدەنگ دەبێت، YouputDesk لەجیاتی لێدانی بێدەنگییەکە دەچێتە سەر گۆرانیی دواتر.',
          ar: 'عندما تصمت الأغنية في ثوانيها الأخيرة، ينتقل YouputDesk إلى التالية بدلًا من تشغيل الصمت.',
        },
        panel: 'settings',
      },
      {
        icon: 'sparkle',
        title: {
          en: 'Gentle motion',
          tr: 'Hafif hareketler',
          ckb: 'جووڵەی سووک',
          ar: 'حركة لطيفة',
        },
        text: {
          en: 'Sections rise in as a page opens, covers lift under the pointer, and buttons give a little when pressed. Performance mode and Reduce motion turn it off.',
          tr: 'Sayfa açılırken bölümler yukarı kayarak belirir, kapaklar imlecin altında hafifçe kalkar, düğmeler basılınca hafifçe içeri gömülür. “Performans modu” ve “Hareketi azalt” bunu kapatır.',
          ckb: 'کاتێک پەڕەیەک دەکرێتەوە بەشەکان بەرز دەبنەوە، بەرگەکان لە ژێر نیشاندەردا کەمێک هەڵدەستن، و دوگمەکان کە دادەگیرێن کەمێک دەچنە ناوەوە. «دۆخی کارایی» و «کەمکردنەوەی جووڵە» دەیکوژێننەوە.',
          ar: 'تظهر الأقسام صاعدةً عند فتح الصفحة، وترتفع الأغلفة تحت المؤشر، وتغوص الأزرار قليلًا عند النقر عليها. ويوقفها «وضع الأداء» و«تقليل الحركة».',
        },
      },
      {
        icon: 'palette',
        title: {
          en: 'Cleaner themes',
          tr: 'Daha temiz temalar',
          ckb: 'ڕووکاری خاوێنتر',
          ar: 'سمات أنظف',
        },
        text: {
          en: 'The dark bands that repeated down some pages under a theme are gone.',
          tr: 'Tema açıkken bazı sayfalarda aşağı doğru tekrarlanan koyu şeritler artık yok.',
          ckb: 'ئەو هێڵە تاریکانەی لە ژێر ڕووکارێکدا بە درێژایی هەندێک پەڕە دووبارە دەبوونەوە نەماون.',
          ar: 'اختفت الأشرطة الداكنة التي كانت تتكرر على طول بعض الصفحات مع تفعيل سمة.',
        },
        panel: 'themes',
      },
      {
        icon: 'sparkle',
        title: {
          en: "What's new",
          tr: 'Yenilikler',
          ckb: 'چی نوێیە',
          ar: 'ما الجديد',
        },
        text: {
          en: 'This window. It shows up once after an update with new features, and anytime from Settings → Help.',
          tr: 'Bu pencere. Yeni özellik getiren bir güncellemeden sonra bir kez, istediğiniz zaman da Ayarlar → Yardım bölümünden açılır.',
          ckb: 'ئەم پەنجەرەیە. دوای نوێکردنەوەیەک کە شتی نوێی تێدابێت جارێک دەردەکەوێت، و هەر کاتێک بتەوێت لە ڕێکخستنەکان ← یارمەتی دەکرێتەوە.',
          ar: 'هذه النافذة. تظهر مرة واحدة بعد كل تحديث فيه ميزات جديدة، ويمكنك فتحها في أي وقت من الإعدادات ← المساعدة.',
        },
      },
    ],
  },
  {
    version: '0.4.0',
    items: [
      {
        icon: 'lyrics',
        title: {
          en: 'Word-by-word lyrics',
          tr: 'Kelime kelime sözler',
          ckb: 'دەقی وشە بە وشە',
          ar: 'الكلمات كلمةً بكلمة',
        },
        text: {
          en: 'For songs on Unison, a community lyrics database, each word lifts and glows as it’s sung.',
          tr: 'Topluluk söz veritabanı Unison’daki şarkılarda her kelime söylenirken yükselir ve parlar.',
          ckb: 'لە گۆرانییەکانی Unison، بنکەدراوەی دەقی گۆرانیی کۆمەڵگە، هەر وشەیەک لە کاتی گوتنیدا بەرز دەبێتەوە و دەدرەوشێتەوە.',
          ar: 'في الأغاني الموجودة على Unison، وهي قاعدة بيانات كلمات يديرها المجتمع، ترتفع كل كلمة وتتوهج لحظة غنائها.',
        },
        panel: 'lyrics',
      },
      {
        icon: 'lyrics',
        title: {
          en: 'Smoother line-by-line lyrics',
          tr: 'Daha akıcı satır satır sözler',
          ckb: 'دەقی دێڕ بە دێڕی نەرمتر',
          ar: 'كلمات أكثر سلاسة سطرًا بسطر',
        },
        text: {
          en: 'The line being sung lifts and glows.',
          tr: 'Söylenen satır yükselir ve parlar.',
          ckb: 'ئەو دێڕەی دەگوترێت بەرز دەبێتەوە و دەدرەوشێتەوە.',
          ar: 'يرتفع السطر الذي يُغنّى ويتوهج.',
        },
        panel: 'lyrics',
      },
    ],
  },
  {
    version: '0.3.0',
    items: [
      {
        icon: 'window',
        title: {
          en: 'Linux',
          tr: 'Linux',
          ckb: 'Linux',
          ar: 'Linux',
        },
        text: {
          en: 'YouputDesk now runs on Linux too, as an AppImage or a .deb package, on x64 and ARM64. Linux support is in beta.',
          tr: 'YouputDesk artık Linux’ta da çalışıyor: AppImage ya da .deb paketi olarak, x64 ve ARM64 üzerinde. Linux desteği beta aşamasında.',
          // \u200E (a left-to-right mark) keeps the dot of .deb in front of it in right-to-left text.
          ckb: 'YouputDesk ئێستا لەسەر Linuxیش کار دەکات، وەک AppImage یان پاکێجی \u200E.deb، لەسەر x64 و ARM64. پشتگیریی Linux هێشتا لە قۆناغی تاقیکردنەوەدایە.',
          ar: 'يعمل YouputDesk الآن على Linux أيضًا، كملف AppImage أو حزمة \u200E.deb، على x64 و ARM64. دعم Linux لا يزال تجريبيًا.',
        },
      },
    ],
  },
]

/** Compares dotted version numbers numerically: negative if a is older, 0 if equal, positive if newer. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d !== 0) return d
  }
  return 0
}

/**
 * Notes someone hasn't seen yet, newest first: everything after the version they last saw, up to the one running.
 * `seen` is empty for people who upgraded from before this window existed; they get this version's notes only.
 */
export function unseenNotes(notes: ReleaseNote[], current: string, seen: string): ReleaseNote[] {
  if (!seen) return notes.filter((n) => n.version === current)
  return notes.filter((n) => compareVersions(n.version, seen) > 0 && compareVersions(n.version, current) <= 0)
}

/** Whether to open the window at launch: something new since the version last seen, beyond small fixes. */
export function shouldShowNotes(notes: ReleaseNote[], current: string, seen: string): boolean {
  return unseenNotes(notes, current, seen).some((n) => !n.fixes)
}

/**
 * The window's history, newest first: `fresh` is everything since the version someone had before (shown as new),
 * `earlier` the versions before that. Opened again later, nothing is fresh and it's all history.
 */
export function notesHistory(notes: ReleaseNote[], current: string, seen: string): { fresh: ReleaseNote[]; earlier: ReleaseNote[] } {
  const upToNow = notes.filter((n) => compareVersions(n.version, current) <= 0)
  const fresh = unseenNotes(notes, current, seen)
  return { fresh, earlier: upToNow.filter((n) => !fresh.includes(n)) }
}
