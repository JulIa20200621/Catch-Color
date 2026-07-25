import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Trash2, RotateCcw, Check, AlertTriangle } from 'lucide-react';
import { Drawer, Button, Notification } from 'animal-island-ui';
import PhotoThumb from './PhotoThumb';
import type { EnrichedPhoto } from '@/data/photos';
import { getColor } from '@/data/colors';
import { trpc } from '@/providers/trpc';

/** 回收站保留期：7 天（与后端 TRASH_RETAIN_MS 对齐，仅用于前端剩余天数显示） */
const TRASH_RETAIN_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

/** 把数据库行转成前端 EnrichedPhoto（复用 PhotoThumb 渲染） */
function toEnriched(row: {
  id: number;
  colorId: string;
  title: string;
  location: string;
  seed: number;
  image: string | null;
  lat: number | null;
  lng: number | null;
  sourceTag: string | null;
  takenAt: Date;
}): EnrichedPhoto {
  const d = new Date(row.takenAt);
  return {
    id: row.id,
    colorId: row.colorId,
    title: row.title,
    date: `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    location: row.location,
    seed: row.seed,
    color: getColor(row.colorId),
    image: row.image,
    lat: row.lat,
    lng: row.lng,
    sourceTag: row.sourceTag,
  };
}

/** 计算距删除过去多少天（向上取整，第 7 天最后一天仍可恢复） */
function daysSince(deletedAt: Date): number {
  return Math.floor((Date.now() - new Date(deletedAt).getTime()) / MS_PER_DAY);
}

/** 格式化删除时间 */
function fmtDeleted(deletedAt: Date): string {
  const d = new Date(deletedAt);
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function TrashCenter({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const utils = trpc.useUtils();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const trashQuery = trpc.photos.trash.useQuery(undefined, {
    enabled: open,
  });
  const rows = trashQuery.data ?? [];

  const restoreManyMut = trpc.photos.restoreMany.useMutation({
    onSuccess: (res) => {
      utils.photos.trash.invalidate();
      utils.photos.list.invalidate();
      setSelected(new Set());
      Notification.success({ message: `已恢复 ${res.count} 张到相册 🌿`, position: 'top' });
    },
  });
  const emptyMut = trpc.photos.emptyTrash.useMutation({
    onSuccess: (res) => {
      utils.photos.trash.invalidate();
      setConfirmEmpty(false);
      setSelected(new Set());
      Notification.info({
        message: res.count > 0 ? `已清空 ${res.count} 张` : '回收站已经是空的',
        position: 'top',
      });
    },
  });

  const enriched = useMemo(() => rows.map(toEnriched), [rows]);

  const toggle = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRestoreMany = () => {
    if (selected.size === 0) return;
    restoreManyMut.mutate({ ids: Array.from(selected) });
  };

  const handleEmpty = () => {
    emptyMut.mutate();
  };

  const handleClose = () => {
    setSelected(new Set());
    setConfirmEmpty(false);
    onClose();
  };

  return (
    <Drawer
      open={open}
      placement="bottom"
      height="80%"
      className="phone-drawer"
      title={
        <span className="flex items-center gap-1.5">
          <Trash2 size={14} className="text-[#9d9da2]" />
          回收站
        </span>
      }
      onClose={handleClose}
    >
      <div className="flex h-full flex-col pb-8">
        {/* 说明条 */}
        <div className="mb-3 rounded-xl bg-[#fdf6ec] px-3 py-2">
          <p className="text-[10px] font-medium leading-relaxed text-[#9a7b3a]">
            🗑️ 删除的照片会在这里保留 <b>7 天</b>，之后将无法恢复。
            清空回收站后照片也不再显示，但数据会保留备案。
          </p>
        </div>

        {rows.length === 0 ? (
          /* 空状态 */
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10">
            <span className="text-4xl opacity-40">📭</span>
            <p className="text-[12px] font-medium opacity-50">回收站是空的</p>
            <p className="text-[10px] font-medium opacity-40">删除的照片会出现在这里，7 天内可恢复</p>
          </div>
        ) : (
          <>
            {/* 照片网格 */}
            <div className="flex-1 overflow-y-auto no-scrollbar">
              <div className="grid grid-cols-3 gap-2">
                {rows.map((row, i) => {
                  const checked = selected.has(row.id);
                  const remain = TRASH_RETAIN_DAYS - daysSince(row.deletedAt);
                  const isLastDay = remain <= 1;
                  return (
                    <motion.div
                      key={row.id}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: Math.min(i * 0.02, 0.3) }}
                      className="relative"
                    >
                      <button
                        onClick={() => toggle(row.id)}
                        className="block w-full overflow-hidden rounded-xl text-left"
                      >
                        <PhotoThumb
                          photo={enriched[i]}
                          className={`h-24 w-full transition-opacity ${
                            checked ? 'opacity-50' : ''
                          }`}
                        />
                      </button>
                      {/* 选中标记 */}
                      <motion.button
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        onClick={() => toggle(row.id)}
                        className={`absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors ${
                          checked
                            ? 'border-[#7c81d8] bg-[#7c81d8] text-white'
                            : 'border-white bg-black/30 text-transparent'
                        }`}
                        aria-label={checked ? '取消选择' : '选择恢复'}
                      >
                        <Check size={11} strokeWidth={3} />
                      </motion.button>
                      {/* 底部信息条 */}
                      <div className="absolute inset-x-0 bottom-0 rounded-b-xl bg-gradient-to-t from-black/60 to-transparent px-1.5 pb-1 pt-3">
                        <p className="truncate text-[8px] font-medium text-white/90">
                          {row.colorName}
                        </p>
                        <p className={`text-[8px] font-semibold ${isLastDay ? 'text-[#ffb088]' : 'text-white/70'}`}>
                          {fmtDeleted(row.deletedAt)} · 还剩{remain}天
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* 底部操作栏 */}
            <div className="mt-3 space-y-2 border-t border-black/5 pt-3">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => {
                    if (selected.size === rows.length) setSelected(new Set());
                    else setSelected(new Set(rows.map((r) => r.id)));
                  }}
                  className="text-[11px] font-semibold text-[#7c81d8]"
                >
                  {selected.size === rows.length && rows.length > 0 ? '取消全选' : '全选'}
                </button>
                <span className="text-[10px] font-medium opacity-50">
                  共 {rows.length} 张{selected.size > 0 ? ` · 已选 ${selected.size}` : ''}
                </span>
              </div>

              {confirmEmpty ? (
                <div className="flex items-center gap-2 rounded-xl bg-[#fdeaea] px-3 py-2">
                  <AlertTriangle size={14} className="shrink-0 text-[#d65f5f]" />
                  <p className="flex-1 text-[10px] font-medium text-[#d65f5f]">
                    清空后无法恢复，确定？
                  </p>
                  <Button size="small" onClick={() => setConfirmEmpty(false)}>取消</Button>
                  <Button
                    size="small"
                    type="primary"
                    loading={emptyMut.isPending}
                    onClick={handleEmpty}
                  >
                    确定
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button
                    block
                    icon={<RotateCcw size={13} />}
                    disabled={selected.size === 0}
                    loading={restoreManyMut.isPending}
                    onClick={handleRestoreMany}
                  >
                    恢复{selected.size > 0 ? ` ${selected.size} 张` : ''}
                  </Button>
                  <Button
                    block
                    icon={<Trash2 size={13} />}
                    disabled={emptyMut.isPending}
                    onClick={() => setConfirmEmpty(true)}
                  >
                    清空
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
}
