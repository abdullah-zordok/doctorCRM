# رِفق | Rifq

نظام عيادة لطبيب واحد وموظف استقبال. يوم العيادة كله في خط واحد يراه الاثنان معًا: من لم يصل بعد، ومن ينتظر، ومن عند الطبيب، ومن عليه أن يدفع، ومن انتهى.

![شاشة الطبيب](docs/doctor.png)

![شاشة الاستقبال](docs/reception.png)

**جرّبه:** افتح [rifq-az.vercel.app](https://rifq-az.vercel.app) واختر «ادخل كطبيب» أو «ادخل كموظف استقبال». تُفتح لك نسخة خاصة بمرضى وهميين وتُمسح بعد 24 ساعة.

## ماذا يعمل

- **الاستقبال:** حجز، ونقل، وإلغاء، وحضور بدون موعد، وتحصيل كامل أو جزئي، وإلغاء دفعة بسبب مكتوب، وإيصال مطبوع.
- **الطبيب:** المريض التالي مع حساسيته وآخر زيارة، وكتابة الزيارة مع حفظ تلقائي، ووصفة مطبوعة، وتوقيع، وملحقات بعد التوقيع.
- **تنبيه الحساسية:** قاعدة ثابتة في الكود توقف التوقيع إذا كان في الوصفة دواء عند المريض حساسية منه، حتى يكتب الطبيب السبب.
- **الخصوصية:** موظف الاستقبال لا يرى التشخيص ولا ملاحظات الزيارة، والخادم هو من يمنع ذلك وليس الشاشة فقط.
- **المساعد:** يجيب من بيانات العيادة، ويجهّز الموعد وينتظر تأكيدك. لا يشخّص ولا يقترح دواء. الأسئلة الجاهزة تعمل بدون ذكاء اصطناعي.
- عربي وإنجليزي، كمبيوتر وجوال.

**غير موجود:** التأمين ومنصة نفيس، والفوترة الإلكترونية لهيئة الزكاة، ورسائل واتساب، والفروع المتعددة. وفحص الأدوية يعرف نحو 50 دواء شائعًا فقط، وهو شبكة أمان وليس مرجعًا دوائيًا.

---

## For developers

A clinic system for one doctor and a receptionist, Arabic first. Live demo: [rifq-az.vercel.app](https://rifq-az.vercel.app). React 19, Vite, Tailwind 4, a Hono API, Postgres through Drizzle. One Vercel project serves both the site and the API.

```bash
pnpm install
pnpm dev      # site on :5180, API on :4010, database inside .data/ (no setup)
pnpm test     # runs against a real Postgres engine in memory
```

| Folder | What is in it |
|---|---|
| `shared/` | Rules used by both sides: input checks, money in halalas, Riyadh time, patient flow, medicine and allergy list |
| `server/` | API routes, services, database schema |
| `src/` | The interface |
| `drizzle/` | Database migrations, applied on each deploy |
| `ai-worker/` | A small Cloudflare Worker that lends the assistant Cloudflare's free AI allowance |

**Deploying:** set `DATABASE_URL` to any Postgres. For the assistant, deploy `ai-worker/` (`npx wrangler deploy`, then `npx wrangler secret put KEY`) and set `AI_URL`, `AI_KEY` and `AI_MODEL`. Any OpenAI-compatible endpoint works. See `.env.example`.

**Decisions worth knowing**

- A double booking is impossible: the database holds one booking per time, not just the form.
- Payments are never edited or deleted, only cancelled with a reason. A repeated press cannot take money twice.
- A signed visit is locked. Corrections go below it with a name and a time.
- VAT follows ZATCA's healthcare guideline: 15%, borne by the state for Saudi citizens.
- Every demo visitor gets a separate clinic, so nobody sees another visitor's changes.

Design rules are in [DESIGN.md](DESIGN.md), product rules in [PRODUCT.md](PRODUCT.md).

The first version of this project is kept under the tag `v1-old-clinic`.
