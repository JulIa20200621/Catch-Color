import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, ChevronDown, Pencil, Trash2, Check, X } from 'lucide-react';
import { Card, Button, Notification } from 'animal-island-ui';
import PhotoThumb from '@/components/PhotoThumb';
import type { EnrichedPhoto } from '@/data/photos';
import { MOODS } from '@/data/friends';
import { getColor } from '@/data/colors';
import { usePhotos } from '@/hooks/usePhotos';
import { trpc } from '@/providers/trpc';

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const pad = (n: number) => String(n).padStart(2, '0');

const today0 = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

/** 所在周的周一（0 点） */
function startOfWeek(d: Date) {
  const x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  x.setHours(0, 0, 0, 0);
  return x;
}

const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const mdKey = (d: Date) => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export default function DiaryPage() {
  const [selected, setSelected] = useState(today0);
  const [mood, setMood] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [calendarExpanded, setCalendarExpanded] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [toDelete, setToDelete] = useState<Set<number>>(new Set());
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { photos } = usePhotos();

  const dateStr = dateKey(selected);
  const selY = selected.getFullYear();
  const selM = selected.getMonth(); // 0-based

  const utils = trpc.useUtils();
  const datesQuery = trpc.diaries.listDates.useQuery();
  const entryQuery = trpc.diaries.getByDate.useQuery({ date: dateStr });
  const upsert = trpc.diaries.upsert.useMutation({
    onSuccess: () => {
      utils.diaries.listDates.invalidate();
      utils.diaries.getByDate.invalidate({ date: dateStr });
    },
  });
  const removeMany = trpc.photos.removeMany.useMutation({
    onSuccess: () => utils.photos.list.invalidate(),
  });

  /** 写过手帐的日期集合（日历上的 📖 标记） */
  const diaryDates = useMemo(() => new Set(datesQuery.data ?? []), [datesQuery.data]);

  /** 云端手帐到达 / 切换日期时同步表单 */
  useEffect(() => {
    if (entryQuery.isLoading) return;
    setMood(entryQuery.data ? entryQuery.data.mood : null);
    setText(entryQuery.data?.text ?? '');
  }, [entryQuery.data, entryQuery.isLoading, dateStr]);

  /** textarea 自适应高度：字数多时增高，上限 ~10 行 */
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [text]);

  /** 月份下拉选项：最近 14 个月（含本月） */
  const monthOptions = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      return {
        value: `${d.getFullYear()}-${d.getMonth()}`,
        label: `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`,
        y: d.getFullYear(),
        m: d.getMonth(),
      };
    });
  }, []);

  /** 当前周（周一开头，共 7 天）—— 折叠态显示 */
  const week = useMemo(() => {
    const start = startOfWeek(selected);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      return d;
    });
  }, [selected]);

  /** 展开态：6 行 × 7 列 = 42 天，从所选月 1 日所在周的周一开始 */
  const monthGrid = useMemo(() => {
    const start = startOfWeek(new Date(selY, selM, 1));
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      return d;
    });
  }, [selY, selM]);

  /** 某天对应的照片（数据模型只存 MM-DD） */
  const photosOfDate = (d: Date): EnrichedPhoto[] => photos.filter((p) => p.date === mdKey(d));

  const dayPhotos = photosOfDate(selected);

  /** 所选月份有照片的天数 */
  const monthPhotoDays = useMemo(() => {
    const prefix = `${pad(selM + 1)}-`;
    return new Set(photos.filter((p) => p.date.startsWith(prefix)).map((p) => p.date)).size;
  }, [photos, selM]);

  const shiftWeek = (delta: number) =>
    setSelected((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta * 7));

  const jumpMonth = (value: string) => {
    const opt = monthOptions.find((o) => o.value === value);
    if (!opt) return;
    setSelected(new Date(opt.y, opt.m, 1));
  };

  /** 渲染一个日期格 */
  const renderDayCell = (d: Date) => {
    const dayPh = photosOfDate(d);
    const hasDiary = diaryDates.has(dateKey(d));
    const isSelected = dateKey(d) === dateStr;
    const isToday = dateKey(d) === dateKey(today0());
    const otherMonth = d.getMonth() !== selM;
    return (
      <button
        key={dateKey(d)}
        onClick={() => setSelected(d)}
        className="flex flex-col items-center gap-1 py-1"
      >
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-full font-round text-[12px] transition-colors ${
            isSelected
              ? 'bg-[#2e2e31] font-semibold text-white'
              : dayPh.length > 0
                ? 'font-semibold text-[#3b3b3e]'
                : otherMonth
                  ? 'text-[#d8d2bd]'
                  : 'text-[#b4a88e]'
          } ${isToday && !isSelected ? 'ring-1 ring-[#b7c9a8]' : ''}`}
        >
          {d.getDate()}
        </span>
        <span className="flex h-1.5 items-center gap-0.5">
          {hasDiary ? (
            <span className="text-[8px]">📖</span>
          ) : (
            dayPh.slice(0, 3).map((p) => (
              <span
                key={p.id}
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: getColor(p.colorId).hex }}
              />
            ))
          )}
        </span>
      </button>
    );
  };

  const savedEntry = entryQuery.data ?? null;

  const save = () => {
    if (mood === null && !text.trim()) {
      Notification.warning({ message: '记一笔心情或写点什么吧', position: 'top' });
      return;
    }
    upsert.mutate({ date: dateStr, mood: mood ?? 2, text });
    Notification.success({ message: '手帐已写好 📖', position: 'top' });
  };

  const toggleSelect = (id: number) => {
    setToDelete((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exitEdit = () => {
    setEditMode(false);
    setToDelete(new Set());
  };

  const deleteSelected = async () => {
    const ids = [...toDelete];
    if (ids.length === 0) {
      Notification.warning({ message: '先选一张照片吧', position: 'top' });
      return;
    }
    try {
      await removeMany.mutateAsync({ ids });
      Notification.success({
        message: `已删除 ${ids.length} 张，7 天内可在「我的」页恢复 🗑️`,
        position: 'top',
      });
      exitEdit();
    } catch {
      Notification.warning({ message: '删除失败，请稍后再试', position: 'top' });
    }
  };

  return (
    <div className="h-full overflow-y-auto px-5 pb-24 pt-2 no-scrollbar">
      {/* 折叠式迷你月历 */}
      <Card>
        <div className="flex items-center justify-between gap-2">
          {/* 月份下拉 */}
          <div className="relative">
            <select
              value={`${selY}-${selM}`}
              onChange={(e) => jumpMonth(e.target.value)}
              className="appearance-none rounded-full border border-[#e8e2ce] bg-[#fdfbf2] py-1.5 pl-3 pr-7 font-round text-[12px] font-semibold text-[#3b3b3e] outline-none"
            >
              {monthOptions.some((o) => o.value === `${selY}-${selM}`) ? null : (
                <option value={`${selY}-${selM}`}>{selY} 年 {selM + 1} 月</option>
              )}
              {monthOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-[#9d9da2]">▾</span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* 折叠态才显示周切换；展开态用月份导航 */}
            {!calendarExpanded && (
              <>
                <motion.button
                  whileTap={{ scale: 0.85 }}
                  onClick={() => shiftWeek(-1)}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#e8e2ce] bg-[#fdfbf2] text-[#3b3b3e]"
                  aria-label="上一周"
                >
                  <ChevronLeft size={13} />
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.85 }}
                  onClick={() => setSelected(today0())}
                  className="rounded-full border border-[#e8e2ce] bg-[#fdfbf2] px-2.5 py-1 text-[10px] font-semibold text-[#3b3b3e]"
                >
                  今天
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.85 }}
                  onClick={() => shiftWeek(1)}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#e8e2ce] bg-[#fdfbf2] text-[#3b3b3e]"
                  aria-label="下一周"
                >
                  <ChevronRight size={13} />
                </motion.button>
              </>
            )}
            {calendarExpanded && (
              <motion.button
                whileTap={{ scale: 0.85 }}
                onClick={() => setSelected(today0())}
                className="rounded-full border border-[#e8e2ce] bg-[#fdfbf2] px-2.5 py-1 text-[10px] font-semibold text-[#3b3b3e]"
              >
                今天
              </motion.button>
            )}
            {/* 展开/折叠切换 */}
            <motion.button
              whileTap={{ scale: 0.85 }}
              onClick={() => setCalendarExpanded((v) => !v)}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#e8e2ce] bg-[#fdfbf2] text-[#3b3b3e]"
              aria-label={calendarExpanded ? '折叠日历' : '展开日历'}
            >
              <motion.span animate={{ rotate: calendarExpanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
                <ChevronDown size={13} />
              </motion.span>
            </motion.button>
          </div>
        </div>

        {/* 星期标题 */}
        <div className="mt-3 grid grid-cols-7 text-center">
          {WEEKDAYS.map((w) => (
            <span key={w} className="text-[10px] font-medium opacity-50">{w}</span>
          ))}
        </div>

        {/* 日期格：折叠态一行 7 天，展开态 6 行 */}
        <motion.div
          layout
          className="mt-1 grid grid-cols-7 text-center"
        >
          <AnimatePresence initial={false} mode="wait">
            {calendarExpanded ? (
              <motion.div
                key="expanded"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22 }}
                className="col-span-7 grid grid-cols-7"
              >
                {monthGrid.map(renderDayCell)}
              </motion.div>
            ) : (
              <motion.div
                key="collapsed"
                initial={{ height: 'auto', opacity: 1 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="col-span-7 grid grid-cols-7"
              >
                {week.map(renderDayCell)}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <p className="mt-2 text-center font-round text-[10px] font-medium opacity-60">
          本月 {monthPhotoDays} 天有颜色足迹
        </p>
      </Card>

      {/* 当日手帐 */}
      <AnimatePresence mode="wait">
        <motion.section
          key={dateStr}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25 }}
          className="mt-4"
        >
          <Card>
            <div className="flex items-center justify-between">
              <p className="font-round text-sm font-semibold">
                {selM + 1} 月 {selected.getDate()} 日 · 手帐
              </p>
              {editMode ? (
                <div className="flex items-center gap-2">
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    onClick={exitEdit}
                    className="flex items-center gap-1 text-[11px] font-medium text-[#9d9da2]"
                  >
                    <X size={13} /> 取消
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    onClick={deleteSelected}
                    disabled={removeMany.isPending}
                    className="flex items-center gap-1 rounded-full bg-[#d65f5f] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                  >
                    <Trash2 size={12} /> 删除{toDelete.size > 0 ? `(${toDelete.size})` : ''}
                  </motion.button>
                </div>
              ) : dayPhotos.length > 0 ? (
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setEditMode(true)}
                  className="flex items-center gap-1 text-[11px] font-medium text-[#9d9da2]"
                  aria-label="编辑照片"
                >
                  <Pencil size={13} /> 编辑
                </motion.button>
              ) : null}
            </div>

            {/* 当日照片：左右滑动 + 编辑模式选择删除 */}
            {dayPhotos.length > 0 ? (
              <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                {dayPhotos.map((p) => {
                  const checked = toDelete.has(p.id);
                  return (
                    <div key={p.id} className="relative shrink-0 snap-start">
                      <PhotoThumb
                        photo={p}
                        className={`h-20 w-20 rounded-xl transition-opacity ${
                          editMode && checked ? 'opacity-50' : ''
                        }`}
                      />
                      {editMode && (
                        <motion.button
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          onClick={() => toggleSelect(p.id)}
                          className={`absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors ${
                            checked
                              ? 'border-[#d65f5f] bg-[#d65f5f] text-white'
                              : 'border-white bg-black/30 text-transparent'
                          }`}
                          aria-label={checked ? '取消选择' : '选择删除'}
                        >
                          <Check size={11} strokeWidth={3} />
                        </motion.button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-white/60 px-3 py-3 text-center text-[11px] font-medium opacity-70">
                这一天还没有颜色足迹，去散散步吧 🐾
              </p>
            )}

            {/* 心情 */}
            <p className="mt-4 text-[11px] font-semibold opacity-70">那天的心情</p>
            <div className="mt-2 flex justify-between">
              {MOODS.map((m, i) => (
                <motion.button
                  key={m.label}
                  whileTap={{ scale: 0.85 }}
                  onClick={() => setMood(i)}
                  className={`flex flex-col items-center gap-0.5 rounded-2xl px-1.5 py-1 transition-colors ${
                    mood === i ? 'bg-white/80 shadow-sm' : ''
                  }`}
                >
                  <span className="text-xl">{m.emoji}</span>
                  <span className={`text-[8px] font-medium ${mood === i ? 'font-semibold' : 'opacity-60'}`}>{m.label}</span>
                </motion.button>
              ))}
            </div>

            {/* 文字：字数多时自适应增高 */}
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="写几句今天的想法…比如：在天台看到了汽水一样的蓝。"
              className="mt-4 w-full resize-none rounded-xl bg-white/70 p-3 text-[12px] font-medium leading-relaxed text-[#3b3b3e] outline-none placeholder:text-[#b4a88e]"
              style={{ minHeight: 84, maxHeight: 240 }}
            />

            <div className="mt-3">
              <Button type="primary" block onClick={save} disabled={upsert.isPending}>
                {upsert.isPending ? '保存中…' : savedEntry ? '更新手帐' : '写好啦'}
              </Button>
            </div>
          </Card>
        </motion.section>
      </AnimatePresence>
    </div>
  );
}
