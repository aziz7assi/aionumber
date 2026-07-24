# AIO-NUM API — دليل مطوّر Flutter

> هذا الملف مبني مباشرة من الكود الفعلي الحالي (controllers + DTOs + services)، وليس من خطة التصميم الأصلية.
> إذا تغيّر الكود لاحقاً (أسماء حقول، رسائل أخطاء...) هذا الملف يحتاج تحديث يدوي — هو **لقطة** وليس مصدر حي مثل Swagger.
> للتوثيق التفاعلي الكامل (تجربة كل endpoint مباشرة): `GET /api/docs` (Swagger UI).

---

## 1. نظرة عامة

### Base URL

| البيئة | القيمة |
|---|---|
| محلي (docker-compose) | `http://localhost:3000/api` |
| إنتاج | `https://<PLACEHOLDER-YOUR-PROD-DOMAIN>/api` |

كل الأمثلة أدناه تفترض أن الـ prefix `/api` مضاف تلقائياً (مضبوط عبر `API_PREFIX` في `.env`، الافتراضي `api`).

### شكل الاستجابة (مهم جداً — ينطبق على كل الـ endpoints)

كل استجابة ناجحة (2xx) تُغلَّف تلقائياً بواسطة `TransformInterceptor` بهذا الشكل:

```json
{
  "success": true,
  "data": "<< القيمة الفعلية المرجعة من الـ endpoint — قد تكون object أو array أو حتى string خام >>"
}
```

**كل الأمثلة في هذا الملف تحت "Response" تمثل قيمة `data` فقط** ما لم يُذكر غير ذلك — تذكّر أن تلفّها بـ `{success:true, data: ...}` عند القراءة الفعلية من السيرفر.

كل استجابة خطأ (4xx/5xx) تُغلَّف بواسطة `HttpExceptionFilter` بهذا الشكل الموحّد:

```json
{
  "success": false,
  "statusCode": 404,
  "path": "/api/wallets/000999/public",
  "timestamp": "2026-07-24T10:00:00.000Z",
  "message": "Wallet not found"
}
```

- `message` قد يكون **string واحد** (أخطاء منطق العمل: 401/403/404/409/410) أو **array من strings** (أخطاء تحقق `class-validator` من الـ 400 Bad Request).
- كل حقل زائد غير معرّف بالـ DTO يُرفض تلقائياً برسالة 400 (`forbidNonWhitelisted: true`) — لا ترسل حقول لا يعرفها الـ endpoint.

### المصادقة (Authentication)

- `Authorization: Bearer <accessToken>` على كل endpoint غير معلّم "Public" أدناه.
- **Access token**: صالح افتراضياً 15 دقيقة (`JWT_ACCESS_EXPIRES_IN`، قابل للتغيير من البيئة). استخدمه في كل طلب محمي.
- **Refresh token**: صالح افتراضياً 7 أيام (`JWT_REFRESH_EXPIRES_IN`). لا يُرسل إلا لـ `POST /auth/refresh-token` فقط — لا تستخدمه كـ Bearer token في endpoints أخرى.
- عند انتهاء صلاحية الـ access token (401 من أي endpoint محمي)، نادِ `POST /auth/refresh-token` بالـ refresh token المخزّن للحصول على زوج توكنات جديد (rotation: كل استدعاء refresh يرجّع access + refresh جديدين، خزّن الاثنين).
- إذا فشل الـ refresh أيضاً (401) → التوكنات كلها منتهية/غير صالحة → أعد المستخدم لشاشة تسجيل الدخول ونظّف التخزين المحلي.
- توكن الوصول لا يحتوي حالياً على أي بيانات إضافية غير `sub` (userId)، `phone`، `role` — لا تعتمد على قراءة بيانات الملف الشخصي من داخل الـ JWT، استخدم `GET /users/me` بدلاً من ذلك.

---

## 2. Endpoints

### Auth

#### `POST /auth/register` — Public

يُنشئ حساب + محفظة + رقم AIO-NUM قياسي مجاني تلقائياً في نفس الخطوة.

Request:
```json
{ "phone": "+966500000000", "password": "StrongPass123" }
```
- `phone`: string مطلوب، regex: `^\+?[0-9]{8,15}$` (8 إلى 15 رقم، `+` اختياري بالبداية).
- `password`: string مطلوب، 8 أحرف على الأقل.

Response (`data`):
```json
{
  "user": {
    "id": "3e2f...-uuid",
    "phone": "+966500000000",
    "email": null,
    "role": "USER",
    "phoneVerified": false,
    "createdAt": "2026-07-24T10:00:00.000Z",
    "updatedAt": "2026-07-24T10:00:00.000Z"
  },
  "accessToken": "eyJhbGciOi...",
  "refreshToken": "eyJhbGciOi..."
}
```

أخطاء محتملة:
| كود | متى | message |
|---|---|---|
| 400 | تحقق فاشل (رقم/كلمة مرور غير صالحة) | array مثل `["phone must be a valid phone number"]` |
| 409 | الرقم مسجّل مسبقاً | `"Phone number is already registered"` |

Rate limit: عام فقط (100 طلب/60 ثانية لكل IP، الافتراضي العام `THROTTLE_LIMIT`/`THROTTLE_TTL`) — لا يوجد حد خاص إضافي لهذا الـ endpoint حالياً.

---

#### `POST /auth/login` — Public

Request:
```json
{ "phone": "+966500000000", "password": "StrongPass123" }
```

Response (`data`): نفس شكل `register` بالضبط (`user` + `accessToken` + `refreshToken`).

أخطاء محتملة:
| كود | متى | message |
|---|---|---|
| 400 | حقول ناقصة | array رسائل تحقق |
| 401 | رقم/كلمة مرور غير صحيحة (نفس الرسالة في الحالتين لأسباب أمنية) | `"Invalid phone number or password"` |

---

#### `POST /auth/refresh-token` — Public

Request:
```json
{ "refreshToken": "eyJhbGciOi..." }
```

Response (`data`):
```json
{ "accessToken": "eyJhbGciOi...(جديد)", "refreshToken": "eyJhbGciOi...(جديد)" }
```
⚠️ لا يرجّع `user` — إذا احتجت بيانات المستخدم بعد التجديد استخدم `GET /users/me`.

أخطاء محتملة:
| كود | متى | message |
|---|---|---|
| 401 | توكن غير صالح/منتهي | `"Invalid or expired refresh token"` |
| 401 | المستخدم محذوف من النظام | `"User no longer exists"` |

---

### Users

#### `GET /users/me` — 🔒 محمي

Response (`data`):
```json
{
  "id": "3e2f...-uuid",
  "phone": "+966500000000",
  "email": null,
  "role": "USER",
  "phoneVerified": false,
  "createdAt": "2026-07-24T10:00:00.000Z",
  "updatedAt": "2026-07-24T10:00:00.000Z"
}
```
404 إذا حُذف المستخدم بعد إصدار التوكن (`"User not found"`).

#### `PATCH /users/me` — 🔒 محمي

الحقل الوحيد القابل للتعديل حالياً هو `email` (لا يوجد endpoint لتغيير رقم الهاتف أو كلمة المرور بعد).

Request:
```json
{ "email": "user@example.com" }
```
Response (`data`): نفس شكل `GET /users/me`.

أخطاء: 400 (بريد غير صالح) / 409 `"Email is already in use"`.

---

### Wallets

#### `GET /wallets/me` — 🔒 محمي

يرجّع المحفظة **الكاملة** (كل الحقول، بدون فلترة visibility — لأنها ملكك) مع كل `contactEntries`.

Response (`data`):
```json
{
  "id": "wallet-uuid",
  "userId": "3e2f...-uuid",
  "aioNumber": "000222",
  "displayName": null,
  "bio": null,
  "address": null,
  "workField": null,
  "visibility": "PUBLIC",
  "status": "ACTIVE",
  "createdAt": "2026-07-24T10:00:00.000Z",
  "updatedAt": "2026-07-24T10:00:00.000Z",
  "contactEntries": [
    {
      "id": "entry-uuid",
      "walletId": "wallet-uuid",
      "type": "PHONE",
      "value": "+966511111111",
      "label": "هاتف العمل",
      "visibility": "PUBLIC",
      "createdAt": "2026-07-24T10:00:00.000Z",
      "updatedAt": "2026-07-24T10:00:00.000Z"
    }
  ]
}
```
404 إذا لم توجد محفظة بعد (`"Wallet not found"` — لا يجب أن يحدث عادة لأن التسجيل ينشئها تلقائياً).

#### `PATCH /wallets/me` — 🔒 محمي

كل الحقول اختيارية (أرسل فقط ما تريد تعديله).

Request:
```json
{
  "displayName": "عزيز عاصي",
  "bio": "مهندس برمجيات ومؤسس.",
  "address": "الرياض، السعودية",
  "workField": "تقنية",
  "visibility": "PUBLIC"
}
```
- `visibility` يجب أن تكون واحدة من: `PUBLIC` / `LINK_ONLY` / `PRIVATE`.

⚠️ **مهم:** استجابة هذا الـ endpoint (على عكس `GET /wallets/me`) **لا تحتوي `contactEntries`** — فقط حقول المحفظة نفسها:
```json
{
  "id": "wallet-uuid",
  "userId": "3e2f...-uuid",
  "aioNumber": "000222",
  "displayName": "عزيز عاصي",
  "bio": "مهندس برمجيات ومؤسس.",
  "address": "الرياض، السعودية",
  "workField": "تقنية",
  "visibility": "PUBLIC",
  "status": "ACTIVE",
  "createdAt": "2026-07-24T10:00:00.000Z",
  "updatedAt": "2026-07-24T10:05:00.000Z"
}
```
إذا احتجت `contactEntries` بعد التحديث، نادِ `GET /wallets/me` مرة أخرى أو `GET /contact-entries`.

أخطاء: 400 (تحقق) / 404 (لا توجد محفظة).

#### `GET /wallets/:aioNumber/public` — Public

عرض عام لمحفظة عبر رابط مباشر (وليس بحث عام) — لهذا يسمح بـ `LINK_ONLY` بالإضافة لـ `PUBLIC` (انظر جدول visibility بالأسفل).

Response (`data`) عند النجاح:
```json
{
  "aioNumber": "000222",
  "displayName": "عزيز عاصي",
  "bio": "مهندس برمجيات ومؤسس.",
  "address": "الرياض، السعودية",
  "workField": "تقنية",
  "contactEntries": [
    { "type": "EMAIL", "value": "aziz@example.com", "label": "البريد الشخصي" }
  ]
}
```
ملاحظة: كل عنصر بـ `contactEntries` هنا يحتوي فقط `type`/`value`/`label` (بدون `id`/`visibility`/`createdAt`).

404 إذا: الرقم غير موجود، أو المحفظة `SUSPENDED`، أو `visibility = PRIVATE`. **الرسالة نفسها في كل الحالات** (`"Wallet not found"`) عمداً — لا تكشف سبب عدم الظهور.

---

### Contact Entries

كل الـ endpoints هنا 🔒 محمية وتعمل فقط على محفظة المستخدم الحالي.

#### `GET /contact-entries`
Response (`data`): array من كل سجلات المستخدم (بنفس شكل عنصر `contactEntries` في `GET /wallets/me`).

#### `POST /contact-entries`
Request:
```json
{
  "type": "SOCIAL_INSTAGRAM",
  "value": "@aziz.dev",
  "label": "حسابي الشخصي",
  "visibility": "PUBLIC"
}
```
- `type`: enum مطلوب (انظر جدول Enums).
- `value`: string مطلوب (حتى 255 حرف).
- `label`: اختياري (حتى 120 حرف).
- `visibility`: اختياري، **الافتراضي إذا لم تُرسل هو `PRIVATE`** (وليس PUBLIC!).

Response (`data`): السجل المُنشأ كاملاً (نفس شكل عنصر في `GET /contact-entries`).

#### `PATCH /contact-entries/:id`
كل الحقول اختيارية (partial update لنفس حقول `POST`). Response: السجل بعد التحديث.

أخطاء: 404 `"Contact entry not found"` / 403 `"This contact entry does not belong to you"`.

#### `DELETE /contact-entries/:id`
Response (`data`): `{ "id": "entry-uuid" }`

أخطاء: نفس 404/403 أعلاه.

---

### Numbers

#### `POST /numbers/generate` — 🔒 محمي

⚠️ يرجّع **string خام** وليس object:
```json
"000456"
```
(الاستجابة الكاملة: `{"success": true, "data": "000456"}`)

يولّد رقم STANDARD جديد مجاني عشوائي ويربطه بحساب رقم قياسي جديد في `NumberPool` (لا يحدّث `wallet.aioNumber` تلقائياً — هذا endpoint منفصل عن التسجيل، استخدمه فقط إذا احتجت توليد رقم قياسي إضافي).

#### `GET /numbers/available?tier=GOLD` — Public

Query params:
| اسم الحقل | مطلوب؟ | القيم | ملاحظة |
|---|---|---|---|
| `tier` | لا | `STANDARD` \| `PREMIUM` \| `GOLD` | بدون تمريره يرجّع كل الأرقام المتاحة من كل الأنواع |

Response (`data`):
```json
[
  { "id": "np-uuid", "number": "999001", "tier": "GOLD", "price": "349.99" },
  { "id": "np-uuid2", "number": "004567", "tier": "PREMIUM", "price": "59.00" }
]
```
⚠️ **`price` يصل كـ string** (وليس رقم JSON) بسبب نوع `Decimal` في Prisma — حوّله بنفسك في الفلاتر (`double.parse(price)`). حقول STANDARD تكون `price: null`.

هذه القائمة مخزّنة مؤقتاً (Redis cache، صلاحيتها 30 ثانية) — لا تتوقع تحديثاً فورياً لحظة شراء رقم من مستخدم آخر.

#### `POST /numbers/reserve` — 🔒 محمي

يحجز رقم PREMIUM أو GOLD متاح لمدة **15 دقيقة افتراضياً** (`NUMBER_RESERVATION_TTL_SECONDS`، قابل للتغيير من البيئة) قبل الدفع.

Request:
```json
{ "number": "999001" }
```
- `number`: string مطلوب، regex `^[0-9]{4,10}$` (4 إلى 10 أرقام فقط).

Response (`data`):
```json
{
  "id": "np-uuid",
  "number": "999001",
  "tier": "GOLD",
  "price": "349.99",
  "status": "RESERVED",
  "reservedByUserId": "3e2f...-uuid",
  "reservedAt": "2026-07-24T10:00:00.000Z",
  "reservationExpiresAt": "2026-07-24T10:15:00.000Z",
  "createdAt": "...",
  "updatedAt": "..."
}
```
استخدم `reservationExpiresAt` مباشرة لعرض عدّاد تنازلي (لا تحسبه محلياً من صفر — اعتمد على قيمة السيرفر لتفادي فروقات الساعة).

أخطاء محتملة:
| كود | متى | message |
|---|---|---|
| 404 | الرقم غير موجود | `"Number not found"` |
| 400 | حاولت حجز رقم STANDARD | `"Standard numbers are assigned automatically and cannot be reserved"` |
| 409 | الرقم محجوز/مباع مسبقاً | `"Number is not available"` |

#### `POST /numbers/confirm-payment` — 🔒 محمي

يؤكد الدفع لرقم محجوز **من نفس المستخدم** ويحدّث `wallet.aioNumber` مباشرة إلى الرقم الجديد.

Request:
```json
{ "number": "999001" }
```

Response (`data`): سجل `NumberPool` بعد التحديث (`status: "SOLD"`, `reservationExpiresAt: null`).

أخطاء محتملة:
| كود | متى | message |
|---|---|---|
| 404 | الرقم غير موجود | `"Number not found"` |
| 409 | الرقم ليس بحالة محجوزة حالياً | `"Number is not currently reserved"` |
| 403 | الحجز يعود لمستخدم آخر | `"This reservation belongs to another user"` |
| **410 Gone** | **انتهت مهلة الـ 15 دقيقة** | `"Reservation has expired, please reserve the number again"` |

**سيناريو مهلة الحجز (مهم لتصميم الشاشة):** إذا وصلت 410، لا تحاول إعادة الإرسال — اعرض رسالة "انتهت المهلة" ورجّع المستخدم لشاشة اختيار رقم / نادِ `POST /numbers/reserve` من جديد على نفس الرقم (قد يكون أصبح متاحاً مجدداً تلقائياً بعد دقيقة واحدة كحد أقصى، لأن مهمة خلفية تُشغَّل كل دقيقة لتحرير الحجوزات المنتهية).

---

### Search

#### `GET /search?number=000222` — Public

Query params:
| اسم الحقل | مطلوب؟ | القيم |
|---|---|---|
| `number` | نعم | regex `^[0-9]{4,10}$` |

Response (`data`) عند الإيجاد: **نفس شكل** `GET /wallets/:aioNumber/public` بالضبط، لكن بفلترة أشد:
- تُعرض المحفظة فقط إذا كانت `wallet.visibility = PUBLIC` (لا `LINK_ONLY` هنا، هذا بحث عام وليس رابط مباشر).
- حقول `contactEntries` المعروضة: `PUBLIC` فقط (لا `LINK_ONLY`).

```json
{
  "aioNumber": "000222",
  "displayName": "عزيز عاصي",
  "bio": "مهندس برمجيات ومؤسس.",
  "address": "الرياض، السعودية",
  "workField": "تقنية",
  "contactEntries": [
    { "type": "EMAIL", "value": "aziz@example.com", "label": "البريد الشخصي" }
  ]
}
```

404 إذا: الرقم غير موجود، أو `visibility` ليست `PUBLIC` (نفس الرسالة العامة دائماً): `"No public profile found for this number"`.

**⚠️ Rate limit خاص بهذا الـ endpoint فقط: 30 طلب/60 ثانية لكل IP** (`SEARCH_THROTTLE_LIMIT`/`SEARCH_THROTTLE_TTL`، منفصل تماماً عن الحد العام 100/60s لبقية الـ API). عند تجاوزه:

```json
{
  "success": false,
  "statusCode": 429,
  "path": "/api/search",
  "timestamp": "...",
  "message": "ThrottlerException: Too Many Requests"
}
```
صمّم شاشة البحث بحيث: (1) لا تستدعي البحث مع كل ضغطة مفتاح (debounce ثانية واحدة على الأقل)، (2) تتعامل مع 429 بعرض "حاول لاحقاً" بدل شاشة خطأ عامة، (3) لا تكرر البحث تلقائياً بشكل حلقي عند 404.

كل بحث (ناجح أو لا) يُسجَّل داخلياً في `SearchLog` للمراقبة — لا يؤثر هذا على استجابة الـ API لكنه يعني أن نتائج البحث المتكررة المشبوهة قد تُراجَع لاحقاً من الإدارة.

---

### Marketing

#### `GET /marketing/consent` — 🔒 محمي

Response (`data`):
```json
{
  "id": "consent-uuid",
  "userId": "3e2f...-uuid",
  "optedIn": false,
  "region": null,
  "consentedAt": null,
  "revokedAt": null
}
```
(يُنشأ تلقائياً بـ `optedIn: false` عند التسجيل، لذا هذا الـ endpoint لا يرجّع 404 أبداً لمستخدم مسجّل دخول.)

#### `PATCH /marketing/consent` — 🔒 محمي

Request:
```json
{ "optedIn": true, "region": "الرياض" }
```
- `optedIn`: boolean **مطلوب** (ليس اختيارياً، أرسله دائماً حتى لو نفس القيمة الحالية).
- `region`: string اختياري (حتى 60 حرف) — حر النص، **ليس enum** (انظر ملاحظة الفلاتر بالأسفل).

Response (`data`): سجل الموافقة بعد التحديث. عند `optedIn: true` يُضبط `consentedAt = الآن` و`revokedAt = null`. عند `optedIn: false` يُضبط `revokedAt = الآن` (و`consentedAt` يبقى كما هو كسجل تاريخي).

---

## 3. سيناريوهات كاملة (End-to-End Flows)

### أ. التسجيل والدخول

```
1. المستخدم يملأ رقم الهاتف + كلمة المرور → POST /auth/register
2. خزّن accessToken + refreshToken في تخزين آمن (flutter_secure_storage مثلاً)
   لا تنسَ حفظ user.id / user.phone للعرض الفوري بدون طلب إضافي
3. أي طلب لاحق محمي → Header: Authorization: Bearer <accessToken>
4. عند استلام 401 من أي endpoint محمي:
   a. نادِ POST /auth/refresh-token بالـ refreshToken المخزّن
   b. لو نجح → خزّن التوكنين الجديدين → أعد تنفيذ الطلب الأصلي مرة واحدة فقط
   c. لو فشل (401 ثانية) → امسح التخزين المحلي → وجّه المستخدم لشاشة تسجيل الدخول
5. لتسجيل الدخول لاحقاً (جلسة جديدة): POST /auth/login بنفس الشكل، ونفس منطق التخزين
```

### ب. عرض/تعديل ملفي الشخصي (my wallet + my contact entries)

```
1. عند فتح شاشة "ملفي": نفّذ بالتوازي:
   - GET /users/me            (بيانات الحساب: الهاتف، الإيميل، الدور)
   - GET /wallets/me          (بيانات المحفظة + contactEntries كاملة)
2. شاشة التعديل: عدّل الحقول محلياً → عند الحفظ:
   - PATCH /wallets/me بالحقول المتغيرة فقط (displayName/bio/address/workField/visibility)
   - تذكّر: الاستجابة لا تحتوي contactEntries — لا تستبدل قائمة جهات الاتصال المعروضة بنتيجة هذا الطلب
3. لإدارة جهات الاتصال بشكل منفصل (شاشة "جهات الاتصال"):
   - GET /contact-entries لعرض القائمة
   - POST /contact-entries لإضافة سجل جديد (تذكّر: visibility الافتراضي PRIVATE إن لم تُحدَّد)
   - PATCH /contact-entries/:id لتعديل سجل (بما فيها visibility وحدها إن أردت)
   - DELETE /contact-entries/:id للحذف
```

### ج. البحث عن شخص برقم AIO-NUM

```
1. المستخدم يكتب رقم (4-10 خانات) في حقل بحث
2. Debounce ~500-1000ms → GET /search?number=<الرقم>
3. النتائج الممكنة:
   - 200: اعرض بطاقة الملف العام (الاسم، النبذة، العنوان، المجال، جهات الاتصال العامة فقط)
   - 404 "No public profile found for this number": اعرض "لا توجد نتائج" (لا تفرّق بصرياً بين
     "رقم غير موجود" و"موجود لكن خاص" — هذا مقصود من الباك اند لأسباب خصوصية)
   - 429: اعرض "الرجاء المحاولة لاحقاً" ولا تعيد المحاولة تلقائياً
4. ملاحظة: هذا البحث لا يحتاج توكن إطلاقاً (Public) — يمكن عرضه حتى لمستخدم غير مسجل دخول
```

### د. شراء/حجز رقم مميز (Premium/Gold) مع عدّاد تنازلي

```
1. شاشة "الأرقام المميزة": GET /numbers/available?tier=GOLD (أو PREMIUM، أو بدون tier لعرض الكل)
   اعرض price بعد تحويله من string إلى double
2. المستخدم يختار رقماً → POST /numbers/reserve { "number": "999001" }
   - خزّن reservationExpiresAt من الاستجابة، ابدأ عدّاد تنازلي محلي بالاعتماد على الفرق بين
     reservationExpiresAt والوقت الحالي (وليس افتراض 15 دقيقة ثابتة في الكود)
   - أثناء العد التنازلي: اعرض شاشة "أكمل الدفع خلال HH:MM:SS"
3. عند إتمام بوابة الدفع (خارج نطاق هذا الـ API حالياً): POST /numbers/confirm-payment { "number": "999001" }
   - 200: نجح الشراء → حدّث محلياً wallet.aioNumber بالرقم الجديد (أو نادِ GET /wallets/me مجدداً)
   - 410 Gone: انتهت المهلة قبل تأكيد الدفع → أوقف العدّاد → اعرض "انتهت مهلة الحجز" → دع المستخدم
     يعيد المحاولة (POST /numbers/reserve من جديد على نفس الرقم أو رقم آخر)
   - 409 "Number is not currently reserved": نفس معالجة 410 تقريباً (الحالة تغيّرت من تحت المستخدم)
4. إذا أغلق المستخدم التطبيق أثناء العد التنازلي: عند إعادة الفتح أعد جلب حالة الحجز عبر
   GET /numbers/available (إن عاد الرقم AVAILABLE فالحجز انتهى فعلاً) بدل الاعتماد على عدّاد محلي قديم
```

### هـ. تفعيل/إلغاء موافقة التسويق

```
1. شاشة الإعدادات: GET /marketing/consent → اعرض switch بحالة optedIn الحالية + region إن وُجدت
2. عند تبديل الـ switch: PATCH /marketing/consent { "optedIn": <true|false>, "region": "<اختياري>" }
   أرسل optedIn دائماً (حقل مطلوب) حتى لو كنت فقط تغيّر region
```

---

## 4. جدول الـ Enums (استخدمها حرفياً — case-sensitive)

| Enum | القيم المسموحة | يُستخدم في |
|---|---|---|
| `Visibility` | `PUBLIC`, `LINK_ONLY`, `PRIVATE` | `wallet.visibility`, `contactEntry.visibility` |
| `WalletStatus` | `ACTIVE`, `SUSPENDED` | `wallet.status` (لا يوجد endpoint حالياً للمستخدم لتغييره بنفسه) |
| `ContactType` | `PHONE`, `EMAIL`, `SOCIAL_INSTAGRAM`, `SOCIAL_TWITTER`, `SOCIAL_LINKEDIN`, `SOCIAL_TIKTOK`, `OTHER` | `contactEntry.type` |
| `NumberTier` | `STANDARD`, `PREMIUM`, `GOLD` | `numberPool.tier`, query `?tier=` |
| `NumberStatus` | `AVAILABLE`, `RESERVED`, `SOLD` | `numberPool.status` (لا تُرسَل من التطبيق، للقراءة فقط) |
| `Role` | `USER`, `ADMIN` | `user.role` (للقراءة فقط، لا علاقة لتطبيق المستخدم العادي بتغييره) |

---

## 5. ملاحظات لتصميم شاشات Flutter (UX، ليس فقط API)

- **فلترة بالـ enum:** أي شاشة اختيار `visibility` (للمحفظة أو لكل جهة اتصال) يجب أن تعرض بالضبط 3 خيارات ثابتة (`PUBLIC` / `LINK_ONLY` / `PRIVATE`) — لا تسمح بإدخال حر. نفس الشيء لـ `type` عند إضافة جهة اتصال (5 أنواع أساسية + `SOCIAL_TIKTOK` + `OTHER`).
- **`region` في Marketing ليس enum** (حقل نص حر بحد أقصى 60 حرف) — إذا أردت شاشة اختيار منطقة بقائمة ثابتة، القائمة نفسها **يجب أن تُدار من جهة التطبيق حالياً** (لا يوجد endpoint يرجّع قائمة المناطق المتاحة). فكّر بطلب endpoint مخصص لاحقاً (`GET /marketing/regions` مثلاً) إذا احتجتم قائمة موحّدة بين المستخدمين.
- **`workField` أيضاً نص حر** (لا enum) في المحفظة — نفس الملاحظة، لا توجد قائمة قيم ثابتة من الـ API لبناء فلتر عليها حالياً.
- **لا يوجد endpoint "تصفح/بحث متعدد النتائج"** بالمحافظ (حسب `workField` أو `region` أو غيرها) — الـ API الحالي يدعم فقط بحث دقيق برقم AIO-NUM واحد (`GET /search?number=`). أي شاشة "استكشف محافظ حسب المجال" تحتاج endpoint جديد لم يُبنَ بعد.
- **Query params للفلترة/الصفحات الموجودة فعلياً في الكود:**
  - `GET /numbers/available?tier=` — القيم: `STANDARD` | `PREMIUM` | `GOLD` (اختياري، بدونه = الكل).
  - `GET /search?number=` — حقل واحد مطلوب، وليس فلترة بالمعنى الدقيق (بحث دقيق برقم واحد).
  - `GET /admin/users?page=&limit=` — **تمت إضافته أثناء كتابة هذا التوثيق** (لم يكن موجوداً سابقاً: كان يرجّع كل المستخدمين دفعة واحدة بدون صفحات). الآن يدعم `page` (افتراضي 1) و`limit` (افتراضي 20، أقصى 100)، ويرجّع `{ items: [...], meta: { page, limit, total, totalPages } }`. هذا endpoint خاص بلوحة تحكم الإدارة (`role: ADMIN`) وليس جزءاً من تطبيق المستخدم العادي، لكن أذكره هنا لأنه مثال صريح ذكرتَه في طلبك.
- **الأسعار (`price`) تصل كنص (string) دائماً** من أي endpoint يرجّعها (`/numbers/available`, نتيجة `/numbers/reserve`/`confirm-payment`) — حوّلها لرقم قبل أي عملية حسابية أو فرز.
- **التواريخ** (`createdAt`, `updatedAt`, `reservedAt`, `reservationExpiresAt`, `consentedAt`, `revokedAt`) تصل كـ ISO-8601 UTC strings قياسية — استخدم `DateTime.parse(...).toLocal()` للعرض.
