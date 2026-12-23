import { getRequestLanguage } from "@/lib/request-language";
import type { Language } from "@/lib/i18n";

const messages: Record<Language, Record<string,string>> = {
 en: {
  LOGIN_REQUEST_RECEIVED:"If the email belongs to an active account, a sign-in code will arrive shortly.",
  REGISTRATION_REQUEST_ACCEPTED:"Your registration request has been received. If it can be processed, a verification code will be sent to your email shortly.",
  INVALID_EMAIL:"Enter a valid email address.", TOO_MANY_ATTEMPTS:"Too many attempts. Please try again later.",
  INVALID_REGISTRATION_DATA:"Check the information entered and try again.", TURNSTILE_FAILED:"Security verification failed. Please try again.",
  REGISTRATION_RATE_LIMITED:"You have reached the temporary attempt limit. Wait a little and try again.",
  REGISTRATION_UNAVAILABLE:"Registration cannot be completed right now. Please try again later.",
  VERIFY_INVALID:"The email or code is incorrect.", VERIFY_EXPIRED:"The code is invalid or has expired. Request a new code.",
  VERIFY_INCORRECT:"The code is incorrect.", VERIFY_USED:"The code is invalid or has already been used. Request a new code.",
  VERIFY_UNAVAILABLE:"Verification is temporarily unavailable. Please try again later."
 },
 ar: {
  LOGIN_REQUEST_RECEIVED:"إذا كان البريد مرتبطاً بحساب مفعّل، فسيصلك رمز الدخول خلال قليل.",
  REGISTRATION_REQUEST_ACCEPTED:"تم استلام طلب تسجيلك. إذا أمكن إكماله، فسيصلك رمز التحقق إلى بريدك الإلكتروني خلال قليل.", INVALID_EMAIL:"أدخل بريداً إلكترونياً صحيحاً.", TOO_MANY_ATTEMPTS:"محاولات كثيرة. حاول بعد قليل.",
  INVALID_REGISTRATION_DATA:"راجع البيانات المدخلة وحاول مجدداً.", TURNSTILE_FAILED:"تعذر التحقق الأمني. أعد المحاولة.", REGISTRATION_RATE_LIMITED:"وصلت إلى حد المحاولات مؤقتاً. انتظر قليلاً ثم حاول مجدداً.", REGISTRATION_UNAVAILABLE:"تعذر إكمال التسجيل حالياً. حاول لاحقاً.",
  VERIFY_INVALID:"البريد أو الرمز غير صحيح.", VERIFY_EXPIRED:"الرمز غير صالح أو انتهت صلاحيته. اطلب رمزاً جديداً.", VERIFY_INCORRECT:"الرمز غير صحيح.", VERIFY_USED:"الرمز غير صالح أو استُخدم مسبقاً. اطلب رمزاً جديداً.", VERIFY_UNAVAILABLE:"تعذر التحقق حالياً. حاول لاحقاً."
 },
 hi: {
  LOGIN_REQUEST_RECEIVED:"यदि ईमेल किसी सक्रिय खाते से जुड़ा है, तो साइन-इन कोड शीघ्र भेजा जाएगा।",
  REGISTRATION_REQUEST_ACCEPTED:"आपका पंजीकरण अनुरोध प्राप्त हो गया है। यदि इसे आगे बढ़ाया जा सकता है, तो शीघ्र ही आपके ईमेल पर सत्यापन कोड भेजा जाएगा।", INVALID_EMAIL:"एक मान्य ईमेल पता दर्ज करें।", TOO_MANY_ATTEMPTS:"बहुत अधिक प्रयास हुए। कृपया बाद में पुनः प्रयास करें।",
  INVALID_REGISTRATION_DATA:"दर्ज की गई जानकारी जाँचें और फिर प्रयास करें।", TURNSTILE_FAILED:"सुरक्षा सत्यापन विफल हुआ। पुनः प्रयास करें।", REGISTRATION_RATE_LIMITED:"अस्थायी प्रयास सीमा पूरी हो गई है। थोड़ी देर बाद प्रयास करें।", REGISTRATION_UNAVAILABLE:"अभी पंजीकरण पूरा नहीं हो सकता। बाद में पुनः प्रयास करें।",
  VERIFY_INVALID:"ईमेल या कोड गलत है।", VERIFY_EXPIRED:"कोड अमान्य है या समाप्त हो गया है। नया कोड माँगें।", VERIFY_INCORRECT:"कोड गलत है।", VERIFY_USED:"कोड अमान्य है या पहले ही उपयोग हो चुका है। नया कोड माँगें।", VERIFY_UNAVAILABLE:"सत्यापन अभी उपलब्ध नहीं है। बाद में प्रयास करें।"
 },
 pt: {
  LOGIN_REQUEST_RECEIVED:"Se o e-mail pertencer a uma conta ativa, receberá um código de acesso em breve.",
  REGISTRATION_REQUEST_ACCEPTED:"O seu pedido de registo foi recebido. Se puder ser processado, receberá em breve um código de verificação por e-mail.", INVALID_EMAIL:"Introduza um endereço de e-mail válido.", TOO_MANY_ATTEMPTS:"Demasiadas tentativas. Tente novamente mais tarde.",
  INVALID_REGISTRATION_DATA:"Verifique os dados introduzidos e tente novamente.", TURNSTILE_FAILED:"A verificação de segurança falhou. Tente novamente.", REGISTRATION_RATE_LIMITED:"Atingiu temporariamente o limite de tentativas. Aguarde e tente novamente.", REGISTRATION_UNAVAILABLE:"Não é possível concluir o registo agora. Tente mais tarde.",
  VERIFY_INVALID:"O e-mail ou o código está incorreto.", VERIFY_EXPIRED:"O código é inválido ou expirou. Peça um novo código.", VERIFY_INCORRECT:"O código está incorreto.", VERIFY_USED:"O código é inválido ou já foi utilizado. Peça um novo código.", VERIFY_UNAVAILABLE:"A verificação está temporariamente indisponível. Tente mais tarde."
 },
 de: {
  LOGIN_REQUEST_RECEIVED:"Wenn die E-Mail zu einem aktiven Konto gehört, wird in Kürze ein Anmeldecode gesendet.",
  REGISTRATION_REQUEST_ACCEPTED:"Deine Registrierungsanfrage ist eingegangen. Wenn sie bearbeitet werden kann, erhältst du in Kürze einen Bestätigungscode per E-Mail.", INVALID_EMAIL:"Gib eine gültige E-Mail-Adresse ein.", TOO_MANY_ATTEMPTS:"Zu viele Versuche. Bitte versuche es später erneut.",
  INVALID_REGISTRATION_DATA:"Überprüfe deine Angaben und versuche es erneut.", TURNSTILE_FAILED:"Die Sicherheitsprüfung ist fehlgeschlagen. Bitte erneut versuchen.", REGISTRATION_RATE_LIMITED:"Das vorläufige Versuchslimit wurde erreicht. Warte kurz und versuche es erneut.", REGISTRATION_UNAVAILABLE:"Die Registrierung kann derzeit nicht abgeschlossen werden. Bitte später erneut versuchen.",
  VERIFY_INVALID:"E-Mail-Adresse oder Code ist falsch.", VERIFY_EXPIRED:"Der Code ist ungültig oder abgelaufen. Fordere einen neuen Code an.", VERIFY_INCORRECT:"Der Code ist falsch.", VERIFY_USED:"Der Code ist ungültig oder wurde bereits verwendet. Fordere einen neuen Code an.", VERIFY_UNAVAILABLE:"Die Überprüfung ist vorübergehend nicht verfügbar. Bitte später erneut versuchen."
 }
};

export async function apiMessage(code: string): Promise<string> {
 const language = await getRequestLanguage();
 return messages[language][code] ?? messages.en[code] ?? messages.en.REGISTRATION_UNAVAILABLE;
}
