import { translate, type Language } from "./localization";

export function spotifyAccessEmail(language: Language) {
  const t = (message: string) => translate(language, message);
  const recipient = "fj.shu@outlook.com";
  const subject = t("VinylGroove Spotify Access Request");
  const body = [
    t("Hi,"),
    "",
    t("I'd like to request Spotify playback access for VinylGroove."),
    "",
    t("Spotify account email: [Enter the email linked to your Spotify account]"),
    "",
    t("Thank you!"),
  ].join("\r\n");
  const encodedSubject = encodeURIComponent(subject),
    encodedBody = encodeURIComponent(body);
  return {
    recipient,
    subject,
    body,
    gmailUrl: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodedSubject}&body=${encodedBody}`,
    outlookUrl: `https://outlook.live.com/mail/0/deeplink/compose?prompt=select_account&to=${encodeURIComponent(recipient)}&subject=${encodedSubject}&body=${encodedBody}`,
    requestText: `${t("To:")} ${recipient}\r\n${t("Subject:")} ${subject}\r\n\r\n${body}`,
  };
}
