# سامانه بررسی جوشکاری لوله با هوش مصنوعی

یک MVP تمام‌پشته با Next.js، Prisma و PostgreSQL برای ارسال تصویر رادیوگرافی جوش، تحلیل آن با مدل چندوجهی از طریق OpenRouter، نمایش نتیجه و نگهداری تاریخچه بازرسی‌ها.

## نیازمندی‌ها

- Node.js نسخه ۲۰ یا جدیدتر
- PostgreSQL در حال اجرا

## راه‌اندازی محلی

ابتدا متغیرهای محیطی نمونه را کپی کنید و در صورت نیاز اطلاعات اتصال PostgreSQL را تغییر دهید:

```bash
cp .env.example .env
npm install
npx prisma migrate dev
npm run dev
```

سپس برنامه را در `http://localhost:3000` باز کنید.

## اجرای Production

در محیط Production پس از تنظیم متغیرهای محیطی، migrationها را بدون ساخت migration جدید اعمال کنید:

```bash
npm install
npx prisma migrate deploy
npm run build
npm start
```

## اجرا با Docker Compose

ابتدا تنظیمات Docker را بسازید و کلید OpenRouter را در فایل `.env` قرار دهید:

```bash
cp .env.docker.example .env
```

سپس برنامه و PostgreSQL را build و اجرا کنید:

```bash
docker compose up --build -d
docker compose ps
```

پس از اجرا، آدرس‌ها به این صورت هستند:

- رابط کاربری: `http://localhost:3050`
- API بک‌اند: `http://localhost:4050/api/inspections`
- PostgreSQL: `localhost:5050`

پروژه با Next.js به‌صورت تمام‌پشته ساخته شده است؛ بنابراین پورت‌های ۳۰۵۰ و ۴۰۵۰ هر دو به سرویس app متصل‌اند، ولی برای دسترسی کاربر و API به‌صورت جداگانه منتشر شده‌اند. سرویس `migrate` پیش از اجرای برنامه migrationهای Prisma را خودکار اعمال می‌کند و داده‌های PostgreSQL در volume با نام `weld_postgres_data` باقی می‌مانند.

برای مشاهده لاگ‌ها یا توقف سرویس‌ها:

```bash
docker compose logs -f app
docker compose down
```

دستور `docker compose down` داده‌های دیتابیس را حذف نمی‌کند. فقط اگر عمداً قصد حذف کامل اطلاعات را دارید از گزینه `-v` استفاده کنید.

## جریان اصلی برنامه

1. کاربر تصویر رادیوگرافی جوش را بارگذاری و اطلاعات بازرسی را تکمیل می‌کند.
2. سرور تصویر را برای تحلیل چندوجهی به OpenRouter ارسال می‌کند.
3. نتیجه ساختاریافته در PostgreSQL و از طریق Prisma ذخیره می‌شود.
4. گزارش تحلیل نمایش داده می‌شود و بازرسی‌های قبلی از داشبورد و تاریخچه قابل مشاهده‌اند.

فرمت‌های مجاز تصویر `JPEG`، `PNG` و `WebP` هستند و حداکثر حجم هر فایل ۸ مگابایت است.

## تنظیمات و امنیت

مقادیر لازم در `.env.example` مستند شده‌اند. `OPENROUTER_API_KEY` فقط باید در متغیرهای محیطی سرور قرار بگیرد؛ آن را در کد، Git یا متغیرهایی با پیشوند `NEXT_PUBLIC_` وارد نکنید. درخواست OpenRouter از مسیر سمت سرور انجام می‌شود و کلید نباید به مرورگر ارسال شود.

خروجی هوش مصنوعی ابزار پشتیبان تصمیم‌گیری است و تشخیص یا تعیین تکلیف نهاییِ تأییدشده محسوب نمی‌شود. پذیرش یا رد جوش باید توسط بازرس دارای صلاحیت و مطابق استاندارد و روش اجرایی پروژه انجام شود.

## Coolify

The production UI and API are one Next.js service. The browser calls the API on
the same origin at `/api/inspections`; do not deploy `../api` as this application's
backend.

For a self-contained Coolify deployment, choose **Docker Compose** and use
`docker-compose.coolify.yml`. Configure the public domain only on the `app`
service, using container port `3000`. Set these environment variables in Coolify:

```dotenv
POSTGRES_PASSWORD=use_a_long_url_safe_password
OPENROUTER_API_KEY=your_server_side_key
APP_URL=https://rust.avaniz.ir
```

The password should use URL-safe letters, numbers, `_`, or `-`, because it is
inserted into `DATABASE_URL`. The `postgres` service stores its data in the
`weld_postgres_data` volume, and the one-shot `migrate` service runs
`prisma migrate deploy` before the application starts.
