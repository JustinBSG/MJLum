export type RoomNoticeReason = 'past-game' | 'manual' | 'history' | 'expired';

export type RoomDeletedNotice = {
  eventKey?: string;
  to: string[];
  reason: RoomNoticeReason;
  roomId: string;
  roomName: string;
};

export type MailResult = { sent: true } | { sent: false; reason: 'sender_unprovisioned' | 'delivery_failed' };

export type Mailer = {
  sendRoomDeleted(notice: RoomDeletedNotice): Promise<MailResult>;
  flushPending?: () => Promise<void>;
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

const ROOM_NOTICES: Record<RoomNoticeReason, { subject: string; body: (room: string) => string }> = {
  'past-game': {
    subject: '麻雀諗：一場牌局紀錄已被刪除',
    body: (room) => `你所加入的牌局室「${room}」中，一場已存檔的牌局紀錄已被刪除。此通知只供參考，無需回覆。如非你本人操作，請向該室的 GM 查詢。`,
  },
  manual: {
    subject: '麻雀諗：牌局室已被刪除',
    body: (room) => `你所加入的牌局室「${room}」已被刪除。該室的牌局與紀錄將不再可開啟。此通知只供參考，無需回覆。`,
  },
  history: {
    subject: '麻雀諗：牌局室的牌局紀錄已被清除',
    body: (room) => `你所加入的牌局室「${room}」中，資料庫內的牌局紀錄已被清除。此通知只供參考，無需回覆。如非你本人操作，請向該室的 GM 查詢。`,
  },
  expired: {
    subject: '麻雀諗：牌局室已因滿一年而刪除',
    body: (room) => `你所加入的牌局室「${room}」已存放滿一年，系統已自動刪除該室及其資料。此通知只供參考，無需回覆。`,
  },
};

export function deletedMessage(from: string, notice: RoomDeletedNotice): string {
  const copy = ROOM_NOTICES[notice.reason];
  const words: string[] = [];
  let word = '';
  for (const character of copy.subject) {
    if (new TextEncoder().encode(word + character).length > 42) { words.push(`=?UTF-8?B?${utf8Base64(word)}?=`); word = ''; }
    word += character;
  }
  if (word) words.push(`=?UTF-8?B?${utf8Base64(word)}?=`);
  return [`From: ${from}`, `To: ${notice.to.join(', ')}`, `Subject: ${words.join('\r\n ')}`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '',
    utf8Base64(copy.body(notice.roomName)).match(/.{1,76}/g)?.join('\r\n') ?? '',
  ].join('\r\n');
}

function utf8Base64(value: string): string {
  return bytes(Array.from(new TextEncoder().encode(value), (byte) => String.fromCharCode(byte)).join(''));
}
