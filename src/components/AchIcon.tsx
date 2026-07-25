import {
  Rainbow, GraduationCap, Footprints, Medal, Egg, PawPrint, CloudRain, CalendarCheck,
  Apple, Waves, Leaf, Sun, Palette, BookOpen, Gem, Moon, Swords, Sword, Trophy,
  Handshake, Users, Mail, Star, Megaphone, Eye, Route, Plane, Shield, Target, Cloud,
  Sprout, Crown, CircleHelp, BadgeQuestionMark, Landmark, Flame, Sunset, type LucideIcon,
} from 'lucide-react';

/** 成就/分组图标名（contracts/achievements.ts 里的字符串）→ lucide 组件 */
const ICONS: Record<string, LucideIcon> = {
  Rainbow, GraduationCap, Footprints, Medal, Egg, PawPrint, CloudRain, CalendarCheck,
  Apple, Waves, Leaf, Sun, Palette, BookOpen, Gem, Moon, Swords, Sword, Trophy,
  Handshake, Users, Mail, Star, Megaphone, Eye, Route, Plane, Shield, Target, Cloud,
  Sprout, Crown, CircleHelp,
  Landmark, Flame, Sunset,
};

export default function AchIcon({
  name,
  size = 20,
  color,
  strokeWidth = 1.9,
}: {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const Cmp = ICONS[name] ?? BadgeQuestionMark;
  return <Cmp size={size} color={color} strokeWidth={strokeWidth} />;
}
