# Master Bug Fix Report — Dental Clinic Management System (DCMS)

**تاريخ آخر تحديث:** 2026-12-11  
**الفرع:** `main`  
**إجمالي العيوب المكتشفة:** **34**  
**تم إصلاحه والتحقق منه (`FIXED AND VERIFIED`):** **34**  
**المتبقي (`STILL BROKEN` / `BLOCKED`):** **0**

---

## ملخص حسب الخطورة
| الخطورة | الإجمالي | FIXED AND VERIFIED | متبقي |
| :--- | :---: | :---: | :---: |
| **Critical** | 0 | 0 | 0 |
| **High** | 12 | 12 | 0 |
| **Medium** | 18 | 18 | 0 |
| **Low** | 4 | 4 | 0 |
| **الإجمالي** | **34** | **34** | **0** |

---

## السجل الكامل للعيوب والإصلاحات

### أولاً: العيوب الأمنية والصلاحيات (Security & Authorization — 8 عيوب)

| ID | الوصف | الخطورة | السبب الجذري | الملفات المعدلة | الإصلاح المنفّذ | التحقق | الحالة النهائية |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| **BUG-01** | طبيب يستطيع تعديل أو إلغاء خطة علاج وإجراءات طبيب آخر (IDOR) | `High` | `TreatmentPlanService` لم يتحقق من `plan.DoctorId == doctorId` أو `item.AssignedDoctorId == doctorId` | `TreatmentPlanService.cs` | فرض فحص ملكية المؤلف/المعيّن (`403 Forbidden`) | xUnit `SecurityAndIntegrity_*` + Chrome | `FIXED AND VERIFIED` |
| **BUG-02** | تسريب Side-Channel للمحاسب لمعرفة المرضى أصحاب التنبيهات الطبية عبر `?hasAlerts=true` | `High` | تطبيق فلتر `hasAlerts` قبل فحص `canSeeClinicalAlertFlag` وظهور الفلتر بالواجهة | `PatientService.cs`, `PatientsPage.tsx` | تجاهل الفلتر للمحاسب في الباك إند وإخفاء الفلتر والعمود في الواجهة | xUnit `SecurityAndIntegrity_*` + Chrome screenshot | `FIXED AND VERIFIED` |
| **BUG-03** | استمرار صلاحية الـ JWT بعد تعطيل حساب المستخدم | `High` | التحقق من الـ JWT لم يفحص `AspNetUsers.IsActive` و`/api/auth/me` لم يرفض غير الفعّال | `ServiceExtensions.cs`, `AuthController.cs` | فحص `IsActive` في `JwtBearerEvents.OnTokenValidated` وفي `Me()` | xUnit `Auth_UnauthenticatedBlocked_*` | `FIXED AND VERIFIED` |
| **BUG-04** | استمرار صلاحية الـ JWT والـ Refresh Token بعد تخفيض أدوار المستخدم (`Role Demotion`) أو تغيير كلمة السر | `High` | `UpdateUserRolesAsync` لم يحدّث `SecurityStamp` ولم يلغِ الـ Refresh Tokens، ولم يُفحص `SecurityStamp` في الـ JWT | `CoreInterfaces.cs`, `JwtTokenService.cs`, `ServiceExtensions.cs`, `IdentityService.cs` | تضمين Claim `sstamp` والتحقق منه في `OnTokenValidated` + تدوير `SecurityStamp` وإلغاء RefreshTokens عند تعديل الأدوار | xUnit `SecurityStamp_RoleDemotionInvalidatesJwt_*` | `FIXED AND VERIFIED` |
| **BUG-05** | الطبيب المعطّل ملفه (`Doctor.IsActive = false`) يستطيع تنفيذ عمليات طبية | `High` | الخدمات الإكلينيكية قرأت `doctor_id` من الـ JWT دون فحص `Doctors.IsActive` | `MedicalRecordService.cs`, `DentalChartService.cs`, `PrescriptionService.cs`, `TreatmentPlanService.cs`, `AppointmentService.cs`, `DoctorService.cs` | التحقق من نشاط ملف الطبيب في الداتابيز قبل كل عملية إكلينيكية (`403 Forbidden`) | xUnit `BusinessLogic_PatientOverlapBlocked_*` | `FIXED AND VERIFIED` |
| **BUG-06** | إظهار كلمة سر الأدمن بنص مكشوف في `window.prompt()` عند Reset Password | `High` | استخدام `window.prompt()` لإدخال كلمة السر الجديدة | `AdminPage.tsx` | استبداله بـ Modal داخلي مع `<input type="password">` مقنّع | Chrome Phase 8 (`admin-reset-modal.png`) | `FIXED AND VERIFIED` |
| **BUG-07** | تضمين بيانات الدخول التجريبية داخل نسخة الإنتاج من الـ Frontend | `Medium` | عدم تقييد لوحة Quick-Fill بـ `import.meta.env.DEV` | `LoginPage.tsx`, `vite-env.d.ts`, `build-client-package.ps1` | قصرها على `DEV` أو `VITE_ENABLE_DEMO_LOGIN=true` | فحص `frontend/dist/assets/*.js` (`False`) | `FIXED AND VERIFIED` |
| **BUG-08** | غياب ترويسات الأمان HTTP Security Headers وHSTS | `Medium` | عدم إضافة Middleware للترويسات الأمنية في `Program.cs` | `Program.cs` | إضافة `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` و`UseHsts()` | xUnit `SecurityAndIntegrity_*` | `FIXED AND VERIFIED` |

---

### ثانياً: عيوب منطق الأعمال وقاعدة البيانات والتزامن (Business Logic, DB & Concurrency — 10 عيوب)

| ID | الوصف | الخطورة | السبب الجذري | الملفات المعدلة | الإصلاح المنفّذ | التحقق | الحالة النهائية |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| **BUG-09** | تعارض تزامن الفواتير المتزامنة (`500` بدل `409`) واسم Index خطأ في `catch` | `High` | توليد `InvoiceNumber` بـ `Max(Id)+1` بدون Lock + اسم Index غير مطابق (`UX_*` بدل `IX_InvoiceItems_TreatmentItemId`) | `BillingService.cs`, `ApplicationDbContext.cs`, `CoreInterfaces.cs` | إضافة `AcquireNamedLockAsync` (`sp_getapplock`) في الفواتير والدفعات ومطابقة اسم الـ Index الحقيقي | xUnit `SecurityAndIntegrity_*` (تزامن 201+409) | `FIXED AND VERIFIED` |
| **BUG-10** | إمكانية حجز نفس المريض عند دكتورين مختلفين في نفس التوقيت | `High` | `AppointmentService` فحص تعارض الطبيب والكرسي ولم يفحص تعارض المريض | `AppointmentService.cs` | إضافة `patientConflict` (`409 Conflict`) + قفل `DCMS_PatientBooking_{patientId}` | xUnit `BusinessLogic_PatientOverlapBlocked_*` | `FIXED AND VERIFIED` |
| **BUG-11** | تعارض `Max(Id)+1` عند الإنشاء المتزامن للمرضى والأطباء والموظفين وخطط العلاج والروشتات | `High` | غياب `sp_getapplock` حول توليد الأكواد الفريدة (`PAT-`, `DOC-`, `EMP-`, `TP-`, `RX-`) | `PatientService.cs`, `DoctorService.cs`, `AdminServices.cs`, `TreatmentPlanService.cs`, `PrescriptionService.cs` | تغليف التوليد والحفظ بـ `ExecuteInTransactionAsync` + `AcquireNamedLockAsync` | xUnit 3 طلبات `POST /api/patients` متزامنة | `FIXED AND VERIFIED` |
| **BUG-12** | إلغاء خطة علاج يترك عناصرها `Planned` قابلة للفوترة والحجز والظهور على الشارت | `Medium` | عدم تمرير الإلغاء للعناصر المفتوحة وعدم فحص `TreatmentPlan.Status != Cancelled` | `TreatmentPlanService.cs`, `BillingService.cs`, `AppointmentService.cs`, `DentalChartService.cs` | إلغاء متتابع للعناصر المفتوحة + منع إلغاء المفوتر + حراسة الفوترة والمواعيد والشارت | xUnit `SecurityAndIntegrity_*` | `FIXED AND VERIFIED` |
| **BUG-13** | خطأ تحويل التوقيت (`DateTime.SpecifyKind`) وحافة DST في `Africa/Cairo` | `Medium` | إسقاط الـ Offset المحلي بدل `ToUniversalTime()` وغياب فحص `IsInvalidTime` | `AppointmentService.cs`, `DoctorService.cs` | دالة `NormalizeUtc` + معالجة `IsInvalidTime` | xUnit `Appointments_*` + `Clinical_*` | `FIXED AND VERIFIED` |
| **BUG-14** | نقص Validation للأطوال وقيم الـ Enums وملكية موعد الروشتة (يسبب أخطاء `500`) | `Medium` | غياب فحص `Enum.IsDefined` و`MaxLength` قبل الوصول لـ SQL Server | `PatientService.cs`, `DoctorService.cs`, `DentalChartService.cs`, `MedicalRecordService.cs`, `PrescriptionService.cs`, `TreatmentPlanService.cs`, `AdminServices.cs` | إضافة Validation شاملة ترجع `400 BadRequest` وفحص ملكية موعد الروشتة | xUnit `SecurityAndIntegrity_*` | `FIXED AND VERIFIED` |
| **BUG-15** | سماح للـ Receptionist/Doctor بتعطيل المريض وقبول أرقام هواتف عشوائية | `Medium` | عدم قصر `IsActive` على `Admin` وغياب Regex للهاتف | `PatientService.cs` | قصر تعديل `IsActive` على `Admin` وإضافة Regex للهاتف | xUnit `BusinessLogic_PatientOverlapBlocked_*` | `FIXED AND VERIFIED` |
| **BUG-16** | بقاء ملف مرفق يتيم على القرص لو فشل الحفظ في قاعدة البيانات | `Medium` | كتابة الملف قبل `SaveChangesAsync` بدون Cleanup في `catch` | `PatientService.cs` | حذف الملف المخزن تلقائياً عند فشل `SaveChangesAsync` | مراجعة كود + xUnit FileUpload | `FIXED AND VERIFIED` |
| **BUG-17** | استعلام N+1 في `IdentityService.ListUsersAsync` | `Medium` | استدعاء `GetRolesAsync` داخل حلقة `foreach` لكل مستخدم | `IdentityService.cs` | جلب كل أدوار المستخدمين في استعلام `Join` واحد | xUnit `Admin_*` + Chrome `/admin` | `FIXED AND VERIFIED` |
| **BUG-18** | اعتبار النص `"None"` في `ChronicConditions` تنبيهاً طبياً أحمر | `Low` | `HasMedicalAlerts` فحص عدم الفراغ فقط وبذور البيانات وضعت `"None"` | `PatientEntities.cs`, `DatabaseSeeder.cs`, `PatientProfilePage.tsx` | تجاهل قيم Placeholder (`None`, `N/A`, `Nil`, `-`) في الدومين والواجهة | xUnit + Chrome `/patients/1` | `FIXED AND VERIFIED` |

---

### ثالثاً: عيوب الواجهة وتجربة الاستخدام والتجاوب (UI/UX & Frontend — 14 عيب)

| ID | الوصف | الخطورة | السبب الجذري | الملفات المعدلة | الإصلاح المنفّذ | التحقق | الحالة النهائية |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :---: |
| **BUG-19** | اختفاء رأس ملف المريض بالكامل للمحاسب في `/patients/:id` | `High` | تخطي `/overview` للمحاسب دون طلب `/api/patients/{id}` | `PatientProfilePage.tsx` | جلب `/api/patients/{id}` وعرض الهوية بدون بيانات طبية | Chrome (`05-accountant-header-fixed.png`) | `FIXED AND VERIFIED` |
| **BUG-20** | انهيار التخطيط على الموبايل (`375px` — المحتوى `119px`) | `High` | سايدبار ثابت بعرض `256px` بدون Drawer | `Layout.tsx` | شريط علوي للموبايل + Slide-over Drawer + Backdrop | Chrome (`03-mobile-375-fixed.png`, 5 مقاسات) | `FIXED AND VERIFIED` |
| **BUG-21** | بقاء التبويبات المكسورة عند `/patients/999999` وإرسال `/NaN` عند `/patients/abc` | `High` | غياب فحص `patientId` وعدم إيقاف عرض التبويبات عند 404 | `PatientProfilePage.tsx` | التحقق من الرقم + بطاقة `"Patient Profile Unavailable"` وزر رجوع | Chrome (`edge-patient-999999-fixed.png`) | `FIXED AND VERIFIED` |
| **BUG-22** | إظهار زر `No-Show` على المواعيد `Checked In` (يضرب 422) وأزرار لأطباء آخرين (تضرب 403) وتجمّد وقت الـ Slot القديم عند تغيير التاريخ | `Medium` | شروط إظهار الأزرار لم تطابق قواعد الباك إند ولم يُصفّر `form.time` | `AppointmentsPage.tsx` | تصحيح شروط الأزرار لـ `status <= 2` و`user.doctorId` وتصفير الـ Slots والوقت | Chrome (`02-checkedin-noshow-fixed.png`) | `FIXED AND VERIFIED` |
| **BUG-23** | ظهور أزرار `Edit Draft` / `Finalize` / `Start` / `Cancel` لأطباء غير مالكي السجل/الخطة وعدم تصفير `<input type="file">` | `Medium` | غياب فحص `user.doctorId` وغياب `fileInputRef` | `PatientProfilePage.tsx` | ربط الأزرار بملكية الطبيب وحالة الخطة + تصفير حقل الملف بـ `ref` | Chrome (د. عمر vs د. سلمى) | `FIXED AND VERIFIED` |
| **BUG-24** | استخدام `window.prompt()` لإلغاء الموعد وVoid الفاتورة وReverse الدفع | `Medium` | نوافذ متصفح بدائية غير متناسقة | `AppointmentsPage.tsx`, `BillingPage.tsx` | Modals داخلية نظيفة مع Validation | Chrome Phase 8 (`NativePrompts: 0`) | `FIXED AND VERIFIED` |
| **BUG-25** | غياب منع الإرسال المزدوج (Double-Submit) عبر نماذج النظام | `Medium` | غياب حالة `submitting` لتعطيل أزرار الإرسال | `Layout.tsx`, `PatientsPage.tsx`, `PatientProfilePage.tsx`, `AppointmentsPage.tsx`, `DoctorsPage.tsx`, `BillingPage.tsx`, `AdminPage.tsx` | إضافة `submitting` وتعطيل كل أزرار الإرسال أثناء الطلب | بناء `tsc -b` + اختبار Chrome | `FIXED AND VERIFIED` |
| **BUG-26** | غياب الـ Pagination في المواعيد والفواتير والدفعات والموظفين وسجل التدقيق | `Medium` | جلب صفحة أولى ثابتة وتجاهل `totalPages` | `AppointmentsPage.tsx`, `BillingPage.tsx`, `AdminPage.tsx` | أزرار `Previous / Page X of Y / Next` وتصفير الصفحة مع الفلاتر | بناء `tsc -b` + Chrome | `FIXED AND VERIFIED` |
| **BUG-27** | غياب واجهة تعديل أدوار المستخدمين وتفعيل/تعطيل الكراسي وحقول الإجراء الكاملة والـ Time Zone في لوحة الأدمن | `Medium` | نقاط النهاية موجودة في الباك إند ولم تُربط بالكامل بالواجهة | `AdminPage.tsx` | إضافة Modal تعديل الأدوار، أزرار الكراسي، حقول الإجراء، وحقل Time Zone | Chrome Phase 8 | `FIXED AND VERIFIED` |
| **BUG-28** | تزاحم بيانات الطبيب والتفاف شارات `DOC-002` و`PAT-0001` على `360px` + غياب شارة `Inactive` وLabels | `Medium` | `grid-cols-3` بدون Breakpoint وغياب `whitespace-nowrap` و`<label>` | `DoctorsPage.tsx`, `PatientProfilePage.tsx`, `AppointmentsPage.tsx` | `grid-cols-1 sm:grid-cols-3` + `whitespace-nowrap` + شارة `Inactive` + `<label>` | Chrome (`doctors-small-360-fixed.png`) | `FIXED AND VERIFIED` |
| **BUG-29** | انهيار التطبيق عند تلف JSON في `localStorage.dcms_user` | `Medium` | `JSON.parse` بدون `try/catch` في `AuthContext` | `AuthContext.tsx` | تغليفه بـ `try/catch` ومسح التخزين الفاسد تلقائياً | Chrome E2E | `FIXED AND VERIFIED` |
| **BUG-30** | تداخل أشرطة رسم Revenue vs. Collections داخل Flex واحد | `Low` | وضع شريطين عرض 100% جنباً إلى جنب بدل التكديس | `DashboardPage.tsx` | فصلهم لشريطين مكدسين متناسبين + حالة Loading | Chrome | `FIXED AND VERIFIED` |
| **BUG-31** | جدول مرضى أبيض فارغ عند عدم وجود نتائج + غياب فلاتر البحث في الأطباء والفواتير + غياب رسائل النجاح في الأدمن | `Low` | غياب Empty States وأشرطة الفلترة ورسائل التأكيد | `PatientsPage.tsx`, `DoctorsPage.tsx`, `BillingPage.tsx`, `AdminPage.tsx` | إضافة Empty States وفلاتر البحث ورسائل النجاح القابلة للإغلاق | Chrome | `FIXED AND VERIFIED` |
| **BUG-32** | تثبيت نص `EGP` يدوياً بدل قراءة عملة العيادة من الإعدادات | `Low` | عدم جلب `currencyCode` من `/api/clinic/settings` | `DashboardPage.tsx`, `BillingPage.tsx`, `PatientProfilePage.tsx`, `DoctorsPage.tsx`, `AdminPage.tsx` | ربط العملة ديناميكياً بإعدادات العيادة | Chrome + `tsc -b` | `FIXED AND VERIFIED` |
| **BUG-33** | عدم ترجمة رسالة عدم تطابق كلمة المرور للعربية عند التسجيل الذاتي للمريض | `Medium` | نص Validator (`"Passwords do not match."`) لم يكن مربوطاً في `GlobalExceptionHandler.MessageResourceMap` | `GlobalExceptionHandler.cs`, `SharedResource.resx`, `SharedResource.ar.resx` | ربط الرسالة ورسالة تاريخ الميلاد المستقبلي بملفات `.resx` العربية والإنجليزية | xUnit `PatientSelfRegistration_*` (`Accept-Language: ar`) | `FIXED AND VERIFIED` |
| **BUG-34** | ظهور المواعيد المكتملة (`Completed`) داخل تبويب المواعيد القادمة (`Upcoming`) في لوحة الطبيب والاستقبال | `Medium` | فلترة `upcomingQueue` على `fromUtc` فقط دون استبعاد الحالات النهائية (`status > 3`) | `DashboardPage.tsx` | تصفية `upcomingQueue` للحالات النشطة فقط (`status <= 3`) | Chrome (`dental-06-dentist-queue-en.png`) | `FIXED AND VERIFIED` |

---

## ملخص نتائج الاختبارات النهائية (محدّث بتاريخ 2026-12-11 بعد تخصيص طب الأسنان وبوابة المريض)
- **البناء (`.NET 10`):** `Build succeeded — 0 Errors, 0 Warnings`
- **بناء الفرونت إند (`tsc -b && vite build`):** ناجح بدون أخطاء (`HardcodedPasswordInProdBundle=False`، `PhysicalDirectionalCssHits=0`)
- **اختبارات xUnit الآلية (`dotnet test DentalClinic.slnx`):** **40 / 40 Passed** (18 Unit + 22 SQL Server Integration، شاملةً 3 اختبارات جديدة كاملة للتسجيل الذاتي للمريض، عزل IDOR/RBAC، حجز المواعيد بالتزامن، تأكيد ورفض الطبيب، وتحرير الأوقات الملغاة والمرفوضة)
- **اختبارات المتصفح الفعلية بعد التحديث (Google Chrome عبر Playwright — 60 / 60 Passed في الجولة الأخيرة، 0 Failed):**
  - جولة التسجيل الذاتي للمريض، اختيار طبيب الأسنان، الحجز المباشر، تأكيد/رفض الطبيب، إلغاء المريض، العربية RTL والموبايل `360×800` (`verify-dental-patient-booking.mjs`): **29 / 29 Passed**
  - جولة Regression واجهات المدير (`verify-admin-redesign.mjs`): **14 / 14 Passed**
  - جولة Regression واجهات الطبيب والمخطط السني (`verify-doctor-redesign.mjs`): **17 / 17 Passed**
- **التحقق المباشر من SQL Server (`sqlcmd`):** تأكيد تطبيق Migration `20261211092500_AddPatientUserLink` وحفظ المريض الجديد (`PAT-1008` المرتبط بـ `UserId=1006` وتشفير PBKDF2) والمواعيد المرفوضة والملغاة بأسبابها وسجلات `AuditLogs`.
- **الحكم النهائي:** **جاهز للتسليم (`READY`) — 0 عيوب حرجة أو متبقية.**
