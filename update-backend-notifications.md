# Backend update — Notifications (pagination, read-all, push payload)

> وثيقة تسليم لجلسة الباك إند القادمة (`menu_syria_backend`).
> **الفرونت إند يعمل الآن بدون أي من هذه التعديلات** (يرجع تلقائياً للسلوك القديم)، لكن التعديلات أدناه
> ضرورية لكي يكون الـ pagination حقيقياً من السيرفر وتعليم الكل كمقروء سريعاً وصحيحاً، ولتحسين الـ push.

## 0. الوضع الحالي (تم التحقق منه من الكود)

| الموضوع | الحالي |
|---|---|
| `GET /notifications` | يعيد **مصفوفة كاملة** بلا pagination؛ `unread` مجرد query param، ويتم تجاهل `page`/`limit` (لا يعطي 400) |
| `PATCH /notifications/:id/read` | موجود، body: `{ isRead: boolean }` |
| تعليم الكل كمقروء | غير موجود (الفرونت يحاول `PATCH /notifications/read-all` ثم يرجع لتعليم كل إشعار على حدة) |
| Push | `PushNotificationsService.sendToUser` عبر FCM `sendEachForMulticast({ tokens, notification: { title, body }, data })` |
| `created_at` | عمود `timestamp without time zone` |

## 1. Pagination — `GET /notifications` (مطلوب)

**Query**

```
GET /notifications?page=1&limit=15&unread=true
```

- `page` (افتراضي 1) و`limit` (افتراضي 15، الحد الأعلى 100).
- `unread=true` يفلتر غير المقروء **على مستوى السيرفر** (قبل الـ pagination).
- الترتيب ثابت: `created_at DESC, id DESC` (الـ `id` كـ tie-breaker حتى لا تتكرر/تضيع عناصر بين الصفحات).

**Response** — نفس صيغة باقي الـ endpoints في المشروع:

```json
{
  "items": [ { "id": "…", "type": "subscription_expiring", "message": "…", "isRead": false, "createdAt": "2026-12-08T10:00:00.000Z", "referenceId": null, "subscriptionId": "…", "businessId": "…", "userId": "…" } ],
  "meta": { "page": 1, "limit": 15, "total": 61, "totalPages": 5 }
}
```

ملاحظات:
- `meta.total` يطابق الفلتر الحالي. الفرونت يستخدمه لعرض «عرض X من Y» ولعدّاد الجرس
  (يطلب `?page=1&limit=1&unread=true` ويقرأ `meta.total` — طلب واحد خفيف بدل تحميل القائمة).
- بما أن الفرونت يتحمّل المصفوفة القديمة والصيغة الجديدة، **لا حاجة لتنسيق نشر**: يمكن نشر الباك قبل أو بعد الفرونت.
- **`createdAt`**: يُفضّل إرجاعه ISO-8601 مع `Z` (UTC). العمود حالياً بلا منطقة زمنية؛ إن خرج بدون `Z`
  فالفرونت يفترضه UTC (وهو صحيح طالما السيرفر يكتب `now()` بتوقيت UTC — **تحقّقوا من إعداد timezone لاتصال TypeORM/Postgres**، فإن كان ينسخ توقيت Damascus فالوقت النسبي سيظهر بفرق ساعات).

**فهرس الأداء** (migration):

```sql
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON notifications (user_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications (user_id, created_at DESC) WHERE is_read = false;
```

## 2. تعليم الكل كمقروء — `PATCH /notifications/read-all` (مطلوب)

```
PATCH /notifications/read-all
→ 200 { "updated": 12 }
```

- `UPDATE notifications SET is_read = true WHERE user_id = :me AND is_read = false` (بحدود المستخدم الحالي فقط).
- **مهم:** يجب تسجيل هذا المسار **قبل** `PATCH /notifications/:id/read` في الـ controller حتى لا يُفسَّر `read-all` كـ `:id`.
- بدونه: الفرونت يضطر لجلب كل غير المقروء وتعليمه واحداً واحداً (5 طلبات متوازية) — يعمل لكنه بطيء ويكلّف طلبات كثيرة.

## 3. حمولة Push (FCM) — تحسينات موصى بها

الفرونت (service worker) يدعم الشكلين، ولا يعرض إشعاراً مكرراً في أيٍّ منهما.

الحمولة الموصى بها:

```ts
{
  tokens,
  notification: { title, body },            // يبقى: يعرضه المتصفح تلقائياً حتى لو الموقع مغلق
  data: {
    notificationId: notification.id,         // لمنع التكرار (tag) واستبدال إشعار مكرر
    type: notification.type,
    url: '/ar/dashboard/settings',           // مسار نسبي داخل الموقع (انظر الملاحظة)
  },
  webpush: {
    fcmOptions: { link: 'https://<domain>/ar/dashboard/settings' }, // رابط مطلق https
  },
}
```

- عند النقر على الإشعار يفتح الفرونت `data.url` (أو يركّز تبويباً مفتوحاً ويوجّهه إليه). **أي رابط خارج نطاق الموقع يُتجاهل.**
- **ملاحظة اللغة:** مسارات الفرونت تبدأ بـ `/{lang}/…`. إن لم يعرف الباك لغة المستخدم، يرسل `data.type` فقط
  (وبدون `url` يفتح النقر الصفحة الرئيسية للموقع). الاقتراح: إضافة عمود تفضيل لغة للمستخدم، أو إرسال `/ar/…` افتراضياً.
  خريطة النوع → الصفحة موجودة في الفرونت: `src/features/notifications/lib/href.ts`.
- `sendEachForMulticast`: **تنظيف التوكنات الميتة**. عند الأخطاء
  `messaging/registration-token-not-registered` و`messaging/invalid-registration-token` احذف التوكن من جدول `push_tokens`
  (إن لم يكن هذا مطبقاً حالياً).
- بديل (اختياري): رسائل **data-only** (بدون `notification`) لتحكم كامل بالعرض؛ الـ service worker يدعمها
  بحقول `title` و`body` داخل `data`. لا يلزم لأن الشكل الحالي يعمل.

## 4. اختياري — احتفاظ بالبيانات

- حذف/أرشفة الإشعارات المقروءة الأقدم من 90 يوماً (مهمة مجدولة) كي لا يكبر الجدول؛ الفرونت لا يتأثر.

## 5. اختبار القبول بعد التطبيق

1. `GET /notifications?page=1&limit=15` ← `items.length ≤ 15` و`meta.total` صحيح.
2. `GET /notifications?page=2&limit=15` ← عناصر مختلفة بلا تكرار.
3. `GET /notifications?unread=true&limit=1` ← `meta.total` = عدد غير المقروء الفعلي.
4. `PATCH /notifications/read-all` ← 200، ثم الخطوة 3 تعيد `total: 0`.
5. إرسال push حقيقي لجهاز مسجّل: يظهر مرة واحدة، والنقر يفتح الصفحة الصحيحة.
