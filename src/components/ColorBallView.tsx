import { motion } from 'framer-motion';
import { getColor } from '@/data/colors';

export interface BallColorWeight {
  colorId: string;
  weight: number;
}

/**
 * 彩团：一团渐变雾气感的颜色小球。
 * 由构成颜色分层 radial-gradient + 模糊混合而成，lucky 彩团带金粉光晕。
 */
export default function ColorBallView({
  colors,
  size = 64,
  lucky = false,
  float = true,
}: {
  colors: BallColorWeight[];
  size?: number;
  lucky?: boolean;
  float?: boolean;
}) {
  const list = colors.length > 0 ? colors : [{ colorId: 'gray', weight: 1 }];

  /* 按权重把颜色散布在球内不同方位，形成雾气晕染 */
  const blobs = list
    .map((c, i) => {
      const hex = getColor(c.colorId).hex;
      /* 方位沿圆周分布，权重越大越靠近中心 */
      const angle = (i / list.length) * Math.PI * 2 - Math.PI / 2;
      const dist = 18 + (1 - Math.min(c.weight, 1)) * 22; // 距中心 18% ~ 40%
      const x = 50 + Math.cos(angle) * dist;
      const y = 50 + Math.sin(angle) * dist;
      const r = 38 + c.weight * 30; // 半径 38% ~ 68%
      return `radial-gradient(circle at ${x.toFixed(1)}% ${y.toFixed(1)}%, ${hex} 0%, ${hex}cc ${(r * 0.45).toFixed(0)}%, transparent ${r.toFixed(0)}%)`;
    })
    .join(', ');

  const baseHex = getColor(list[0].colorId).hex;

  return (
    <motion.span
      animate={float ? { y: [0, -4, 0] } : undefined}
      transition={float ? { repeat: Infinity, duration: 3.2, ease: 'easeInOut' } : undefined}
      className="relative inline-block shrink-0 rounded-full"
      style={{ width: size, height: size }}
    >
      {/* 光晕 */}
      <span
        className="absolute rounded-full"
        style={{
          inset: -size * 0.14,
          background: lucky
            ? 'radial-gradient(circle, #f6d36588 0%, transparent 70%)'
            : `radial-gradient(circle, ${baseHex}66 0%, transparent 70%)`,
          filter: `blur(${size * 0.08}px)`,
        }}
      />
      {/* 雾气球体 */}
      <span
        className="absolute inset-0 rounded-full"
        style={{
          background: `${blobs}, radial-gradient(circle, ${baseHex}55, #ffffff22)`,
          filter: `blur(${Math.max(2, size * 0.045)}px) saturate(1.15)`,
        }}
      />
      {/* 表面柔光 */}
      <span
        className="absolute inset-0 rounded-full"
        style={{
          background:
            'radial-gradient(circle at 32% 26%, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0.12) 34%, transparent 55%)',
        }}
      />
      {/* 幸运金粉 */}
      {lucky && (
        <span className="absolute inset-0 flex items-start justify-end">
          <span className="text-[13px]" style={{ transform: 'translate(10%, -18%)' }}>✨</span>
        </span>
      )}
    </motion.span>
  );
}
