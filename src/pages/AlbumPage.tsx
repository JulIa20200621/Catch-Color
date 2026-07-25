import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, LayoutGrid, Trash2 } from 'lucide-react';
import { Tabs, Drawer, Notification } from 'animal-island-ui';
import PhotoCard from '@/components/PhotoCard';
import PhotoThumb from '@/components/PhotoThumb';
import PhotoDetail from '@/components/PhotoDetail';
import AnimalIcon from '@/components/AnimalIcon';
import MapPanel from '@/components/MapPanel';
import CollageMaker from '@/components/CollageMaker';
import { type EnrichedPhoto } from '@/data/photos';
import { albumRepresentative } from '@/data/animals';
import { COLORS, getColor } from '@/data/colors';
import { usePhotos } from '@/hooks/usePhotos';
import { trpc } from '@/providers/trpc';

const SCROLL_H = 'h-[calc(100dvh-210px)] sm:h-[630px]';

/** 多选角标 */
function SelectBadge({ on }: { on: boolean }) {
  return (
    <span
      className={`absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
        on ? 'border-[#7c81d8] bg-[#7c81d8] text-white' : 'border-white/90 bg-black/20'
      }`}
    >
      {on && <Check size={11} strokeWidth={3} />}
    </span>
  );
}

export default function AlbumPage() {
  const [selected, setSelected] = useState<EnrichedPhoto | null>(null);
  const [colorFilter, setColorFilter] = useState<string | null>(null);
  const [collageOpen, setCollageOpen] = useState(false);
  const { photos: enrichedPhotos, isLoading, invalidate } = usePhotos();

  /* 多选删除 */
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const removeMany = trpc.photos.removeMany.useMutation({
    onSuccess: (res) => {
      invalidate();
      setSelectedIds(new Set());
      setSelectMode(false);
      Notification.success({ message: `已删除 ${res.count} 张照片`, position: 'top' });
    },
  });
  const toggleSelect = (id: number) =>
    setSelectedIds((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const onPhotoClick = (p: EnrichedPhoto) => {
    if (selectMode) toggleSelect(p.id);
    else setSelected(p);
  };
  const exitSelect = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const byDate = useMemo(() => {
    const groups = new Map<string, EnrichedPhoto[]>();
    for (const p of enrichedPhotos) {
      const key = p.date.replace('-', '.');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(p);
    }
    return [...groups.entries()];
  }, [enrichedPhotos]);

  const photosOfColor = colorFilter ? enrichedPhotos.filter((p) => p.colorId === colorFilter) : [];

  /* 多选开关（放在各 Tab 内容区顶部） */
  const selectToggle = (
    <div className="flex justify-end px-2 pt-2">
      <button
        onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
        className={`rounded-full px-3 py-1 font-round text-[11px] font-semibold transition-colors ${
          selectMode ? 'bg-[#3b3b3e] text-white' : 'bg-white/70 text-[#6b6b70] shadow-book'
        }`}
      >
        {selectMode ? '取消' : '选择'}
      </button>
    </div>
  );

  return (
    <div className="relative flex h-full flex-col pb-24 pt-2">
      {/* Tabs 顶格居中，两边无留白 */}
      <div className="flex-1">
        <Tabs
          className="tabs-nowrap tabs-center"
          onChange={(key) => {
            if (key === 'map') exitSelect();
          }}
          items={[
            {
              key: 'color',
              label: '按颜色',
              children: (
                <div className={`${SCROLL_H} overflow-y-auto no-scrollbar`}>
                  {selectToggle}
                  <div className="grid grid-cols-3 gap-x-2 gap-y-5 px-2 pt-1">
                    {COLORS.map((c, i) => {
                      const a = albumRepresentative(c.id);
                      if (!a) return null;
                      const count = enrichedPhotos.filter((p) => p.colorId === c.id).length;
                      return (
                        <motion.button
                          key={c.id}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.03, duration: 0.3 }}
                          whileTap={{ scale: 0.94 }}
                          onClick={() => setColorFilter(c.id)}
                          className="flex flex-col items-center"
                        >
                          <motion.span
                            animate={{ y: [0, -3, 0] }}
                            transition={{ repeat: Infinity, duration: 2.8, delay: i * 0.2, ease: 'easeInOut' }}
                            className="relative flex h-20 w-20 items-center justify-center"
                          >
                            <AnimalIcon animal={a} size={72} />
                          </motion.span>
                          <p className="mt-2 font-round text-[11px] font-semibold text-[#3b3b3e]">{c.name}</p>
                          <p className="text-[9px] font-medium text-[#9d9da2]">
                            {a.name} · {count} 张
                          </p>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              ),
            },
            {
              key: 'date',
              label: '按日期',
              children: (
                <div className={`${SCROLL_H} space-y-5 overflow-y-auto px-2 no-scrollbar`}>
                  {selectToggle}
                  {/* 手机相册式：按日期分组 + 统一方格 */}
                  {isLoading && (
                    <p className="py-16 text-center text-[12px] font-medium text-[#9d9da2]">
                      正在打开你的云端相册…
                    </p>
                  )}
                  {byDate.map(([date, photos]) => (
                    <section key={date}>
                      <p className="px-1 font-round text-[13px] font-semibold text-[#3b3b3e]">{date}</p>
                      <div className="mt-2 grid grid-cols-4 gap-1.5">
                        {photos.map((p, i) => (
                          <motion.button
                            key={p.id}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: i * 0.02 }}
                            whileTap={{ scale: 0.94 }}
                            onClick={() => onPhotoClick(p)}
                            className="relative"
                          >
                            <PhotoThumb photo={p} className="aspect-square w-full rounded-lg shadow-book" />
                            {selectMode && <SelectBadge on={selectedIds.has(p.id)} />}
                          </motion.button>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ),
            },
            {
              key: 'gallery',
              label: '画廊',
              children: (
                <div className={`${SCROLL_H} overflow-y-auto px-2 no-scrollbar`}>
                  {selectToggle}
                  {/* 拼接图入口 */}
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setCollageOpen(true)}
                    className="mb-3 flex w-full items-center justify-center gap-2 rounded-[20px] bg-white/70 py-3 font-round text-[12px] font-semibold text-[#3b3b3e] shadow-book"
                  >
                    <LayoutGrid size={15} className="text-[#7c81d8]" />
                    拼接工坊 · 把颜色拼成一张大图
                  </motion.button>
                  <div className="grid grid-cols-4 gap-2">
                    {enrichedPhotos.map((p, i) => (
                      <motion.button
                        key={p.id}
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: i * 0.02, duration: 0.25 }}
                        whileTap={{ scale: 0.94 }}
                        onClick={() => onPhotoClick(p)}
                        className="relative"
                      >
                        <PhotoThumb photo={p} className="aspect-square w-full rounded-lg shadow-book" />
                        <span className="absolute bottom-1 left-1.5 font-round text-[8px] font-semibold tracking-wide text-white/90 drop-shadow-sm">
                          {p.date.replace('-', '.')}
                        </span>
                        {selectMode && <SelectBadge on={selectedIds.has(p.id)} />}
                      </motion.button>
                    ))}
                  </div>
                </div>
              ),
            },
            {
              key: 'map',
              label: '地图',
              children: (
                <div className={`${SCROLL_H} overflow-y-auto px-2 no-scrollbar pt-3`}>
                  <MapPanel />
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* 某只动物（颜色）的照片列表 */}
      <Drawer
        open={colorFilter !== null}
        placement="bottom"
        height="70%"
        className="phone-drawer"
        title={colorFilter ? `${getColor(colorFilter).name} · ${albumRepresentative(colorFilter)?.name ?? ''}` : undefined}
        onClose={() => setColorFilter(null)}
      >
        <div className="grid grid-cols-3 gap-x-2 gap-y-6 pb-6">
          {photosOfColor.map((p, i) => (
            <div key={p.id} className="relative">
              <PhotoCard
                photo={p}
                index={i}
                onClick={() => {
                  if (selectMode) {
                    toggleSelect(p.id);
                  } else {
                    setColorFilter(null);
                    setSelected(p);
                  }
                }}
              />
              {selectMode && <SelectBadge on={selectedIds.has(p.id)} />}
            </div>
          ))}
          {photosOfColor.length === 0 && (
            <p className="col-span-3 py-8 text-center text-[12px] font-medium opacity-60">
              这个颜色还没有照片，去拍一张吧 📷
            </p>
          )}
        </div>
      </Drawer>

      {/* 多选操作栏 */}
      <AnimatePresence>
        {selectMode && selectedIds.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="absolute bottom-24 left-4 right-4 z-40 flex items-center justify-between rounded-[20px] bg-[#3b3b3e] px-5 py-3 shadow-float"
          >
            <span className="font-round text-[12px] font-semibold text-white">已选 {selectedIds.size} 张</span>
            <button
              onClick={() => removeMany.mutate({ ids: [...selectedIds] })}
              disabled={removeMany.isPending}
              className="flex items-center gap-1.5 rounded-full bg-[#d65f5f] px-4 py-1.5 font-round text-[12px] font-semibold text-white"
            >
              <Trash2 size={13} />
              {removeMany.isPending ? '删除中…' : '删除'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 全屏照片详情 */}
      <AnimatePresence>
        {selected && <PhotoDetail photo={selected} photos={enrichedPhotos} onPhotoChange={setSelected} onClose={() => setSelected(null)} />}
      </AnimatePresence>

      {/* 拼接工坊 */}
      <AnimatePresence>
        {collageOpen && <CollageMaker onClose={() => setCollageOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
