import {
  CloudSun,
  Leaf,
  CupSoda,
  Building2,
  Package,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';

export interface SourceTagDef {
  id: string;
  label: string;
  icon: LucideIcon;
}

/** 颜色来源标签：拍立得确认页可选手动标记（宽泛 6 类，天空可由识别预选） */
export const SOURCE_TAGS: SourceTagDef[] = [
  { id: 'sky', label: '天空', icon: CloudSun },
  { id: 'plant', label: '植物', icon: Leaf },
  { id: 'food', label: '食物饮品', icon: CupSoda },
  { id: 'building', label: '建筑街道', icon: Building2 },
  { id: 'object', label: '小物', icon: Package },
  { id: 'other', label: '其他', icon: Sparkles },
];

export function getSourceTag(id?: string | null): SourceTagDef | undefined {
  return SOURCE_TAGS.find((t) => t.id === id);
}
