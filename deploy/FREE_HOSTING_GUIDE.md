# دليل رفع المشروع على استضافة مجانية للتجربة (MonsterASP.NET أو Azure Free)

هذه الحزمة (`DCMS-Demo-Hosting.zip`) مهيأة بالكامل للنشر السريع للتجربة:
- تحتوي على **الـ Backend API + واجهة React مدمجة في `wwwroot/`**.
- منشورة بنمط **Self-Contained (`win-x64`)** فتعمل حتى لو لم يكن `.NET 10` مثبتاً على السيرفر المشترك.
- مفعّل بها `Database:AutoMigrateOnStartup = true` و `Seed:EnableDemoUsers = true` لإنشاء الجداول وبيانات التجربة (والأطباء والمرضى والحسابات الـ 4) تلقائياً عند أول زيارة للموقع.

---

> **تحذير أمني:** لا تستخدم بيانات تجريبية أو كلمات مرور معروفة مع أي بيانات مرضى حقيقية، ولا تفعّل `Seed:EnableDemoUsers` على استضافة عامة إلا بحسابات وكلمة مرور قوية خاصة بك يتم تدويرها أو تعطيلها فور الانتهاء.

## الطريقة الأولى (للتجربة على استضافة مجانية): MonsterASP.NET

1. أنشئ حساباً مجانياً على **https://www.monsterasp.net/** (الخطة المجانية تعطيك Website + SQL Server Database مجاناً).
2. من لوحة التحكم:
   - أنشئ موقعاً جديداً (Website)، واضبط إعدادات الـ Application Pool على **64-bit** و **.NET Core / No Managed Code**.
   - أنشئ قاعدة بيانات **SQL Server** جديدة، وانسخ الـ **Connection String** الخاص بها (وتأكد من تفعيل `Encrypt=True;TrustServerCertificate=False;MultipleActiveResultSets=true`).
3. فك ضغط الحزمة ثم اضبط ملف **`appsettings.Production.json`** (أو متغيرات البيئة) بالتالي:
   - `ConnectionStrings:DefaultConnection`: نص الاتصال الخاص بقاعدة البيانات.
   - `Jwt:SigningKey`: مفتاح عشوائي مستقل بطول 32 بايت على الأقل (64 حرف hex).
   - `Security:DataEncryptionKey`: مفتاح **AES-256-GCM** عشوائي مستقل بصيغة **Base64 بطول 32 بايت** (احتفظ بنسخة احتياطية آمنة منه — فقدانه يمنع قراءة السجلات الطبية المشفرة).
   - `Seed:InitialAdmin` لإنشاء أول حساب مدير بكلمة مرور قوية خاصة بك (`<your-strong-password>`).
   - بعد أول تشغيل وإنشاء الجداول وحساب المدير، اضبط `Database:AutoSeedOnStartup = false` وامسح `Seed:InitialAdmin:Password`.
   - فعّل **HTTPS** (`Server:EnableHttpsRedirection = true`).
4. ارفع محتويات المجلد (عن طريق File Manager أو FTP في MonsterASP) إلى مجلد الموقع الرئيسي (`wwwroot` الخاصة بالموقع / site root).
5. افتح رابط موقعك عبر `https://` وسجّل الدخول بحساب المدير الذي أنشأته.

*(ملاحظة: إذا رفضت الاستضافة Auto-Migrate، يمكنك استيراد ملف `Database/migrate.sql` يدوياً — تأكد من إعادة توليده أولاً عبر `dotnet ef migrations script --idempotent` ليشمل كل الترحيلات.)*

---

## الطريقة الثانية: Azure App Service (Free F1) + Azure SQL Database (Free Offer)

1. أنشئ **Azure SQL Database** (اختر الخطة المجانية: *Apply free offer*) واضبط جدار الحماية للسماح لـ Azure services.
2. أنشئ **Azure App Service** على Windows بخطة **F1 (Free)** (واضبط Stack على `.NET` و **64-bit**).
3. من **Environment variables** في App Service أضف:
   - Connection String باسم `DefaultConnection` (`Encrypt=True;TrustServerCertificate=False`).
   - المتغيرات:
     - `Jwt__SigningKey` (32+ بايت عشوائية مستقلة)
     - `Security__DataEncryptionKey` (مفتاح Base64 مستقل بطول 32 بايت)
     - `AllowedHosts` (اسم الدومين الخاص بك)
     - `Server__EnableHttpsRedirection = true`
     - `Database__AutoMigrateOnStartup = true` (لأول تشغيل فقط)
     - `Database__AutoSeedOnStartup = false` (بعد إنشاء أول حساب مدير عبر `Seed__InitialAdmin__*`)
4. ارفع ملف الحزمة عبر Kudu / ZipDeploy (`https://<app-name>.scm.azurewebsites.net/ZipDeployUI`).
