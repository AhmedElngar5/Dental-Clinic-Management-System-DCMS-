# دليل رفع المشروع على استضافة مجانية للتجربة (MonsterASP.NET أو Azure Free)

هذه الحزمة (`DCMS-Demo-Hosting.zip`) مهيأة بالكامل للنشر السريع للتجربة:
- تحتوي على **الـ Backend API + واجهة React مدمجة في `wwwroot/`**.
- منشورة بنمط **Self-Contained (`win-x64`)** فتعمل حتى لو لم يكن `.NET 10` مثبتاً على السيرفر المشترك.
- مفعّل بها `Database:AutoMigrateOnStartup = true` و `Seed:EnableDemoUsers = true` لإنشاء الجداول وبيانات التجربة (والأطباء والمرضى والحسابات الـ 4) تلقائياً عند أول زيارة للموقع.

---

## الطريقة الأولى (الأسهل والأسرع مجاناً بدون فيزا): MonsterASP.NET

1. أنشئ حساباً مجانياً على **https://www.monsterasp.net/** (الخطة المجانية تعطيك Website + SQL Server Database مجاناً).
2. من لوحة التحكم:
   - أنشئ موقعاً جديداً (Website)، واضبط إعدادات الـ Application Pool على **64-bit** و **.NET Core / No Managed Code**.
   - أنشئ قاعدة بيانات **SQL Server** جديدة، وانسخ الـ **Connection String** الخاص بها (وتأكد من وجود `;MultipleActiveResultSets=true;TrustServerCertificate=True`).
3. فك ضغط `DCMS-Demo-Hosting.zip` ثم افتح ملف **`appsettings.Production.json`** وضع الـ Connection String مكان `REPLACE_WITH_YOUR_SQL_SERVER_CONNECTION_STRING`.
4. ارفع محتويات المجلد (عن طريق File Manager أو FTP في MonsterASP) إلى مجلد الموقع الرئيسي (`wwwroot` الخاصة بالموقع / site root).
5. افتح رابط موقعك (مثلاً `https://your-site.runasp.net`):
   - في أول فتحة فقط سيأخذ 10–15 ثانية لإنشاء الجداول والبذور تلقائياً.
   - ستظهر شاشة الدخول وبها أزرار **Dev Seed Quick-Fill Accounts** لتجربة كل الأدوار فوراً:
     - **Admin:** `admin@dentalclinic.local` / `ClinicUser@2026!`
     - **Receptionist:** `reception@dentalclinic.local` / `ClinicUser@2026!`
     - **Doctor:** `dr.salma@dentalclinic.local` / `ClinicUser@2026!`
     - **Accountant:** `accountant@dentalclinic.local` / `ClinicUser@2026!`

*(ملاحظة: إذا رفضت الاستضافة Auto-Migrate، يمكنك استيراد ملف `Database/migrate.sql` يدوياً من أداة SQL في لوحة التحكم.)*

---

## الطريقة الثانية: Azure App Service (Free F1) + Azure SQL Database (Free Offer)

1. أنشئ **Azure SQL Database** (اختر الخطة المجانية: *Apply free offer*) واضبط جدار الحماية للسماح لـ Azure services.
2. أنشئ **Azure App Service** على Windows بخطة **F1 (Free)** (واضبط Stack على `.NET` و **64-bit**).
3. من **Environment variables** في App Service أضف:
   - Connection String باسم `DefaultConnection`
   - المتغيرات: `Jwt__SigningKey` (32+ حرف عشوائي)، `Database__AutoMigrateOnStartup = true`، `Seed__EnableDemoUsers = true`، `Seed__DefaultPassword = ClinicUser@2026!`
4. ارفع ملف `DCMS-Demo-Hosting.zip` عبر Kudu / ZipDeploy (`https://<app-name>.scm.azurewebsites.net/ZipDeployUI`).
