# إعداد تطبيق AI GOLD ANALYZER للأندرويد

تمت إضافة هيكل تطبيق Android يفتح الموقع داخل التطبيق، مع خدمة استقبال رسائل Firebase Cloud Messaging (FCM).

## مهم قبل الإشعارات الحقيقية
هذه الملفات هي هيكل أولي وليست نسخة APK نهائية جاهزة للإشعارات البعيدة. يلزم:
1. إنشاء مشروع Firebase وإضافة تطبيق Android بالمعرّف `com.aigold.analyzer`.
2. وضع القيم الصحيحة من Firebase في `android/app/src/main/res/values/strings.xml` (App ID وAPI key وProject ID وSender ID).
3. إضافة نقطة Netlify آمنة لتسجيل FCM tokens، مع Firebase Admin credentials على الخادم، ثم إرسال التنبيهات عند تحقق شروط التحليل.
4. بناء APK جديدة وتثبيتها على الهاتف.

لا تضع مفتاح Firebase Admin أو Service Account داخل التطبيق أو GitHub. لا يمكن للإشعارات أن تعمل والتطبيق مغلق قبل إكمال إعداد FCM والخادم.
