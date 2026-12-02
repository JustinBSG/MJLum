export type RoomDeletedNotice = {
  to: string[];
  reason: 'manual' | 'expired';
  roomId: string;
};

export type MailResult = { sent: true } | { sent: false; reason: 'sender_unprovisioned' };

export type Mailer = {
  sendRoomDeleted(notice: RoomDeletedNotice): Promise<MailResult>;
};

/**
 * Google delivers this mail from Justin's Google account.
 * The address is GM_MAIL_FROM, recorded at deploy. This file does not contain one.
 * Without that address, or without a transport, the room can still be deleted and the result says so.
 */
export function createMailer(
  env: { GM_MAIL_FROM?: string; GM_MAIL_APP_PASSWORD?: string },
  deliver?: (from: string, notice: RoomDeletedNotice) => Promise<void>,
): Mailer {
  const from = env.GM_MAIL_FROM?.trim() ?? '';
  const password = env.GM_MAIL_APP_PASSWORD?.trim() ?? '';
  if (from === '' || password === '' || deliver === undefined) {
    return {
      async sendRoomDeleted() {
        return { sent: false, reason: 'sender_unprovisioned' };
      },
    };
  }
  return {
    async sendRoomDeleted(notice) {
      await deliver(from, notice);
      return { sent: true };
    },
  };
}

export type SmtpSocket = {
  write(data: string): Promise<void>;
  read(): Promise<string>;
  close(): Promise<void>;
};

/** SMTP dialogue for Google. `open` connects to smtp.gmail.com:465 when this runs for real. */
export async function sendGoogleSmtp(options: {
  from: string;
  password: string;
  notice: RoomDeletedNotice;
  open: () => Promise<SmtpSocket>;
}): Promise<void> {
  const socket = await options.open();
  try {
    await expectCode(socket, '220');
    await socket.write('EHLO mjlum\r\n');
    await expectCode(socket, '250');
    await socket.write('AUTH LOGIN\r\n');
    await expectCode(socket, '334');
    await socket.write(`${bytes(options.from)}\r\n`);
    await expectCode(socket, '334');
    await socket.write(`${bytes(options.password)}\r\n`);
    await expectCode(socket, '235');
    await socket.write(`MAIL FROM:<${options.from}>\r\n`);
    await expectCode(socket, '250');
    for (const recipient of options.notice.to) {
      await socket.write(`RCPT TO:<${recipient}>\r\n`);
      await expectCode(socket, '250');
    }
    await socket.write('DATA\r\n');
    await expectCode(socket, '354');
    await socket.write(`${deletedMessage(options.from, options.notice)}\r\n.\r\n`);
    await expectCode(socket, '250');
    await socket.write('QUIT\r\n');
  } finally {
    await socket.close();
  }
}

async function expectCode(socket: SmtpSocket, code: string): Promise<void> {
  let line = '';
  do {
    line = await socket.read();
    if (!line.startsWith(code)) throw new Error(`Google SMTP refused the room-deleted mail (${line}).`);
  } while (line.startsWith(`${code}-`));
}

function bytes(value: string): string {
  const encode = (globalThis as { btoa?: (input: string) => string }).btoa;
  if (!encode) throw new Error('This server has no base64 encoder.');
  return encode(value);
}

export function deletedMessage(from: string, notice: RoomDeletedNotice): string {
  const reason = notice.reason === 'manual'
    ? 'A GM deleted this room. The room and its data are gone.'
    : 'This room reached the end of its year and was deleted. The room and its data are gone.';
  return [`From: ${from}`, `To: ${notice.to.join(', ')}`, 'Subject: 麻雀諗 room deleted', '', reason, `Room ${notice.roomId}.`].join('\r\n');
}
