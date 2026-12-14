# متجر Avilton ACCC — كتب رقمية

موقع ثابت (HTML/CSS/JS بلا مكتبات خارجية) جاهز للنشر على Cloudflare Pages من مستودع GitHub.

## الملفات
- `index.html` — الصفحة الرئيسية (التصميم الباريسي المعتمد + قسم المنتجات)
- `product.html` — صفحة شراء كل كتاب (`product.html?id=...`)
- `styles.css` — التصميم والأزرار الكلاسيكية
- `app.js` — المنتجات والسلة والدفع (تحقق كامل، بلا `innerHTML`)
- `products.json` — بيانات الكتب (حاليًا 5 كتب تجريبية موسومة Sample)
- `config.js` — الإعداد الوحيد: اسم PayPal.Me هنا عند الإطلاق
- `hero.webp` — التصميم الرسمي المعتمد كما هو
- `_headers` — ترويسات أمان Cloudflare Pages (CSP صارمة، HSTS…)

## النشر على Cloudflare Pages
1. ارفع مجلد `site/` إلى مستودع GitHub `avilton-accc-store` (محتويات المجلد في جذر المستودع، أو اضبط Root directory على `site`).
2. في Cloudflare: Workers & Pages ← Create ← Pages ← Connect to Git ← اختر المستودع.
3. Build command: فارغ. Build output directory: `/` (أو `site` إن لم تضبط الجذر).
4. Deploy — يصدر نطاق مجاني `*.pages.dev`. كل دفع جديد إلى GitHub ينشر تلقائيًا.

## قبل فتح البيع
1. استبدل الكتب التجريبية في `products.json` بالكتب الحقيقية واحذف `"sample": true`.
2. الدفع خدام عبر صفحة PayPal الرسمية ببريد العمل في `config.js` (`paypalBusinessEmail`) بلا أسرار.
3. التسليم: يدوي بالبريد بعد تأكيد الدفع في البداية، ثم آلي لاحقًا.
4. لا تضع أي سر أو كلمة سر في هذه الملفات: كلها علنية.

## اختبار محلي
```
cd site && python3 -m http.server 8000
```
ثم افتح `http://localhost:8000`.
