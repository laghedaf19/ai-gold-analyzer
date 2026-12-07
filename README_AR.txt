AI GOLD ANALYZER — نسخة Push Notifications
==========================================

شنو تزاد؟
- PWA manifest + Service Worker كيعرض Push Notifications حتى إلا كانت صفحة التطبيق مسدودة.
- زر تفعيل الإشعارات كيسجل الهاتف مرة واحدة، وكيسترجع الاشتراك أوتوماتيكياً عند فتح التطبيق من جديد.
- خادم Netlify Functions كيسجل اشتراكات الهواتف في Netlify Blobs.
- Scheduled Function كتجيب شموع XAUUSD من BiQuote وتطبق نفس شروط المحلل (H4/M15/M5)، وكتفحص كل 5 دقائق.
- كتصيفط تنبيه غير ملي كتظهر إشارة جديدة مؤكدة حسب 6/6 شروط؛ ما كاينش ضمان للربح ولا دقة مزود البيانات.

مهم قبل النشر:
1) هاد النسخة ما كتخدمش Push خارج التطبيق بمجرد رفع index.html. خاص نشر Netlify Functions من Git repository أو Netlify CLI. السحب والإفلات العادي للملفات الثابتة ما كافيش لتشغيل الدوال الخلفية.
2) فـ Netlify، خاص ربط نفس الموقع بمستودع GitHub، مع Base directory فارغة، Publish directory = public ، Functions directory = netlify/functions.
3) زيد Environment Variables التالية فـ Netlify Site configuration > Environment variables:

VAPID_PUBLIC_KEY = BPrY5OFuIxEPfV3mAyFmKPYtWY7IFiabWYzdf9_CqoVO2qTNq45YZYAJWvwqn9OpLXtmhlq_H8SfcqMeC-g86tE
VAPID_PRIVATE_KEY = [حط المفتاح الخاص اللي نعطيك فالمحادثة مباشرة داخل Netlify فقط]
VAPID_SUBJECT = mailto:YOUR-REAL-EMAIL@example.com

بدل YOUR-REAL-EMAIL بعنوان بريد صالح. خبي VAPID_PRIVATE_KEY وما تشاركو حتى مع شي حد، وما تحطوش داخل index.html أو README أو GitHub.

4) دير Deploy جديد. خاص Scheduled Function المسماة monitor تبان فـ Netlify Functions وبعلامة Scheduled.
5) افتح رابط التطبيق من Chrome على Android، اختار تثبيت التطبيق، ثم ضغط مرة واحدة على “تفعيل إشعارات الهاتف” ووافق على الإذن.

اختبار:
- تأكد من ظهور اشتراك الهاتف فـ Netlify Blobs (gold-push-subscriptions).
- من Netlify > Functions > monitor، استعمل Run now للاختبار اليدوي.
- الجدولة التلقائية كل 5 دقائق حسب UTC.

ملاحظات تقنية:
- Netlify Scheduled Functions متاحة فكل الخطط حسب الوثائق الحالية، ولكن كل تشغيل محدود بـ 30 ثانية.
- Push يعتمد على اتصال الإنترنت، إذن الإشعارات، دعم المتصفح، وإعدادات البطارية في Android.
- Android قد يؤخر بعض التنبيهات بسبب Battery Saver / Doze؛ ما نقدرش نضمن لحظة وصول دقيقة.
- المحلل قاعدة آلية تجريبية وليس مستشاراً مالياً، ومصدر BiQuote قد يختلف عن وسيطك.


تحديث واجهة ON/OFF:
- زر الإشعارات يبدل بين ON وOFF ويعرض إذن المتصفح والاشتراك المحلي.
- زر المراقبة يبدل بين ON وOFF ويحفظ الاختيار بعد إعادة فتح التطبيق.
- المراقبة داخل الصفحة كتخدم غير والتطبيق مفتوح؛ Push خارج التطبيق يتطلب نشر Netlify Functions وتهيئة مفاتيح VAPID والجدولة كما فوق.
