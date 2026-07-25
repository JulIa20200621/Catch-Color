/**
 * IndexedDB 图片缓存：
 * 首次加载图片时 fetch → 存入 IndexedDB → 返回 blob URL。
 * 后续加载直接从 IndexedDB 读取，不再发网络请求。
 * 适用于不会变的静态图片（如 /animals/*.png）。
 */

const DB_NAME = 'color-catch-img';
const STORE = 'images';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

/** 打开/复用 IndexedDB 连接 */
function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

/** blob URL 内存缓存（避免对同一图片重复 createObjectURL） */
const blobUrlCache = new Map<string, string>();

/** 跳过缓存的 URL 前缀（data: / blob: 等非网络资源） */
function shouldCache(url: string): boolean {
  return url.startsWith('/') || url.startsWith(window.location.origin);
}

/** 从 IndexedDB 读取 blob */
async function getBlob(url: string): Promise<Blob | null> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(url);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/** 将 blob 存入 IndexedDB */
async function setBlob(url: string, blob: Blob): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(blob, url);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    /* ignore */
  }
}

/**
 * 获取图片 URL（优先从 IndexedDB 缓存读取）。
 * 返回一个可直接用于 <img src> 的 URL：
 * - 缓存命中：blob URL（内存中复用，不重复创建）
 * - 缓存未命中：原始 URL（同时后台 fetch 并缓存）
 * - data:/blob: 等非网络资源：原样返回
 */
export async function getCachedImage(url: string): Promise<string> {
  // 非 http(s) 资源直接返回
  if (!shouldCache(url)) return url;

  // 内存缓存命中
  const cached = blobUrlCache.get(url);
  if (cached) return cached;

  // IndexedDB 缓存命中
  const blob = await getBlob(url);
  if (blob) {
    const blobUrl = URL.createObjectURL(blob);
    blobUrlCache.set(url, blobUrl);
    return blobUrl;
  }

  // 未缓存：先返回原始 URL 让图片立即可见，后台异步缓存
  cacheInBackground(url);
  return url;
}

/** 后台 fetch 并缓存图片 */
async function cacheInBackground(url: string): Promise<void> {
  try {
    const res = await fetch(url);
    if (!res.ok) return;
    const blob = await res.blob();
    await setBlob(url, blob);
    const blobUrl = URL.createObjectURL(blob);
    blobUrlCache.set(url, blobUrl);
  } catch {
    /* 网络失败忽略，下次再试 */
  }
}

/** 预加载多张图片（应用启动时调用，加速首次进入） */
export async function preloadImages(urls: string[]): Promise<void> {
  await Promise.all(urls.map((u) => cacheInBackground(u)));
}
