
// =========================
// العناصر
// =========================

const titleInput = document.getElementById("titleInput");
const separator = document.getElementById("separator");
const lowercase = document.getElementById("lowercase");
const normalizeArabic = document.getElementById("normalizeArabic");

const slugOutput = document.getElementById("slugOutput");
const encodedOutput = document.getElementById("encodedOutput");

const copyButton = document.getElementById("copyButton");
const copyEncodedButton = document.getElementById("copyEncodedButton");
const clearButton = document.getElementById("clearButton");
const status = document.getElementById("status");


// =========================
// تنظيف النص
// =========================

function cleanText(text) {

  // إزالة التشكيل العربي والتطويل
  let result = text.replace(/[\u064B-\u065F\u0670\u0640]/g, "");

  // توحيد الحروف العربية عند تفعيل الخيار
  if (normalizeArabic.checked) {
    result = result.replace(/[أإآ]/g, "ا");
    result = result.replace(/ى/g, "ي");
  }

  // تحويل الحروف الإنجليزية إلى صغيرة
  if (lowercase.checked) {
    result = result.toLowerCase();
  }

  // الاحتفاظ بالحروف العربية واللاتينية والأرقام والمسافات فقط
  result = result.replace(
    /[^\p{Script=Arabic}\p{Script=Latin}\p{N}\s]/gu,
    " "
  );

  // استبدال المسافات بالفاصل المختار
  const selectedSeparator = separator.value;

  result = result.trim().replace(/\s+/g, selectedSeparator);

  // إزالة الفواصل المتكررة
  const escapedSeparator = selectedSeparator.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  result = result.replace(
    new RegExp(`${escapedSeparator}+`, "g"),
    selectedSeparator
  );

  return result;
}


// =========================
// إنشاء الرابط
// =========================

function generateSlug() {

  const originalText = titleInput.value;

  const slug = cleanText(originalText);

  slugOutput.value = slug;

  // إنشاء النسخة المشفرة
  encodedOutput.value = slug
    ? encodeURIComponent(slug)
    : "";

  status.textContent = "";
}


// =========================
// النسخ
// =========================

async function copyText(text, button) {

  if (!text) return;

  try {

    await navigator.clipboard.writeText(text);

    const originalText = button.textContent;
    button.textContent = "تم النسخ!";

    setTimeout(() => {
      button.textContent = originalText;
    }, 1500);

  } catch (error) {

    // طريقة بديلة في حال عدم دعم Clipboard API
    const temporaryInput = document.createElement("textarea");

    temporaryInput.value = text;
    document.body.appendChild(temporaryInput);

    temporaryInput.select();
    document.execCommand("copy");

    temporaryInput.remove();

    const originalText = button.textContent;
    button.textContent = "تم النسخ!";

    setTimeout(() => {
      button.textContent = originalText;
    }, 1500);
  }
}


// =========================
// الأحداث
// =========================

titleInput.addEventListener("input", generateSlug);

separator.addEventListener("change", generateSlug);

lowercase.addEventListener("change", generateSlug);

normalizeArabic.addEventListener("change", generateSlug);

copyButton.addEventListener("click", () => {
  copyText(slugOutput.value, copyButton);
});

copyEncodedButton.addEventListener("click", () => {
  copyText(encodedOutput.value, copyEncodedButton);
});

clearButton.addEventListener("click", () => {

  titleInput.value = "";

  slugOutput.value = "";
  encodedOutput.value = "";

  status.textContent = "";

  titleInput.focus();
});


// =========================
// التشغيل الأولي
// =========================

generateSlug();
