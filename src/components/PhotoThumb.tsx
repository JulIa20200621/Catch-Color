import { useState } from 'react';
import type { EnrichedPhoto } from '@/data/photos';
import PhotoArt from './PhotoArt';

/**
 * 照片缩略图：
 * - 有实拍图：用 <img> 显示；加载失败（onError）回退到 PhotoArt 色块
 * - 无实拍图：直接用 PhotoArt 色块（生成的色彩插画）
 */
export default function PhotoThumb({
  photo,
  className = '',
}: {
  photo: EnrichedPhoto;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (photo.image && !failed) {
    return (
      <img
        src={photo.image}
        alt={photo.title}
        onError={() => setFailed(true)}
        className={`${className} object-cover`}
      />
    );
  }
  return <PhotoArt colorId={photo.colorId} seed={photo.seed} className={className} />;
}
