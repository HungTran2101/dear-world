import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const LOGO_CONTENT_ID = "dear-world-logo";
const BANNER_CONTENT_ID = "dear-world-banner";

const EMAIL_COPY = {
  en: {
    subject: "Verify your email for Dear World",
    title: "Verify your email",
    intro: "Confirm your email address to leave a thought on the Dear World map.",
    button: "Verify email",
    deadline:
      "Please verify within 7 days of signing up. After that, your unverified account will be deleted.",
    fallbackLink: "Backup link",
    ignore: "If you did not create this account, you can ignore this email.",
  },
  vi: {
    subject: "Xác minh email cho tài khoản Dear World",
    title: "Xác minh email của bạn",
    intro: "Hãy xác minh địa chỉ email để có thể để lại suy nghĩ trên bản đồ Dear World.",
    button: "Xác minh email",
    deadline:
      "Bạn có 7 ngày kể từ khi đăng ký để xác minh email. Sau thời hạn này, tài khoản chưa xác minh sẽ bị xóa.",
    fallbackLink: "Liên kết dự phòng",
    ignore: "Nếu bạn không tạo tài khoản này, bạn có thể bỏ qua email.",
  },
};
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!,
  );
export async function verificationEmail(token: string, locale: "en" | "vi", appUrl: string) {
  const copy = EMAIL_COPY[locale];
  const url = new URL("/email-verify", appUrl);
  url.searchParams.set("token", token);
  const safeUrl = escapeHtml(url.href);
  // Nhúng ảnh vào thư để hộp thư không cần truy cập máy chủ chạy ứng dụng.
  const [logo, banner] = await Promise.all([
    readFile(join(process.cwd(), "public/favicon/android-chrome-192x192.png"), "base64"),
    readFile(join(process.cwd(), "public/favicon/email-banner.jpg"), "base64"),
  ]);

  return {
    subject: copy.subject,
    attachments: [
      { content_id: LOGO_CONTENT_ID, filename: "dear-world-logo.png", content_type: "image/png", content: logo },
      { content_id: BANNER_CONTENT_ID, filename: "dear-world-banner.jpg", content_type: "image/jpeg", content: banner },
    ],
    text: `Dear World\n\n${copy.title}\n\n${copy.intro}\n\n${copy.button}: ${url.href}\n\n${copy.deadline}\n\n${copy.ignore}`,
    html: `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
</head>
<body style="margin:0;padding:0;background-color:#EDEAF6">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#EDEAF6">
    <tr>
      <td align="center" style="padding:32px 12px">
        <!--[if mso]><table role="presentation" width="520" align="center"><tr><td><![endif]-->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#FCFAF5"
          style="max-width:520px;table-layout:fixed;border:1px solid #DAD2E8;border-top:4px solid #A797D0;border-radius:12px">
          <tr>
            <td align="left" style="padding:28px 24px 24px;color:#302A47;font-family:Arial,Helvetica,sans-serif">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td width="40" valign="middle">
                    <img src="cid:${LOGO_CONTENT_ID}" alt="" width="40" height="40" style="display:block;border:0">
                  </td>
                  <td valign="middle" style="padding-left:10px;font-size:16px;font-weight:bold;line-height:22px;color:#302A47">
                    Dear World
                  </td>
                </tr>
              </table>
              <img src="cid:${BANNER_CONTENT_ID}" alt="" width="470"
                style="display:block;width:100%;max-width:470px;height:auto;margin-top:20px;border:0;border-radius:8px">
              <h1 style="margin:24px 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:30px;font-weight:normal;line-height:38px">
                ${copy.title}
              </h1>
              <p style="margin:0 0 22px;font-size:16px;line-height:26px">${copy.intro}</p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" bgcolor="#554391" style="border-radius:8px;mso-padding-alt:12px 20px">
                    <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;color:#FFFFFF;font-size:15px;font-weight:bold;line-height:22px;text-decoration:none;mso-padding-alt:0">
                      ${copy.button}
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:20px 0 0;color:#625A75;font-size:14px;line-height:22px">${copy.deadline}</p>
            </td>
          </tr>
          <tr>
            <td align="left" style="padding:18px 24px 24px;border-top:1px solid #DAD2E8;color:#625A75;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px">
              <p style="margin:0">
                <a href="${safeUrl}" style="color:#554391;text-decoration:underline">${copy.fallbackLink}</a>
              </p>
              <p style="margin:14px 0 0">${copy.ignore}</p>
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`,
  };
}
