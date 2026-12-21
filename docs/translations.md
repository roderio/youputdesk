# Translation glossary: Turkish, Sorani, Arabic

The UI tables (`src/shared/i18n/tr.ts`, `ckb.ts`, `ar.ts`) and the "What's new" notes (`src/shared/whats-new.ts`) must use
these terms, so the app names things the same way everywhere. English lives in `src/shared/i18n/en.ts` and defines the shape.
Anything a table leaves out shows in English. Sorani and Arabic wording needs a native reviewer.

## Rules

- **Runtime names take no suffix.** Never attach a prefix or suffix to a name that is filled in at runtime (a user, a song,
  a room, a brand). Put the grammar on a common noun next to it, or reword. Examples: Turkish `ekleyen: X`, Sorani `X زیادی کردووە`,
  Arabic `أضافها X`, `إعلان X`. Avoid Arabic `بـ` and `لـ` before a brand.
- **Menu paths** use the arrow that points the reading way. Turkish uses `→` (U+2192). Sorani and Arabic use `←` (U+2190),
  never `→`, because the bidi algorithm does not mirror U+2192 and it would point against the reading order. Keep the steps in
  the same logical order as English (`الإعدادات ← التشغيل` = Settings → Playback). `tests/whats-new.test.ts` checks this.
- **`.deb` and other Latin tokens in right-to-left text:** put the invisible left-to-right mark before them, written as the
  visible escape `‎` in the source (`حزمة ‎.deb`), so the dot stays on the left.
- **Count parameters** (`n`, `count`, and the like) must use a name listed in `NUMBER_PARAMS` in `tests/i18n-tables.test.ts`,
  or be added there. Counts go through `plural(lang, …)`, and Arabic has six forms.
- **Brands stay in Latin:** YouputDesk, YouTube Music, Discord, LRCLIB, Unison, AMOLED, Linux, Windows, AppImage, Ubuntu.
- **Digits** are Western 0-9 in all three languages. Turkish uses the apostrophe `’`.
- **Native surfaces** (dialogs, notifications, tray hint) that start with a brand should lead with a word in the language
  (Sorani `بەرنامەی YouputDesk …`, Arabic `يعمل YouputDesk …`), so a surface that guesses direction from the first letter reads
  right to left.
- **Discord's own settings** are kept in English inside «» (Discord has no Kurdish or Arabic interface).

## Conventions per language

### Turkish (tr)

- **Address:** siz form. Sentences use `açın`, `seçin`, `basın` and `-nız` possessives (`durumunuz`). Buttons use the bare
  verb stem (`Kaydet`, `Kapat`).
- **Quoting UI names:** curly double quotes “…” around every row, option and button label, in sentences and titles
  (`“Birini tekrarla” doğru görünüyor`, `“Odaya dön” düğmesine basın`). Never put a suffix on the closing quote: add a common
  noun (`ayarı`, `düğmesi`, `bölümü`) and inflect that. Exceptions: menu paths (`Ayarlar → Oynatma bölümünde`, no quotes) and a
  title that is only the feature's own name (`Yumuşak geçişler`).
- **Titles** that would read as a command are rephrased (`Sondaki sessizlik atlanıyor`, not `Sondaki sessizliği atla`).
- **Apostrophe** only on proper names (`YouTube Music’in`, `Unison’daki`, `Linux’ta`).

### Sorani (ckb)

- **Address:** singular informal `تۆ`. Imperatives `هەڵبژێرە`, `بکە`, `بگرە`. Possessive `ـت` / `ـەکەت`.
- **Quoting UI names:** «guillemets» around row, option and button names, in sentences and titles.
- **Orthography:** Sorani letters ە ێ ۆ ڕ ڵ ی ک. Never the Arabic ي ك ة.

### Arabic (ar)

- **Address:** masculine singular imperative, as most Arabic app UIs: `اختر`، `اضبط`، `اضغط`. Buttons use the verbal noun where
  it reads better (`انضمام`، `تخطي`).
- **Quoting UI names:** «guillemets» around row, option and button names, in sentences and titles.

## Panels (toolbar tabs, `toolbar.panels`)

| English | tr | ckb | ar |
|---|---|---|---|
| Equalizer | Ekolayzer | ئیکوالایزەر | معادل الصوت |
| Lyrics | Sözler | دەقی گۆرانی | الكلمات |
| Room | Oda | ژوور | الغرفة |
| Listening Rooms / listening room | Dinleme Odaları / dinleme odası | ژوورەکانی گوێگرتن / ژووری گوێگرتن | غرف الاستماع / غرفة استماع |
| Stats / Listening stats | İstatistik / Dinleme istatistikleri | ئامار / ئاماری گوێگرتن | الإحصاءات / إحصاءات الاستماع |
| Themes | Temalar | ڕووکارەکان; a theme: ڕووکار | السمات; a theme: سمة |
| Shortcuts | Kısayollar | کورتبڕەکان | الاختصارات |
| Settings | Ayarlar | ڕێکخستنەکان | الإعدادات |
| What's new | Yenilikler | چی نوێیە | ما الجديد |

## Settings sections and rows

| English | tr | ckb | ar |
|---|---|---|---|
| Playback (section) | Oynatma | لێدان | التشغيل |
| Smooth transitions | Yumuşak geçişler | گواستنەوەی نەرم | انتقالات سلسة |
| Fade out / Fade in | Sesin kısılması / Sesin açılması | کزبوونی دەنگ / بەرزبوونەوەی دەنگ | خفوت الصوت / ارتفاع الصوت |
| Skip silence at the end | Sondaki sessizliği atla | تێپەڕاندنی بێدەنگیی کۆتایی | تخطي الصمت في النهاية |
| Window (section) | Pencere | پەنجەرە | النافذة |
| Player layout | Oynatıcı düzeni | شێوازی لێدەر | تخطيط المشغّل |
| Player layout option: New (default) | Yeni (varsayılan) | نوێ (بنەڕەت) | الجديد (افتراضي) |
| Player layout option: YouTube Music's choice | YouTube Music’e göre | بەپێی YouTube Music | حسب YouTube Music |
| Help (section) | Yardım | یارمەتی | المساعدة |
| Accessibility (section) | Erişilebilirlik | دەستڕاگەیشتن | تسهيل الاستخدام |
| Reduce motion | Hareketi azalt | کەمکردنەوەی جووڵە | تقليل الحركة |
| Performance mode (`common.performanceMode`) | Performans modu | دۆخی کارایی | وضع الأداء |
| Privacy (section) | Gizlilik | تایبەتمەندی | الخصوصية |
| Notifications (section) | Bildirimler | ئاگادارکردنەوەکان | الإشعارات |
| Language | Dil | زمان | اللغة |

## Themes panel

| English | tr | ckb | ar |
|---|---|---|---|
| Album art background | Albüm kapağı arka planı | پاشبنەمای بەرگی ئەلبووم | خلفية غلاف الألبوم |
| Album Art (theme name) | Albüm Kapağı | بەرگی ئەلبووم | غلاف الألبوم |
| theme colour | tema rengi | ڕەنگی ڕووکار | لون السمة |
| Effects | Efektler | کاریگەرییەکان | التأثيرات |

## Lyrics

| English | tr | ckb | ar |
|---|---|---|---|
| lyrics | sözler | دەقی گۆرانی | الكلمات |
| synced lyrics | eşzamanlı sözler | دەقی هاوکات | الكلمات المتزامنة |
| word-by-word lyrics | kelime kelime sözler | دەقی وشە بە وشە | الكلمات كلمةً بكلمة |
| line-by-line | satır satır | دێڕ بە دێڕ | سطرًا بسطر |
| a line (of lyrics) | satır | دێڕ | سطر |
| full screen / Full-screen lyrics | tam ekran / Tam ekran sözler | پڕ بە شاشە / دەقی پڕ بە شاشە | ملء الشاشة / الكلمات بملء الشاشة |
| Online lyrics | Çevrimiçi sözler | دەقی گۆرانی لە ئینتەرنێتەوە | الكلمات عبر الإنترنت |

## Listening rooms

| English | tr | ckb | ar |
|---|---|---|---|
| room | oda | ژوور | غرفة |
| Join (Discord button "Join room") | Odaya katıl: the Discord button is `room.presence.join`, so sentences quote it as “Odaya katıl” düğmesi everywhere the Discord button is meant; a bare Join button elsewhere (invite prompt) is Katıl | بەشداربوون / بەشداربوون لە ژوور ("دوگمەی بەشداربوون") | انضمام / الانضمام إلى الغرفة ("زر الانضمام") |
| Discord status | Discord durumu | دۆخەکەت لە Discord | حالتك على Discord |
| queue | sıra | ڕیز | قائمة الانتظار |
| Up next | Sıradaki | دواتر | التالي |
| Catch up (button) | Odaya dön ("back to the room", clearer than `Yetiş`) | پێگەیشتنەوە | اللحاق |
| vote to skip | atlamak için oy ver | دەنگدان بۆ تێپەڕاندن | التصويت للتخطي |
| Vote to skip (3 of 5) | Atlamak için oy ver (3/5); counts as `n/max` | دەنگدان بۆ تێپەڕاندن (3 لە 5); counts as `n لە max` | التصويت للتخطي (3 من 5); counts as `n من max` |
| host | oda sahibi | خانەخوێ | مضيف (role badge, `room.roles`); in sentences المضيف |
| officer | yetkili | بەرپرس | مشرف (role badge, indefinite like مضيف); plural المشرفون / المشرفين in sentences |
| Make officer / Remove officer | Yetkili yap / Yetkisini al | کردن بە بەرپرس / لابردن لە بەرپرسی | تعيين مشرفًا / إلغاء الإشراف |
| listen on your own | kendi başınıza dinlemek | بە تەنیا گوێگرتن | الاستماع بمفردك |
| added by X | `ekleyen: X`; you = `ekleyen: siz` | `X زیادی کردووە`; by you = `تۆ زیادت کردووە` | `أضافها X`; by you = `أضفتها أنت` |
| submitted by X | `gönderen: X` | n/a | n/a |
| X's ad (room wait) | `X reklamda` | `ڕیکلامی X` (ezafe on the Kurdish word) | `إعلان X` |
| rooms relay (server) | oda sunucusu | سێرڤەری ژوورەکان | خادم الغرف |
| Invite / invite link | n/a | بانگهێشتکردن / بەستەری بانگهێشت | دعوة / رابط الدعوة |

## Listening stats

| English | tr | ckb | ar |
|---|---|---|---|
| listening history | dinleme geçmişi | مێژووی گوێگرتن | سجل الاستماع |
| listening time | dinleme süresi | کاتی گوێگرتن | وقت الاستماع |
| play (one listen) | dinleme | جار | مرة |
| recap card | özet kartı | کارتی پوختە | بطاقة ملخّص |

## Player, playback and app

| English | tr | ckb | ar |
|---|---|---|---|
| player | oynatıcı | لێدەر | المشغّل |
| controls (player buttons) | kontroller | دوگمەکان | أزرار التحكم |
| button | düğme | دوگمە | زر |
| Repeat one / Repeat all / Repeat off | Birini tekrarla / Tümünü tekrarla / Tekrar kapalı | دووبارەکردنەوەی یەک / دووبارەکردنەوەی هەموویان / دووبارەکردنەوە کوژاوە | تكرار أغنية واحدة / تكرار الكل / التكرار متوقف |
| Shuffle | Karıştır | تێکەڵکردن | ترتيب عشوائي |
| skip (a song or an ad) | atla | تێپەڕاندن; imperative تێیپەڕێنە | تخطي |
| ad | reklam | ڕیکلام | إعلان |
| Skip ad | Reklamı atla | تێپەڕاندنی ڕیکلام | تخطي الإعلان |
| can be skipped / can't | n/a | `دەکرێت تێبپەڕێنرێت` / `ناکرێت تێبپەڕێنرێت` | n/a |
| mini player | mini oynatıcı | لێدەری بچووک | المشغّل المصغّر |
| tray (system tray) | sistem tepsisi; the UI uses the short tepsi (`Tepsiye kapat`, `tepsi simgesi`, `tepside`) | سینیی سیستەم; tray icon ئایکۆنی سینی; Close to tray داخستن بۆ سینی | علبة النظام; tray icon أيقونة العلبة; Close to tray الإغلاق إلى العلبة |
| song / album / playlist | şarkı / albüm / çalma listesi | گۆرانی / ئەلبووم / لیستی گۆرانی | أغنية / ألبوم / قائمة تشغيل |
| artist | sanatçı | هونەرمەند | فنان |
| home page | ana sayfa | پەڕەی سەرەکی | الصفحة الرئيسية |
| panel(s) | panel(ler) | پانێڵ | لوحة / اللوحات |
| window | pencere | پەنجەرە | نافذة |
| version / Version 0.6.1 | sürüm / Sürüm 0.6.1 | وەشان / وەشانی 0.6.1 | إصدار / الإصدار 0.6.1 |
| a version of a song (not of the app) | n/a | n/a | نسخة (`لنسخة أخرى من هذه الأغنية`); the app's version stays إصدار |
| update | güncelleme | نوێکردنەوە | تحديث |
| Check for updates | Güncellemeleri denetle | پشکنین بۆ نوێکردنەوە | التحقق من وجود تحديثات |
| offline / online | çevrimdışı / çevrimiçi | پەیوەندی پچڕاوە / پەیوەندی هەیە (described, not a loan) | غير متصل / متصل |
| light / dark (system setting) | açık / koyu | ڕووناک / تاریک | الفاتح / الداكن |
| on / off (a switch) | açık / kapalı | هەڵکراو / کوژاوە; as a state `هەڵکراوە` / `کوژاوە` | مفعّل / متوقف (`معادل الصوت مفعّل`) |
| Turn on (button) / turn off (a feature) | Aç / kapat | هەڵکردن / کوژاندنەوە | تفعيل / إيقاف |
| click / press | tıklayın / basın | کرتە بکە; press = `دابگرە` | انقر / اضغط |
| right-click / double-click | n/a | `کرتەی ڕاست بکە` / `دوو کرتە بکە` | انقر بزر الماوس الأيمن / انقر نقرًا مزدوجًا |
| pointer (on screen) | imleç | نیشاندەر (ماوس is the device) | المؤشر |
| scroll | kaydırmak (kaymak is something slipping on its own) | سکڕۆڵکردن, one word | التمرير |
| database | veritabanı | بنکەدراوە | قاعدة بيانات |
| distros (Linux) | dağıtımlar | دیسترۆ | التوزيعات |
| beta | beta | قۆناغی تاقیکردنەوە | تجريبي |
| menus (YouTube Music's) | menüler | مێنیو | قوائم |
| shortcut / key (keyboard) | kısayol / tuş | کورتبڕ / کلیل | اختصار / مفتاح |
| Global (shortcut switch) | Genel | گشتی (the room mode Public is `بۆ هەمووان`, so the two differ) | عام (the room mode Public is عامة) |
| Now playing / Nothing playing | Şimdi çalıyor | ئێستا لێدەدرێت | قيد التشغيل الآن / لا شيء قيد التشغيل |
| Pause / Paused | n/a | ڕاگرتن / ڕاگیراوە | إيقاف مؤقت / متوقف مؤقتًا |
| Like / Dislike (shortcut actions) | Beğendim / Beğenmedim (YouTube's own labels); tray: Beğen, Beğeniyi kaldır | حەزم لێیە / حەزم لێی نییە; Remove like = لابردنی حەزلێکردن | أعجبني / لم يعجبني; Remove like = إزالة الإعجاب |
| Disliked / Dislike removed (toasts) | Beğenmedim olarak işaretlendi / Beğenmeme kaldırıldı | n/a | n/a |
| Liked music (YouTube Music's list) | n/a | گۆرانییە بەدڵەکان | «الأغاني التي أعجبتني» |
| Try again / Not now / Got it / OK | Tekrar dene / Şimdi değil / Tamam | دووبارە هەوڵ بدەرەوە / ئێستا نا / تێگەیشتم / باشە | إعادة المحاولة / ليس الآن / فهمت / موافق |
| Do not disturb (system) | n/a | «بێزارم مەکە» | «عدم الإزعاج»; Windows' own path: إعدادات Windows ← النظام ← الإعلامات |
| Screen reader announcements | n/a | n/a | تنبيهات قارئ الشاشة (not إعلانات, which reads as "ads") |

## Equalizer, sound and units

| English | tr | ckb | ar |
|---|---|---|---|
| percent | sign first: `%50`, `%100 (varsayılan)`; spoken `yüzde 50` | `50%` (sign after); spoken `لە سەدا 50` | `50%` (sign after); spoken `50 بالمئة` |
| seconds (short) | `sn` (`3 sn`, `10 sn ileri sar`); MB/s = `MB/sn` | `چرکە` in full (`3 چرکە`); MB and MB/s stay in Latin | short `ث` (`3 ث`); in sentences the counted form: `ثانية واحدة`, `ثانيتان`, `3 ثوانٍ`, `11 ثانية`; `10 ثوانٍ` in the seek actions; MB and MB/s stay in Latin |
| default (in option lists) | varsayılan | بنەڕەت: `100% (بنەڕەت)` | افتراضي: `100% (افتراضي)` |
| preset (EQ) | hazır ayar | ئامادەکراو / ئامادەکراوەکان | إعداد مسبق / الإعدادات المسبقة |
| Preamp | Ön kazanç | پێشبەهێزکەر | التضخيم المسبق |
| Bass boost / bass | Bas güçlendirme | بەهێزکردنی باس | تعزيز الجهير / الجهير |
| limiter | sınırlayıcı | سنووردانەر | مُحدِّد |
| Tone (EQ section) | n/a | n/a | طابع الصوت |

## Arabic counts

`plural('ar', …)` has six forms. Songs: 1 `أغنية واحدة`, 2 `أغنيتان` (after a preposition or in an إضافة: `أغنيتين`), 3-10 `3 أغانٍ`,
11-99 `11 أغنية`, 0 and 100+ `100 أغنية`. People: شخص واحد / شخصان / أشخاص / شخصًا / شخص. Listeners: مستمع واحد / مستمعان /
مستمعين / مستمعًا / مستمع.

## Sign-in, privacy and system

| English | tr | ckb | ar |
|---|---|---|---|
| Sign in (button) / in a sentence | Giriş yap | چوونەژوورەوە / `بچۆ ناو هەژمارەکەت` (avoids `بچۆ ژوورەوە` next to rooms, ژوور) | تسجيل الدخول / `سجّل الدخول` |
| Google sign-in (session) | Google oturumu | n/a | n/a |
| App menu / Sign-in identity | Uygulama / Giriş kimliği | بەرنامە / ناسنامەی چوونەژوورەوە | التطبيق / هوية تسجيل الدخول |
| account | n/a | هەژمار | n/a |
| video ID | video kimliği | ناسنامەی ڤیدیۆ (`ناسنامەی ڤیدیۆکەی لە YouTube`, so YouTube takes no suffix) | معرّف الفيديو (`معرّف الفيديو على YouTube`) |
| sandbox (Chromium) | korumalı alan | ژینگەی پارێزراو | بيئة العزل |
| tracking / analytics | n/a | شوێنکەوتن / شیکاری | بيانات تحليلية |
| encrypted / cache | n/a | شفرەکراو / کاش | مشفّر / ذاكرة مؤقتة (`ذاكرة الكلمات المؤقتة`) |
| minimised | küçültülmüş | n/a | n/a |
| Skip-ad chime | Reklam atlama sesi | n/a | n/a |

## Sorani terms a native reader confirmed

- ئیکوالایزەر for Equalizer: the word people actually use.
- پێگەیشتنەوە for the Catch up button. هاوکاتبوونەوە also works if it ever reads unclear.
- لێدەر for player, and لێدان for Playback.
- سکڕۆڵ (scroll) and مێنیو (menu): everyday loans.
- سینیی سیستەم for the tray. گۆشەی سیستەم reads smoother, if wanted.
- دیسترۆ for Linux distros.
- پاشبنەما for background, rather than the loan باکگراوند.
