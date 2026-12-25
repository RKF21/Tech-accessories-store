import "server-only";

import { StorageClient } from "@supabase/storage-js";

export type ImageStorage = {
  upload(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
};

const bucket = () => process.env.SUPABASE_STORAGE_BUCKET || "product-images";

/** Image uploads are off until both server-side variables are set. */
export const isStorageConfigured = () =>
  Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

/** Public (CDN) URL of a stored object. The bucket must be public. */
export function publicImageUrl(path: string): string | null {
  const base = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  return base ? `${base}/storage/v1/object/public/${bucket()}/${path}` : null;
}

/**
 * Server-only client. The service-role key bypasses all storage policies, so it
 * must never reach the browser: it is read here and nowhere else.
 */
export function getImageStorage(): ImageStorage {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Image storage is not configured.");

  const files = new StorageClient(`${url.replace(/\/+$/, "")}/storage/v1`, {
    apikey: key,
    Authorization: `Bearer ${key}`,
  }).from(bucket());

  return {
    async upload(path, bytes, contentType) {
      const { error } = await files.upload(path, bytes, {
        contentType,
        upsert: false,
        cacheControl: "31536000",
      });
      if (error) throw new Error(`Storage upload failed: ${error.message}`);
    },
    async remove(paths) {
      const { error } = await files.remove(paths);
      if (error) throw new Error(`Storage delete failed: ${error.message}`);
    },
  };
}
