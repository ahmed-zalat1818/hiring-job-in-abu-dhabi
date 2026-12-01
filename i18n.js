// Bilingual support (Arabic + English) for Hiring Job in Abu Dhabi.
// One dictionary: every user-facing UI string lives here in both languages.
// Job CONTENT (titles, descriptions, requirements written by employers) is
// NOT translated — it stays exactly as posted. Only the site UI is translated.
// Stored values stay as they are: fields/areas are stored in Arabic and are
// mapped to English labels for display; job types are stored in English.

const STRINGS = {
  // ---- site / nav ----
  site_name: { ar: 'وظائف أبوظبي', en: 'Abu Dhabi Jobs' },
  site_tagline: { ar: 'Hiring Job in Abu Dhabi', en: 'Hiring Job in Abu Dhabi' },
  nav_home: { ar: 'الرئيسية', en: 'Home' },
  nav_jobs: { ar: 'الوظائف', en: 'Jobs' },
  nav_dashboard_seeker: { ar: 'لوحتي', en: 'My Dashboard' },
  nav_cvs: { ar: 'سيرتي الذاتية', en: 'My CVs' },
  nav_dashboard_company: { ar: 'لوحة الشركة', en: 'Company Dashboard' },
  nav_post_job: { ar: 'انشر وظيفة', en: 'Post a Job' },
  nav_admin: { ar: 'لوحة التحكم', en: 'Admin Dashboard' },
  nav_pricing: { ar: 'الاشتراكات', en: 'Subscriptions' },
  nav_login_seeker: { ar: 'دخول الباحثين', en: 'Job Seeker Sign In' },
  nav_login_company: { ar: 'دخول الشركات', en: 'Company Sign In' },
  nav_register_seeker: { ar: 'تسجيل باحث', en: 'Register as Job Seeker' },
  nav_register_company: { ar: 'تسجيل شركة', en: 'Register Company' },
  nav_login_admin: { ar: 'دخول المدير', en: 'Admin Sign In' },
  nav_logout: { ar: 'تسجيل الخروج', en: 'Sign Out' },
  role_seeker: { ar: 'باحث', en: 'Job Seeker' },
  role_company: { ar: 'شركة', en: 'Company' },
  role_admin: { ar: 'مدير', en: 'Admin' },
  lang_switch_to_en: { ar: 'English', en: 'English' },
  lang_switch_to_ar: { ar: 'العربية', en: 'العربية' },
  account_btn: { ar: 'الحساب', en: 'Account' },
  account_group_seekers: { ar: 'للباحثين عن عمل', en: 'For Job Seekers' },
  account_group_companies: { ar: 'للشركات', en: 'For Companies' },
  account_group_admin: { ar: 'الإدارة', en: 'Administration' },
  // ---- footer ----
  footer_about: { ar: 'منصة توظيف في أبوظبي — أصحاب العمل ينشرون الوظائف، والباحثون يتقدمون ويرفعون سيرتهم الذاتية.', en: 'A job platform in Abu Dhabi — employers post jobs, and job seekers apply and upload their CVs.' },
  footer_links: { ar: 'روابط سريعة', en: 'Quick Links' },
  footer_note_title: { ar: 'ملاحظة', en: 'Note' },
  footer_note: { ar: 'الدفع الإلكتروني الحقيقي غير متصل بعد؛ الاشتراكات تتم عبر طلب ترقية وموافقة المدير.', en: 'Real online payment is not connected yet; subscriptions work through an upgrade request approved by the admin.' },
  footer_rights: { ar: 'جميع الحقوق محفوظة.', en: 'All rights reserved.' },
  meta_default: { ar: 'منصة وظائف أبوظبي — ابحث عن وظائف في أبوظبي، قدّم سيرتك الذاتية، وانشر وظائف شركتك. توظيف بلا وسطاء.', en: 'Abu Dhabi Jobs — find jobs in Abu Dhabi, apply with your CV, and post your company\u2019s jobs. Hiring without middlemen.' },
  error_title: { ar: 'خطأ', en: 'Error' },
  back_home: { ar: 'العودة للرئيسية', en: 'Back to Home' },
  // ---- shared labels ----
  field_label: { ar: 'المجال', en: 'Field' },
  area_label: { ar: 'المنطقة', en: 'Area' },
  name_label: { ar: 'الاسم', en: 'Name' },
  email_label: { ar: 'البريد الإلكتروني', en: 'Email' },
  phone_label: { ar: 'الهاتف', en: 'Phone' },
  all_label: { ar: 'الكل', en: 'All' },
  not_specified: { ar: '—', en: '—' },
  // ---- home ----
  home_title: { ar: 'الرئيسية', en: 'Home' },
  home_meta: { ar: 'ابحث عن أحدث الوظائف في أبوظبي وقدّم سيرتك الذاتية مباشرة. وظائف حقيقية من أصحاب العمل، بلا وسطاء.', en: 'Search the latest jobs in Abu Dhabi and apply with your CV directly. Real jobs from employers, no middlemen.' },
  hero_title: { ar: 'وظائف أبوظبي — توظيف بلا وسطاء', en: 'Abu Dhabi Jobs — Hiring Without Middlemen' },
  hero_eyebrow: { ar: 'أبوظبي — الإمارات العربية المتحدة', en: 'ABU DHABI — UNITED ARAB EMIRATES' },
  hero_sub: { ar: 'أصحاب العمل ينشرون وظائفهم في دقائق، والباحثون يبحثون ويتقدمون ويرفعون سيرتهم الذاتية.', en: 'Employers post their jobs in minutes, and job seekers search, apply, and upload their CVs.' },
  search_ph: { ar: 'ابحث عن مسمى وظيفي أو كلمة…', en: 'Search by job title or keyword…' },
  search_aria: { ar: 'بحث عن وظيفة', en: 'Search for a job' },
  search_btn: { ar: 'بحث', en: 'Search' },
  browse_all: { ar: 'تصفح كل الوظائف', en: 'Browse All Jobs' },
  view_all: { ar: 'عرض الكل', en: 'View All' },
  stats_open_jobs: { ar: 'وظيفة مفتوحة', en: 'Open Jobs' },
  stats_companies: { ar: 'شركة', en: 'Companies' },
  stats_seekers: { ar: 'باحث', en: 'Job Seekers' },
  stats_applications: { ar: 'طلب تقديم', en: 'Applications' },
  featured_title: { ar: 'وظائف مميزة', en: 'Featured Jobs' },
  latest_title: { ar: 'أحدث الوظائف', en: 'Latest Jobs' },
  empty_home: { ar: 'لا توجد وظائف منشورة بعد. كن أول شركة تنشر وظيفة.', en: 'No jobs posted yet. Be the first company to post a job.' },
  alerts_title: { ar: 'تنبيهات الوظائف', en: 'Job Alerts' },
  alerts_text: { ar: 'اشترك ليصلك جديد الوظائف في مجالك ومنطقتك — نُخزّن اشتراكك ونُعلمك عند توفر إرسال التنبيهات.', en: 'Subscribe to get new jobs in your field and area — we store your subscription and will notify you once alert emails are available.' },
  alerts_ok: { ar: 'تم اشتراكك بنجاح في تنبيهات الوظائف.', en: 'You have subscribed to job alerts successfully.' },
  alerts_dup: { ar: 'أنت مشترك بالفعل في هذه التنبيهات.', en: 'You are already subscribed to these alerts.' },
  alerts_subscribe: { ar: 'اشترك في التنبيهات', en: 'Subscribe to Alerts' },
  // ---- jobs list ----
  jobs_title: { ar: 'الوظائف', en: 'Jobs' },
  jobs_h1: { ar: 'الوظائف في أبوظبي', en: 'Jobs in Abu Dhabi' },
  jobs_meta: { ar: 'تصفح أحدث الوظائف الشاغرة في أبوظبي حسب المجال والمنطقة ونوع العمل، وقدّم مباشرة.', en: 'Browse the latest job vacancies in Abu Dhabi by field, area, and job type, and apply directly.' },
  filter_jobtype: { ar: 'نوع العمل', en: 'Job Type' },
  filter_sort: { ar: 'الترتيب', en: 'Sort' },
  sort_newest: { ar: 'الأحدث أولاً', en: 'Newest First' },
  sort_oldest: { ar: 'الأقدم أولاً', en: 'Oldest First' },
  result_match: { ar: 'مطابقة لبحثك', en: 'matching your search' },
  empty_search: { ar: 'لا توجد نتائج مطابقة لبحثك.', en: 'No results match your search.' },
  empty_search_hint: { ar: 'جرّب كلمة بحث مختلفة، أو وسّع المجال والمنطقة، أو اشترك في تنبيهات الوظائف ليصلك الجديد.', en: 'Try a different keyword, broaden the field and area, or subscribe to job alerts to get new jobs.' },
  view_all_jobs: { ar: 'عرض كل الوظائف', en: 'View All Jobs' },
  post_job_btn: { ar: 'انشر وظيفة', en: 'Post a Job' },
  featured_badge: { ar: 'مميزة', en: 'Featured' },
  details_btn: { ar: 'التفاصيل والتقديم', en: 'Details & Apply' },
  // ---- job detail ----
  apply_title: { ar: 'التقديم على الوظيفة', en: 'Apply for This Job' },
  apply_choose_cv: { ar: 'اختر سيرة ذاتية (ATS)', en: 'Choose a CV (ATS)' },
  apply_no_cv: { ar: '— بدون —', en: '— None —' },
  apply_no_cv_yet: { ar: 'ليس لديك سيرة ذاتية بعد —', en: 'You don\u2019t have a CV yet —' },
  apply_create_cv: { ar: 'أنشئ سيرتك الذاتية (ATS)', en: 'Create your ATS CV' },
  apply_upload: { ar: 'أو ارفع ملف سيرة ذاتية (PDF أو صورة)', en: 'Or upload a CV file (PDF or image)' },
  apply_message: { ar: 'رسالة لصاحب العمل', en: 'Message to the Employer' },
  apply_submit: { ar: 'إرسال الطلب', en: 'Send Application' },
  save_job: { ar: 'حفظ الوظيفة', en: 'Save Job' },
  login_to_apply: { ar: 'سجل دخول كباحث للتقديم', en: 'Sign in as a job seeker to apply' },
  about_company: { ar: 'عن الشركة', en: 'About the Company' },
  company_field: { ar: 'المجال', en: 'Field' },
  company_area: { ar: 'المنطقة', en: 'Area' },
  company_phone: { ar: 'الهاتف', en: 'Phone' },
  company_website: { ar: 'الموقع', en: 'Website' },
  sec_description: { ar: 'الوصف', en: 'Description' },
  sec_requirements: { ar: 'المتطلبات', en: 'Requirements' },
  sec_benefits: { ar: 'المزايا', en: 'Benefits' },
  keywords_label: { ar: 'الكلمات المفتاحية', en: 'Keywords' },
  apply_linkedin: { ar: 'التقديم عبر لينكدإن ↗', en: 'Apply via LinkedIn ↗' },
  apply_whatsapp: { ar: 'قدّم عبر واتساب', en: 'Apply via WhatsApp' },
  copy_link: { ar: 'نسخ رابط الوظيفة', en: 'Copy Job Link' },
  copied: { ar: 'تم نسخ الرابط ✓', en: 'Link copied ✓' },
  copy_prompt: { ar: 'انسخ رابط الوظيفة:', en: 'Copy the job link:' },
  related_title: { ar: 'وظائف مشابهة', en: 'Similar Jobs' },
  applied_title: { ar: 'تم التقديم', en: 'Application Sent' },
  applied_notice: { ar: 'تم إرسال طلبك بنجاح. يمكنك متابعته من لوحتك.', en: 'Your application was sent successfully. You can track it from your dashboard.' },
  // ---- pricing ----
  pricing_title: { ar: 'الاشتراكات', en: 'Subscriptions' },
  pricing_h1: { ar: 'الاشتراكات الشهرية', en: 'Monthly Subscriptions' },
  pricing_meta: { ar: 'اشتراكات منصة وظائف أبوظبي للشركات: مجانية بوظيفة واحدة، أساسية 29 درهماً بـ 5 وظائف، وغير محدودة 79 درهماً.', en: 'Abu Dhabi Jobs subscriptions for companies: free with 1 job, basic AED 29 with 5 jobs, and unlimited AED 79.' },
  pricing_note: { ar: 'الدفع الإلكتروني الحقيقي (مثل Stripe أو PayTabs) غير متصل بعد. الترقية تتم عبر طلب ترقية يوافق عليه المدير لمدة 30 يوماً.', en: 'Real online payment (such as Stripe or PayTabs) is not connected yet. Upgrades work through an upgrade request approved by the admin for 30 days.' },
  plan_free: { ar: 'مجانية', en: 'Free' },
  plan_jobs_unlimited: { ar: 'وظائف غير محدودة', en: 'Unlimited jobs' },
  plan_basic: { ar: 'أساسية — 29 درهم/شهر', en: 'Basic — AED 29/month' },
  plan_unlimited: { ar: 'غير محدودة — 79 درهم/شهر', en: 'Unlimited — AED 79/month' },
  price_free: { ar: 'مجانية', en: 'Free' },
  request_upgrade: { ar: 'طلب ترقية', en: 'Request Upgrade' },
  pricing_summary: { ar: 'باقة مجانية: وظيفة واحدة. أساسية (29 درهم): 5 وظائف. غير محدودة (79 درهم): وظائف بلا حد.', en: 'Free plan: 1 job. Basic (AED 29): 5 jobs. Unlimited (AED 79): unlimited jobs.' },
  // ---- auth ----
  login_seeker_title: { ar: 'دخول الباحثين', en: 'Job Seeker Sign In' },
  login_company_title: { ar: 'دخول الشركات', en: 'Company Sign In' },
  login_admin_title: { ar: 'دخول المدير', en: 'Admin Sign In' },
  password_label: { ar: 'كلمة السر', en: 'Password' },
  signin_btn: { ar: 'دخول', en: 'Sign In' },
  register_seeker_title: { ar: 'تسجيل باحث عن عمل', en: 'Register as a Job Seeker' },
  full_name: { ar: 'الاسم الكامل', en: 'Full Name' },
  create_account: { ar: 'إنشاء الحساب', en: 'Create Account' },
  register_company_title: { ar: 'تسجيل شركة', en: 'Register Company' },
  company_name: { ar: 'اسم الشركة', en: 'Company Name' },
  contact_name: { ar: 'اسم المسؤول', en: 'Contact Name' },
  create_company: { ar: 'إنشاء حساب الشركة', en: 'Create Company Account' },
  err_login: { ar: 'بيانات الدخول غير صحيحة.', en: 'Incorrect login details.' },
  err_email_taken: { ar: 'هذا البريد مسجل بالفعل.', en: 'This email is already registered.' },
  err_job_missing: { ar: 'الوظيفة غير موجودة.', en: 'Job not found.' },
  err_job_unavailable: { ar: 'الوظيفة غير متاحة.', en: 'This job is not available.' },
  err_not_found: { ar: 'غير موجود.', en: 'Not found.' },
  err_plan_limit: { ar: 'وصلت إلى حد باقتك. اطلب ترقية من صفحة الاشتراكات وسيوافق عليها المدير.', en: 'You have reached your plan limit. Request an upgrade from the Subscriptions page and the admin will approve it.' },
  err_cv_missing: { ar: 'السيرة غير موجودة.', en: 'CV not found.' },
  err_alert: { ar: 'يرجى إدخال الاسم وبريد إلكتروني صحيح.', en: 'Please enter your name and a valid email address.' },
  err_request: { ar: 'خطأ في الطلب.', en: 'Invalid request.' },
  // ---- seeker dashboard ----
  seeker_dash_title: { ar: 'لوحة الباحث', en: 'Job Seeker Dashboard' },
  my_dashboard: { ar: 'لوحتي', en: 'My Dashboard' },
  my_apps: { ar: 'طلباتي', en: 'My Applications' },
  saved_jobs: { ar: 'وظائف محفوظة', en: 'Saved Jobs' },
  my_cvs: { ar: 'سيرة ذاتية', en: 'CVs' },
  apps_col_job: { ar: 'الوظيفة', en: 'Job' },
  apps_col_status: { ar: 'الحالة', en: 'Status' },
  apps_col_date: { ar: 'التاريخ', en: 'Date' },
  no_apps: { ar: 'لا توجد طلبات بعد.', en: 'No applications yet.' },
  no_saved: { ar: 'لا توجد وظائف محفوظة.', en: 'No saved jobs.' },
  my_cvs_btn: { ar: 'سيري الذاتية (ATS)', en: 'My CVs (ATS)' },
  // ---- CV ----
  cvs_title: { ar: 'سيرتي الذاتية', en: 'My CVs' },
  cvs_h1: { ar: 'سيري الذاتية (ATS)', en: 'My CVs (ATS)' },
  new_cv_btn: { ar: '+ إنشاء سيرة ذاتية جديدة', en: '+ Create a New CV' },
  no_cvs: { ar: 'لا توجد سير ذاتية بعد.', en: 'No CVs yet.' },
  cv_preview: { ar: 'معاينة', en: 'Preview' },
  cv_download: { ar: 'تحميل نسخة نظيفة', en: 'Download Clean Copy' },
  cv_delete: { ar: 'حذف', en: 'Delete' },
  cv_delete_confirm: { ar: 'حذف السيرة؟', en: 'Delete this CV?' },
  cv_new_title: { ar: 'سيرة ذاتية جديدة', en: 'New CV' },
  cv_new_h1: { ar: 'إنشاء سيرة ذاتية (ATS)', en: 'Create an ATS CV' },
  cv_job_title: { ar: 'المسمى الوظيفي', en: 'Job Title' },
  cv_summary: { ar: 'نبذة مختصرة', en: 'Summary' },
  cv_skills: { ar: 'المهارات (افصل بفاصلة)', en: 'Skills (comma-separated)' },
  cv_experience: { ar: 'الخبرة', en: 'Experience' },
  cv_education: { ar: 'التعليم', en: 'Education' },
  cv_languages: { ar: 'اللغات', en: 'Languages' },
  cv_save: { ar: 'حفظ السيرة الذاتية', en: 'Save CV' },
  cv_summary_h: { ar: 'نبذة', en: 'Summary' },
  cv_skills_h: { ar: 'المهارات', en: 'Skills' },
  cv_exp_h: { ar: 'الخبرة', en: 'Experience' },
  cv_edu_h: { ar: 'التعليم', en: 'Education' },
  cv_langs: { ar: 'اللغات', en: 'Languages' },
  cv_match_title: { ar: 'نسبة المطابقة مع الوظائف المفتوحة (ATS)', en: 'Match Score with Open Jobs (ATS)' },
  cv_matched: { ar: 'كلمات مطابقة', en: 'Matched keywords' },
  cv_missing: { ar: 'كلمات ناقصة', en: 'Missing keywords' },
  cv_no_jobs: { ar: 'لا توجد وظائف مفتوحة للمقارنة بعد.', en: 'No open jobs to compare yet.' },
  cv_download_clean: { ar: 'تحميل نسخة نظيفة للطباعة', en: 'Download a clean printable copy' },
  // ---- company dashboard ----
  company_dash_title: { ar: 'لوحة الشركة', en: 'Company Dashboard' },
  company_dash_h1: { ar: 'لوحة الشركة', en: 'Company Dashboard' },
  open_jobs_limit: { ar: 'وظائف مفتوحة (الحد)', en: 'Open jobs (limit)' },
  plan_label: { ar: 'الباقة', en: 'Plan' },
  applicants_count: { ar: 'متقدم', en: 'Applicants' },
  current_plan: { ar: 'الباقة الحالية', en: 'Current plan' },
  expires: { ar: 'تنتهي', en: 'Expires' },
  my_jobs: { ar: 'وظائفي', en: 'My Jobs' },
  applicants_btn: { ar: 'المتقدمون', en: 'Applicants' },
  close_job: { ar: 'إغلاق', en: 'Close' },
  reopen_job: { ar: 'إعادة فتح', en: 'Reopen' },
  feature_job: { ar: 'تمييز', en: 'Feature' },
  unfeature_job: { ar: 'إلغاء التمييز', en: 'Remove Feature' },
  delete_job: { ar: 'حذف', en: 'Delete' },
  delete_job_confirm: { ar: 'حذف الوظيفة؟', en: 'Delete this job?' },
  no_jobs_yet: { ar: 'لم تنشر أي وظيفة بعد.', en: 'No jobs posted yet.' },
  post_job_title: { ar: 'انشر وظيفة', en: 'Post a Job' },
  post_job_h1: { ar: 'انشر وظيفة جديدة', en: 'Post a New Job' },
  job_title_label: { ar: 'المسمى الوظيفي', en: 'Job Title' },
  salary_label: { ar: 'الراتب', en: 'Salary' },
  description_label: { ar: 'الوصف', en: 'Description' },
  requirements_label: { ar: 'المتطلبات', en: 'Requirements' },
  benefits_label: { ar: 'المزايا', en: 'Benefits' },
  keywords_ph: { ar: 'الكلمات المفتاحية (افصل بفاصلة)', en: 'Keywords (comma-separated)' },
  featured_check: { ar: 'وظيفة مميزة — تظهر أولاً في القوائم', en: 'Featured job — appears first in listings' },
  publish_btn: { ar: 'نشر الوظيفة', en: 'Publish Job' },
  applicants_title: { ar: 'المتقدمون', en: 'Applicants' },
  apps_col_applicant: { ar: 'المتقدم', en: 'Applicant' },
  apps_col_cv: { ar: 'السيرة', en: 'CV' },
  apps_col_message: { ar: 'الرسالة', en: 'Message' },
  apps_col_action: { ar: 'إجراء', en: 'Action' },
  no_applicants: { ar: 'لا يوجد متقدمون بعد.', en: 'No applicants yet.' },
  back_company_dash: { ar: 'عودة للوحة الشركة', en: 'Back to Company Dashboard' },
  uploaded_cv: { ar: 'ملف مرفوع', en: 'Uploaded file' },
  update_btn: { ar: 'تحديث', en: 'Update' },
  sub_req_sent_title: { ar: 'تم إرسال الطلب', en: 'Request Sent' },
  sub_req_sent: { ar: 'تم إرسال طلب الترقية إلى المدير. بعد الموافقة تُفعّل الباقة لمدة 30 يوماً.', en: 'Your upgrade request was sent to the admin. Once approved, the plan is activated for 30 days.' },
  back_btn: { ar: 'عودة', en: 'Back' },
  // ---- admin ----
  admin_title: { ar: 'لوحة التحكم', en: 'Admin Dashboard' },
  admin_h1: { ar: 'لوحة تحكم المدير', en: 'Admin Dashboard' },
  stat_jobs: { ar: 'وظيفة', en: 'Jobs' },
  stat_apps: { ar: 'طلب', en: 'Applications' },
  stat_companies: { ar: 'شركة', en: 'Companies' },
  stat_seekers: { ar: 'باحث', en: 'Job Seekers' },
  stat_cvs: { ar: 'سيرة', en: 'CVs' },
  stat_ads: { ar: 'إعلان', en: 'Ads' },
  stat_alert_subs: { ar: 'مشترك في التنبيهات', en: 'Alert Subscribers' },
  admin_alerts_note: { ar: 'المشتركون مخزّنون فقط — لا تُرسل رسائل بريدية بعد. لإرسال التنبيهات فعلياً يلزم ربط خدمة بريد (مثل SendGrid أو Resend) ثم إضافة مهمة إرسال.', en: 'Subscribers are stored only — no emails are sent yet. To send alerts, connect an email service (such as SendGrid or Resend) and add a sending job.' },
  admin_alerts_name: { ar: 'الاسم', en: 'Name' },
  admin_alerts_email: { ar: 'البريد', en: 'Email' },
  admin_alerts_date: { ar: 'التاريخ', en: 'Date' },
  admin_alerts_action: { ar: 'إجراء', en: 'Action' },
  delete_sub_confirm: { ar: 'حذف المشترك؟', en: 'Delete this subscriber?' },
  no_subs: { ar: 'لا يوجد مشتركون بعد.', en: 'No subscribers yet.' },
  admin_sub_reqs: { ar: 'طلبات الاشتراك', en: 'Subscription Requests' },
  admin_sub_company: { ar: 'الشركة', en: 'Company' },
  admin_sub_plan: { ar: 'الباقة', en: 'Plan' },
  admin_sub_status: { ar: 'الحالة', en: 'Status' },
  sub_pending: { ar: 'قيد الانتظار', en: 'Pending' },
  sub_approved: { ar: 'تمت الموافقة', en: 'Approved' },
  sub_rejected: { ar: 'مرفوض', en: 'Rejected' },
  ad_slot_banner: { ar: 'بانر رئيسي', en: 'Main banner' },
  ad_slot_between: { ar: 'بين الوظائف', en: 'Between jobs' },
  ad_slot_inside: { ar: 'داخل صفحة الوظيفة', en: 'Inside job page' },
  admin_approve: { ar: 'موافقة 30 يوماً', en: 'Approve for 30 days' },
  admin_reject: { ar: 'رفض', en: 'Reject' },
  no_reqs: { ar: 'لا توجد طلبات.', en: 'No requests.' },
  admin_ads_title: { ar: 'الإعلانات', en: 'Ads' },
  admin_ads_manage: { ar: 'إدارة الإعلانات', en: 'Manage Ads' },
  no_ads: { ar: 'لا توجد إعلانات.', en: 'No ads.' },
  admin_companies: { ar: 'الشركات والباقات', en: 'Companies & Plans' },
  admin_comp_expires: { ar: 'تنتهي', en: 'Expires' },
  no_companies: { ar: 'لا توجد شركات.', en: 'No companies.' },
  admin_jobs_title: { ar: 'الوظائف', en: 'Jobs' },
  admin_job_featured: { ar: 'مميزة', en: 'Featured' },
  admin_yes: { ar: 'نعم', en: 'Yes' },
  admin_no: { ar: 'لا', en: 'No' },
  admin_seekers: { ar: 'الباحثون', en: 'Job Seekers' },
  no_seekers: { ar: 'لا يوجد باحثون.', en: 'No job seekers.' },
  admin_apps_title: { ar: 'الطلبات', en: 'Applications' },
  ads_page_title: { ar: 'إدارة الإعلانات', en: 'Manage Ads' },
  ads_position: { ar: 'الموضع', en: 'Placement' },
  ads_title_label: { ar: 'العنوان', en: 'Title' },
  ads_content: { ar: 'المحتوى', en: 'Content' },
  ads_link: { ar: 'الرابط', en: 'Link' },
  ads_add: { ar: 'إضافة إعلان', en: 'Add Ad' },
  ads_toggle: { ar: 'تبديل', en: 'Toggle' },
  ads_active: { ar: 'نشط', en: 'Active' },
  ads_paused: { ar: 'متوقف', en: 'Paused' },
};

// ---- lookup tables (stored value -> labels) ----
// Fields and areas are stored in Arabic; map them to English for display.
const FIELDS = [
  { value: 'مطاعم وضيافة', ar: 'مطاعم وضيافة', en: 'Restaurants & Hospitality' },
  { value: 'بناء وإنشاءات', ar: 'بناء وإنشاءات', en: 'Construction' },
  { value: 'صحة', ar: 'صحة', en: 'Healthcare' },
  { value: 'تعليم', ar: 'تعليم', en: 'Education' },
  { value: 'تكنولوجيا', ar: 'تكنولوجيا', en: 'Technology' },
  { value: 'مبيعات', ar: 'مبيعات', en: 'Sales' },
  { value: 'سائقين', ar: 'سائقين', en: 'Drivers' },
  { value: 'أمن', ar: 'أمن', en: 'Security' },
  { value: 'تنظيف', ar: 'تنظيف', en: 'Cleaning' },
  { value: 'إدارة', ar: 'إدارة', en: 'Management' },
  { value: 'أخرى', ar: 'أخرى', en: 'Other' },
];
const AREAS = [
  { value: 'أبوظبي المدينة', ar: 'أبوظبي المدينة', en: 'Abu Dhabi City' },
  { value: 'مدينة زايد', ar: 'مدينة زايد', en: 'Madinat Zayed' },
  { value: 'العين', ar: 'العين', en: 'Al Ain' },
  { value: 'الظفرة', ar: 'الظفرة', en: 'Al Dhafra' },
  { value: 'مصفح', ar: 'مصفح', en: 'Mussafah' },
  { value: 'بني ياس', ar: 'بني ياس', en: 'Baniyas' },
  { value: 'جزيرة ياس', ar: 'جزيرة ياس', en: 'Yas Island' },
  { value: 'أخرى', ar: 'أخرى', en: 'Other' },
];
const JOB_TYPES = [
  { value: 'full-time', ar: 'دوام كامل', en: 'Full-time' },
  { value: 'part-time', ar: 'دوام جزئي', en: 'Part-time' },
  { value: 'contract', ar: 'عقد', en: 'Contract' },
  { value: 'remote', ar: 'عن بُعد', en: 'Remote' },
];
const APP_STATUSES = [
  { value: 'new', ar: 'جديدة', en: 'New' },
  { value: 'reviewed', ar: 'قيد المراجعة', en: 'Reviewed' },
  { value: 'shortlisted', ar: 'قائمة مختصرة', en: 'Shortlisted' },
  { value: 'rejected', ar: 'مرفوض', en: 'Rejected' },
  { value: 'hired', ar: 'تم التوظيف', en: 'Hired' },
];
const JOB_STATUSES = [
  { value: 'open', ar: 'مفتوحة', en: 'Open' },
  { value: 'closed', ar: 'مغلقة', en: 'Closed' },
];
const PLANS = {
  free: { ar: 'مجانية', en: 'Free' },
  basic: { ar: 'أساسية — 29 درهم/شهر', en: 'Basic — AED 29/month' },
  unlimited: { ar: 'غير محدودة — 79 درهم/شهر', en: 'Unlimited — AED 79/month' },
};

// ---- helpers ----

function normLang(l) { return l === 'en' ? 'en' : 'ar'; }
function dir(lang) { return lang === 'en' ? 'ltr' : 'rtl'; }

function t(lang, key) {
  const entry = STRINGS[key];
  if (!entry) return key;
  return entry[normLang(lang)] || entry.ar || key;
}

// Detect language: ?lang=ar|en (sets a cookie) > lang cookie > Accept-Language > Arabic.
function detectLang(req, res) {
  if (req._lang) return req._lang;
  let lang = 'ar';
  const q = req.query && req.query.lang;
  if (q === 'ar' || q === 'en') {
    lang = q;
    if (res && res.cookie) res.cookie('lang', lang, { maxAge: 365 * 24 * 60 * 60 * 1000, path: '/' });
  } else {
    const m = /(?:^|;\s*)lang=(ar|en)(?:;|$)/.exec(req.headers.cookie || '');
    if (m) lang = m[1];
    else if (/^en\b/i.test(req.headers['accept-language'] || '')) lang = 'en';
  }
  req._lang = lang;
  return lang;
}

// URL for the language switcher: same page/query, other language.
function switchUrl(req, targetLang) {
  try {
    const u = new URL(req.originalUrl || '/', 'http://localhost');
    u.searchParams.set('lang', targetLang);
    return u.pathname + u.search;
  } catch (_) {
    return `/?lang=${targetLang}`;
  }
}

function lookupLabel(table, value, lang) {
  const row = table.find(r => r.value === value);
  if (!row) return value || '';
  return row[normLang(lang)] || value;
}
function fieldLabel(value, lang) { return lookupLabel(FIELDS, value, lang); }
function areaLabel(value, lang) { return lookupLabel(AREAS, value, lang); }
function jobTypeLabel(value, lang) { return lookupLabel(JOB_TYPES, value, lang); }
function appStatusLabel(value, lang) { return lookupLabel(APP_STATUSES, value, lang); }
function jobStatusLabel(value, lang) { return lookupLabel(JOB_STATUSES, value, lang); }
function planLabel(plan, lang) {
  const p = PLANS[plan];
  return p ? p[normLang(lang)] : plan;
}
function subStatusLabel(value, lang) {
  return value === 'approved' ? t(lang, 'sub_approved') : value === 'rejected' ? t(lang, 'sub_rejected') : t(lang, 'sub_pending');
}
function adSlotLabel(value, lang) {
  return value === 'banner' ? t(lang, 'ad_slot_banner') : value === 'between_jobs' ? t(lang, 'ad_slot_between') : value === 'inside_job' ? t(lang, 'ad_slot_inside') : value;
}

// Select options as [value, label] pairs. emptyLabel is the label for the '' option.
function fieldOptions(lang, emptyLabel) {
  return [['', emptyLabel], ...FIELDS.map(f => [f.value, f[normLang(lang)]])];
}
function areaOptions(lang, emptyLabel) {
  return [['', emptyLabel], ...AREAS.map(a => [a.value, a[normLang(lang)]])];
}
function jobTypeOptions(lang) {
  return JOB_TYPES.map(j => [j.value, j[normLang(lang)]]);
}
function sortOptions(lang) {
  return [['newest', t(lang, 'sort_newest')], ['oldest', t(lang, 'sort_oldest')]];
}
function appStatusOptions(lang) {
  return APP_STATUSES.map(s => [s.value, s[normLang(lang)]]);
}

// Result count text: "10 وظيفة" / "10 jobs" (Arabic plurals handled).
function jobsCountText(n, lang) {
  if (normLang(lang) === 'en') return n === 0 ? 'No jobs' : n === 1 ? '1 job' : `${n} jobs`;
  if (n === 0) return 'لا توجد وظائف';
  if (n === 1) return 'وظيفة واحدة';
  if (n === 2) return 'وظيفتان';
  if (n <= 10) return `${n} وظائف`;
  return `${n} وظيفة`;
}

// Plan job-limit text: "وظائف غير محدودة" / "Unlimited jobs", "5 وظائف منشورة" / "5 posted jobs".
function planJobsText(limit, lang) {
  if (limit === Infinity) return t(lang, 'plan_jobs_unlimited');
  if (normLang(lang) === 'en') return limit === 1 ? '1 posted job' : `${limit} posted jobs`;
  if (limit === 1) return 'وظيفة منشورة واحدة';
  if (limit === 2) return 'وظيفتان منشورتان';
  if (limit <= 10) return `${limit} وظائف منشورة`;
  return `${limit} وظيفة منشورة`;
}

// Price text: "مجانية" / "Free", "29 درهم / شهر" / "AED 29 / month".
function priceText(price, lang) {
  if (price === 0) return t(lang, 'price_free');
  return normLang(lang) === 'en' ? `AED ${price} / month` : `${price} درهم / شهر`;
}

// Relative posting date in the current language.
function relDate(d, lang) {
  const time = new Date(d).getTime();
  if (isNaN(time)) return '';
  const diff = Date.now() - time;
  const en = normLang(lang) === 'en';
  if (diff < 0) return en ? 'just now' : 'الآن';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return en ? 'just now' : 'الآن';
  if (mins < 60) return en ? (mins === 1 ? '1 minute ago' : `${mins} minutes ago`) : mins === 1 ? 'منذ دقيقة' : mins === 2 ? 'منذ دقيقتين' : mins <= 10 ? `منذ ${mins} دقائق` : `منذ ${mins} دقيقة`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return en ? (hours === 1 ? '1 hour ago' : `${hours} hours ago`) : hours === 1 ? 'منذ ساعة' : hours === 2 ? 'منذ ساعتين' : hours <= 10 ? `منذ ${hours} ساعات` : `منذ ${hours} ساعة`;
  const days = Math.floor(hours / 24);
  if (days < 7) return en ? (days === 1 ? 'yesterday' : `${days} days ago`) : days === 1 ? 'أمس' : days === 2 ? 'منذ يومين' : days <= 10 ? `منذ ${days} أيام` : `منذ ${days} يوم`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return en ? (weeks === 1 ? '1 week ago' : `${weeks} weeks ago`) : weeks === 1 ? 'منذ أسبوع' : weeks === 2 ? 'منذ أسبوعين' : `منذ ${weeks} أسابيع`;
  try {
    return new Date(time).toLocaleDateString(en ? 'en-GB' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (_) {
    return new Date(time).toISOString().slice(0, 10);
  }
}

module.exports = {
  t, normLang, dir, detectLang, switchUrl,
  fieldLabel, areaLabel, jobTypeLabel, appStatusLabel, jobStatusLabel, planLabel,
  subStatusLabel, adSlotLabel,
  fieldOptions, areaOptions, jobTypeOptions, sortOptions, appStatusOptions,
  jobsCountText, planJobsText, priceText, relDate,
  FIELDS, AREAS, JOB_TYPES,
};
