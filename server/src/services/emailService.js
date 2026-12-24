import nodemailer from 'nodemailer';

export function createEmailSender(settings) {
  return async function sendEmail({ to, subject, text, attachments }) {
    if (!settings.emailSmtpHost || !settings.emailFrom) {
      throw Object.assign(new Error('Email delivery is not configured.'), {
        statusCode: 503,
        errorCode: 'EMAIL_NOT_CONFIGURED'
      });
    }

    const transport = nodemailer.createTransport({
      host: settings.emailSmtpHost,
      port: settings.emailSmtpPort,
      secure: settings.emailSmtpSecure,
      ...(settings.emailSmtpUser && settings.emailSmtpPassword
        ? { auth: { user: settings.emailSmtpUser, pass: settings.emailSmtpPassword } }
        : {})
    });

    try {
      return await transport.sendMail({
        from: settings.emailFrom,
        to,
        subject,
        text,
        attachments
      });
    } finally {
      transport.close();
    }
  };
}
