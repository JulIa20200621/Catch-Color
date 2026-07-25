import { useEffect, useState } from 'react';
import type { Animal } from '@/data/animals';
import { getCachedImage } from '@/lib/imageCache';

/** 动物形象：优先真实插画，缺图回退 emoji；locked 时灰度半透明 */
export default function AnimalIcon({
  animal,
  size = 48,
  locked = false,
}: {
  animal: Animal;
  size?: number;
  locked?: boolean;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!animal.img) return;
    let cancelled = false;
    getCachedImage(animal.img).then((url) => {
      if (!cancelled) setSrc(url);
    });
    return () => { cancelled = true; };
  }, [animal.img]);

  if (!animal.img) {
    return (
      <span
        style={{ fontSize: size * 0.62, lineHeight: 1 }}
        className={locked ? 'opacity-25 grayscale' : ''}
      >
        {animal.emoji}
      </span>
    );
  }
  return (
    <img
      src={src ?? undefined}
      alt={animal.name}
      width={size}
      height={size}
      draggable={false}
      loading="lazy"
      decoding="async"
      className={`object-contain ${locked ? 'opacity-30 grayscale' : ''}`}
      style={{ width: size, height: size }}
    />
  );
}
