/**
 * Client-safe copy for commercial mail opt-out (no Payload / next/cache).
 */

export function unsubscribeCopy(locale: string): {
  title: string
  body: string
  confirm: string
  doneTitle: string
  doneBody: string
  alreadyBody: string
  invalidTitle: string
  invalidBody: string
  home: string
  linkLabel: string
} {
  if (locale === 'ru') {
    return {
      title: 'Отписаться от рассылки',
      body: 'Подтвердите отказ от коммерческих писем Erythro.ai: советы по отчёту аудита, предложения Pro и КП. Письма по вашим заказам и отчёты продолжат приходить.',
      confirm: 'Отписаться',
      doneTitle: 'Вы отписаны',
      doneBody: 'На этот адрес больше не будут уходить советы по аудиту, предложения и КП с team@erythro.ai. Письма по вашим заказам продолжат приходить.',
      alreadyBody: 'Этот адрес уже был отписан ранее.',
      invalidTitle: 'Ссылка недействительна',
      invalidBody: 'Откройте ссылку «Отписаться от рассылки» из письма ещё раз или напишите на team@erythro.ai.',
      home: 'На главную',
      linkLabel: 'Отписаться от рассылки',
    }
  }
  if (locale === 'he') {
    return {
      title: 'ביטול הרשמה לדיוור',
      body: 'אשרו ביטול קבלת מיילים מסחריים מ-Erythro.ai: טיפים לפי דוח הביקורת, הצעות Pro והצעות מחיר. מיילים על ההזמנות שלכם ודוחות ימשיכו להגיע.',
      confirm: 'בטלו הרשמה',
      doneTitle: 'בוטלה ההרשמה',
      doneBody: 'לכתובת זו לא יישלחו יותר טיפים לפי הביקורת, הצעות והצעות מחיר מ-team@erythro.ai. מיילים על ההזמנות שלכם ימשיכו להגיע.',
      alreadyBody: 'הכתובת כבר בוטלה בעבר.',
      invalidTitle: 'הקישור אינו תקף',
      invalidBody: 'פתחו שוב את קישור «ביטול הרשמה לדיוור» מהמייל או כתבו ל-team@erythro.ai.',
      home: 'לדף הבית',
      linkLabel: 'ביטול הרשמה לדיוור',
    }
  }
  return {
    title: 'Unsubscribe from mailing',
    body: 'Confirm that you no longer want commercial emails from Erythro.ai: tips on your audit report, Pro offers and proposals. Emails about your orders and reports will still arrive.',
    confirm: 'Unsubscribe',
    doneTitle: 'You are unsubscribed',
    doneBody: 'This address will no longer receive audit tips, offers or proposals from team@erythro.ai. Emails about your orders will still arrive.',
    alreadyBody: 'This address was already unsubscribed.',
    invalidTitle: 'Invalid link',
    invalidBody: 'Open the “Unsubscribe” link from the email again, or write to team@erythro.ai.',
    home: 'Home',
    linkLabel: 'Unsubscribe from mailing',
  }
}
