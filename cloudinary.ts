// Lưu ảnh lên Cloudinary (ảnh món ăn, ảnh hóa đơn thanh toán, chứng từ nhập kho).
// - Server nhận ảnh dạng data URI (base64) từ giao diện, tải lên Cloudinary rồi chỉ lưu đường link (secure_url) vào DB.
// - Khóa bí mật chỉ nằm ở server (.env), trình duyệt không thấy.
// - Chưa cấu hình Cloudinary trong .env thì giữ cách cũ (lưu base64 trong DB) để máy chưa có khóa vẫn chạy được.
import * as crypto from 'crypto';

type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string; baseFolder: string };

function readConfig(): CloudinaryConfig | null {
  const baseFolder = (process.env.CLOUDINARY_FOLDER || 'lau-nam-gia-khanh').replace(/^\/+|\/+$/g, '');
  // Hỗ trợ dạng 1 dòng: CLOUDINARY_URL=cloudinary://<api_key>:<api_secret>@<cloud_name>
  const url = process.env.CLOUDINARY_URL;
  if (url) {
    const m = url.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
    if (m) return { apiKey: m[1], apiSecret: m[2], cloudName: m[3], baseFolder };
  }
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (cloudName && apiKey && apiSecret) return { cloudName, apiKey, apiSecret, baseFolder };
  return null;
}

export function isCloudinaryEnabled(): boolean {
  return readConfig() !== null;
}

// Ký tham số theo chuẩn Cloudinary: sha1("k1=v1&k2=v2..." + api_secret), tham số sắp xếp theo tên.
function sign(params: Record<string, string>, apiSecret: string): string {
  const toSign = Object.keys(params).sort().map(k => `${k}=${params[k]}`).join('&');
  return crypto.createHash('sha1').update(toSign + apiSecret).digest('hex');
}

export async function uploadToCloudinary(dataUri: string, subFolder: string): Promise<string> {
  const cfg = readConfig();
  if (!cfg) throw new Error('Chưa cấu hình Cloudinary.');
  const params: Record<string, string> = {
    folder: `${cfg.baseFolder}/${subFolder}`,
    timestamp: Math.floor(Date.now() / 1000).toString(),
  };
  const form = new FormData();
  form.append('file', dataUri);
  form.append('api_key', cfg.apiKey);
  for (const [k, v] of Object.entries(params)) form.append(k, v);
  form.append('signature', sign(params, cfg.apiSecret));

  // resource_type "auto": nhận cả ảnh lẫn PDF (chứng từ nhập kho)
  const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/auto/upload`, {
    method: 'POST',
    body: form,
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || !json.secure_url) {
    throw new Error(json?.error?.message || `Cloudinary trả về lỗi ${res.status}`);
  }
  return json.secure_url as string;
}

/**
 * Chuẩn hóa giá trị ảnh trước khi lưu DB:
 * - data URI + đã cấu hình Cloudinary  -> tải lên, trả về link https
 * - link sẵn có (http/https) hoặc rỗng -> giữ nguyên
 * - chưa cấu hình Cloudinary           -> giữ nguyên base64 (cách cũ)
 */
export async function storeImage(value: unknown, subFolder: string): Promise<unknown> {
  if (typeof value !== 'string' || !value.startsWith('data:')) return value;
  if (!isCloudinaryEnabled()) return value;
  return uploadToCloudinary(value, subFolder);
}
