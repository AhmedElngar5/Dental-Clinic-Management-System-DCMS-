# دليل تشغيل وتسليم نظام إدارة عيادة الأسنان (DCMS)

هذه الحزمة موحّدة وجاهزة للتشغيل الفوري عند العميل (الـ Backend API + واجهة React مدمجة داخل `wwwroot/` + سكربت قاعدة البيانات `Database/migrate.sql`).

---

## 1. المتطلبات على جهاز/سيرفر العميل (Windows)
1. **.NET 10 Hosting Bundle / ASP.NET Core Runtime 10.0** (لتشغيل `DentalClinic.API.exe` أو النشر عبر IIS).
2. **Microsoft SQL Server** (أي إصدار: SQL Server Express / Standard أو `MSSQLLocalDB`).

---

## 2. التشغيل السريع للعيادة (Kestrel / شبكة محلية)
1. فك ضغط الحزمة في مجلد مثل `C:\DCMS`.
2. اضغط ضغطتين على **`Start-Clinic.bat`** (أو من PowerShell نفّذ `powershell -ExecutionPolicy Bypass -File .\Setup-And-Run.ps1`).
   *(أو لتشغيله على عنوان الشبكة المحلية للعيادة على بورت 5000: `.\Start-Clinic.bat -ListenUrl "http://0.0.0.0:5000"`)*
3. في أول تشغيل فقط، سيطلب السكربت:
   - **Connection String** لقاعدة بيانات SQL Server (أو اضغط Enter لاستخدام `MSSQLLocalDB`).
   - **بريد واسم وكلمة مرور أول مدير نظام (`Admin`)** للعيادة (كلمة المرور 8+ أحرف وتحتوي حرف كبير وصغير ورقم ورمز).
   - يقوم السكربت تلقائياً بتوليد مفتاح `Jwt:SigningKey` عشوائي 256-bit، وتطبيق الجداول على SQL Server، وإنشاء بيانات العيادة الأساسية وأول حساب `Admin` في `appsettings.Production.json`.
4. افتح المتصفح على: `http://localhost:5000` وسجّل الدخول بحساب الـ `Admin` الذي أنشأته.
5. من داخل صفحة **Clinic Admin**، أنشئ حسابات الأطباء والاستقبال والمحاسب، وعدّل اسم العيادة وعنوانها وضريبتها من تبويب **Clinic Settings**.

---

## 3. النشر عبر IIS مع HTTPS (موصى به للإنتاج)
1. أنشئ قاعدة البيانات عبر تشغيل `Database/migrate.sql` على SQL Server (أو اضبط `Database:AutoMigrateOnStartup = true`).
2. انسخ `appsettings.Production.template.json` إلى `appsettings.Production.json` واضبط:
   - `ConnectionStrings:DefaultConnection`
   - `Jwt:SigningKey` (مفتاح عشوائي بطول >= 32 بايت)
   - `Server:EnableHttpsRedirection = true`
   - `Seed:InitialAdmin` لأول تشغيل فقط (ثم امسح كلمة المرور من الملف بعد إنشاء الحساب).
3. أنشئ موقعاً في IIS يشير إلى مجلد الحزمة (`No Managed Code` في Application Pool)، وفعّل شهادة SSL/HTTPS.
4. أعطِ حساب الـ Application Pool صلاحية القراءة والكتابة على مجلد `SecureStorage` (حيث تُحفظ صور الأشعة والمرفقات خارج `wwwroot`).

---

## 4. النسخ الاحتياطي (Backup)
لضمان عدم فقدان أي بيانات:
1. خذ نسخة احتياطية يومية من قاعدة البيانات `DentalClinicDb` في SQL Server.
2. خذ نسخة احتياطية يومية من مجلد `SecureStorage` (مرفقات المرضى والأشعة).
