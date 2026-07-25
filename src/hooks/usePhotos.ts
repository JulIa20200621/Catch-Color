import { trpc } from '@/providers/trpc';
import { getColor } from '@/data/colors';
import type { EnrichedPhoto } from '@/data/photos';

/** 从云端读取我的照片，并映射为前端使用的 EnrichedPhoto 形状 */
export function usePhotos() {
  const utils = trpc.useUtils();
  const query = trpc.photos.list.useQuery();

  const photos: EnrichedPhoto[] = (query.data ?? []).map((row) => {
    const d = new Date(row.takenAt);
    const p = (n: number) => String(n).padStart(2, '0');
    return {
      id: row.id,
      colorId: row.colorId,
      title: row.title,
      date: `${p(d.getMonth() + 1)}-${p(d.getDate())}`,
      time: `${p(d.getHours())}:${p(d.getMinutes())}`,
      location: row.location,
      seed: row.seed,
      color: getColor(row.colorId),
      image: row.image,
      lat: row.lat,
      lng: row.lng,
      sourceTag: row.sourceTag,
    };
  });

  const invalidate = () => utils.photos.list.invalidate();

  return { photos, isLoading: query.isLoading, invalidate, utils };
}
