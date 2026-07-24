# نشر AIO-NUM على استضافة cPanel (Starter Plan - Node.js App Selector)

> هذا الملف يوثّق **الرفع اليدوي** (بناء محلي + رفع `dist`) وليس رفع الكود المصدري الكامل لبنائه على السيرفر —
> خطط cPanel Starter عادة لا تحتمل تشغيل `npm run build` (TypeScript + Nest CLI) على السيرفر نفسه بشكل موثوق.

---

## 1. البناء محلياً

```bash
npm ci
npx prisma generate
npm run build
```

تأكد أن الناتج صحيح قبل الرفع:
```bash
node -e "require('fs').accessSync('dist/main.js'); console.log('OK: dist/main.js exists')"
```
(`tsconfig.build.json` معدّ بحيث يخرج `main.js` مباشرة تحت `dist/` — وليس داخل `dist/src/` — تأكد أن هذا الفحص ينجح قبل المتابعة.)

## 2. ما تحتاج رفعه إلى cPanel

عبر File Manager أو FTP/SFTP، ارفع هذه المسارات إلى مجلد التطبيق (مثلاً `~/aio-num-backend`):

| المسار | ملاحظة |
|---|---|
| `dist/` | ناتج البناء (كامل المجلد) |
| `package.json` | **مطلوب** — يحدد الاعتماديات وسكربتات `npm run` |
| `package-lock.json` | مطلوب لـ `npm ci` نظيف ومطابق تماماً لما بُني محلياً |
| `prisma/` | كامل المجلد (`schema.prisma` + `migrations/` + `seed.ts` إن رغبت بالتشغيل اليدوي لاحقاً) |
| `.env` | أنشئه على السيرفر مباشرة (لا ترفعه من جهازك، ولا تضعه أبداً في أي مستودع Git) — انظر القسم 4 |

**لا ترفع** `node_modules/` — سيُبنى على السيرفر عبر زر "Run NPM Install" في الخطوة التالية (يضمن توافق binaries مثل `bcrypt`/`@prisma/client` مع بيئة السيرفر).

## 3. تفعيل بيئة Node.js عبر cPanel

1. cPanel → **Setup Node.js App** → **Create Application**.
2. **Node.js version**: اختر أقرب نسخة متاحة لـ 20.x (نفس ما استُخدم محلياً للبناء).
3. **Application mode**: Production.
4. **Application root**: مسار المجلد الذي رفعت إليه الملفات (مثلاً `aio-num-backend`).
5. **Application URL**: الدومين/الساب-دومين المخصص للـ API.
6. **Application startup file**: `dist/main.js`.
7. احفظ، ثم من صفحة التطبيق نفسها اضغط **Run NPM Install** (يقرأ `package.json`/`package-lock.json` المرفوعين وينشئ `node_modules` + يشغّل `postinstall` الخاص بـ Prisma تلقائياً إن وُجد — تأكد أن `@prisma/client` يتولّد؛ إن لم يتولّد نفّذ يدوياً عبر SSH: `npx prisma generate`).

## 4. متغيرات البيئة (Environment Variables)

في نفس صفحة **Setup Node.js App** يوجد قسم **Environment Variables** — أضف كل المتغيرات التالية (القيم الفعلية، وليس أمثلة placeholder):

```
NODE_ENV=production
ALLOWED_ORIGIN=https://your-frontend-domain.com
DATABASE_URL=mysql://cpaneluser_dbuser:password@localhost:3306/cpaneluser_dbname
JWT_SECRET=<قيمة عشوائية طويلة>
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
NUMBER_RESERVATION_TTL_SECONDS=900
INTERNAL_SWEEP_SECRET=<قيمة عشوائية طويلة>
```

⚠️ لا تضبط `PORT` يدوياً — cPanel/Passenger يحقنه تلقائياً بمنفذ عشوائي، والتطبيق مهيّأ لقراءته عبر `process.env.PORT || 0` (راجع `src/main.ts`).

⚠️ **Redis إلزامي وليس اختيارياً** (يُستخدم لتخزين نتائج `/numbers/available` مؤقتاً ولتخزين عدّادات rate-limiting) — خطط cPanel Starter عادة **لا توفر Redis** محلياً على نفس السيرفر. استخدم مزوّد Redis خارجي (Upstash، Redis Cloud، إلخ) وأضف:
```
REDIS_HOST=your-redis-host
REDIS_PORT=6379
REDIS_PASSWORD=your-redis-password
```
(أو `REDIS_URL=rediss://user:password@host:port` كبديل واحد إذا كان مزوّدك يعطيك رابط واحد.)

## 5. قاعدة بيانات MySQL

1. أنشئ قاعدة البيانات والمستخدم عبر cPanel → **MySQL Databases** (الاسم النهائي يكون عادة بصيغة `cpaneluser_dbname`)، وامنح المستخدم كل الصلاحيات على القاعدة.
2. **مهم جداً**: cPanel → **Remote MySQL** → أضف `127.0.0.1` إلى قائمة **Access Hosts**.
   - هذه خطوة مطلوبة فعلياً حتى لو كان تطبيق Node.js يتصل بـ "localhost" — على بعض تهيئات cPanel/CloudLinux، تطبيقات Node.js Selector تعمل ضمن بيئة معزولة (namespace) بحيث يُعامَل اتصالها بقاعدة البيانات المحلية معاملة الاتصال "البعيد" من منظور MySQL — بدون هذا السطر ستحصل على أخطاء رفض اتصال (`ECONNREFUSED`/`Access denied for host`).
3. بعد رفع الملفات وتفعيل بيئة Node (القسم 3) وضبط `DATABASE_URL` (القسم 4)، شغّل الترحيل عبر **SSH**:
   ```bash
   cd ~/aio-num-backend
   source /home/<cpanel-user>/nodevenv/aio-num-backend/20/bin/activate   # المسار يظهر في صفحة Setup Node.js App
   npm run db:migrate
   ```
   (يشغّل `npx prisma migrate deploy` — يطبّق كل migrations الموجودة في `prisma/migrations/` بدون تفاعل، آمن للتشغيل المتكرر.)
4. لإدخال بيانات تجريبية لاحقاً (اختياري): `npx prisma db seed` بنفس بيئة SSH المفعّلة أعلاه.

## 6. التشغيل وإعادة التشغيل

- بعد أول نجاح لـ `npm run db:migrate`، ارجع لصفحة **Setup Node.js App** واضغط **Restart** لتشغيل `dist/main.js` فعلياً بمتغيرات البيئة المضبوطة.
- أي تحديث لاحق للكود: أعد البناء محلياً (`npm run build`) → ارفع `dist/` فقط (استبدال) → **Restart** من نفس الصفحة. إذا تغيّر `prisma/schema.prisma` أو أُضيفت migration جديدة، ارفع `prisma/migrations/` الجديدة وشغّل `npm run db:migrate` عبر SSH قبل الـ Restart.

## 7. اختياري: نسخة احتياطية لمهمة تحرير الحجوزات المنتهية

المهمة الداخلية (`@nestjs/schedule` cron كل دقيقة) لتحرير حجوزات الأرقام المميزة المنتهية تعمل طالما العملية (process) حيّة — لكن بعض إعدادات cPanel/Passenger قد "تُسبِت" أو تعيد تدوير العمليات الخاملة. كنسخة احتياطية، اربط **cPanel → Cron Jobs** بطلب كل دقيقة أو دقيقتين على:
```
POST https://your-api-domain.com/api/internal/sweep-reservations
Header: x-internal-secret: <نفس قيمة INTERNAL_SWEEP_SECRET>
```
مثال أمر cron (يحتاج `curl` متاح على الاستضافة):
```bash
curl -s -X POST -H "x-internal-secret: $INTERNAL_SWEEP_SECRET" https://your-api-domain.com/api/internal/sweep-reservations
```
