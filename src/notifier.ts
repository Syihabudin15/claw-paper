import fetch from 'node-fetch';
import { CONFIG } from './config';

/**
 * Kirim pesan Telegram. Diam-diam no-op bila token/chat belum diisi.
 * Mendukung beberapa chat ID (pisahkan koma di .env).
 */
export async function notify(text: string): Promise<void> {
  const { token, chatIds } = CONFIG.telegram;
  if (!token || chatIds.length === 0) return; // Telegram belum dikonfigurasi
  for (const chatId of chatIds) {
    try {
      const url = `https://api.telegram.org/bot${token}/sendMessage`;
      const body = {
        chat_id: chatId.trim(),
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      };
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.error(`[telegram] gagal kirim ke ${chatId}: HTTP ${res.status} ${errText.slice(0, 200)}`);
      }
    } catch (e: any) {
      console.error(`[telegram] error kirim ke ${chatId}: ${e.message}`);
    }
  }
}

/** Escape teks utk parse_mode=HTML. */
export function esc(s: string | number): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
