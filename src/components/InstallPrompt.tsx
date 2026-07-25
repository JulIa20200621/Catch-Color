import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Share, Plus } from 'lucide-react';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';

/** 用户点「关闭」后，7 天内不再弹出安装引导 */
const DISMISS_KEY = 'pwa-install-dismissed';
const DISMISS_TTL = 7 * 24 * 60 * 60 * 1000;

/**
 * PWA 安装引导：
 * - Android Chrome：捕获 beforeinstallprompt，点「安装」触发原生弹窗
 * - iOS Safari：不支持自动提示，点「安装」弹出图文步骤（分享 → 添加到主屏幕）
 * - 已安装（standalone 模式）或 7 天内关闭过：不显示
 */
export default function InstallPrompt() {
  const { installed, canPrompt, platform, promptInstall } = useInstallPrompt();
  const [show, setShow] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (installed) return;
    // Android 需要捕获到 beforeinstallprompt；iOS 始终展示手动引导入口
    const androidReady = platform === 'android' && canPrompt;
    const iosReady = platform === 'ios';
    if (!androidReady && !iosReady) return;
    // 7 天内关闭过就不再弹
    const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0);
    if (Date.now() - dismissedAt < DISMISS_TTL) return;
    // 延迟 5 秒，避免一进来就打扰
    const t = setTimeout(() => setShow(true), 5000);
    return () => clearTimeout(t);
  }, [installed, canPrompt, platform]);

  const dismiss = () => {
    setShow(false);
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
  };

  const handleInstall = async () => {
    if (platform === 'ios') {
      setShowIOSGuide(true);
    } else {
      const accepted = await promptInstall();
      if (accepted) {
        setShow(false);
      }
    }
  };

  return (
    <>
      <AnimatePresence>
        {show && (
          <motion.div
            initial={{ y: 90, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 90, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            className="absolute bottom-24 left-3 right-3 z-40 flex items-center gap-3 rounded-2xl bg-[#3b3b3e] p-3 shadow-float"
          >
            <img src="/logo-192.png" alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold text-white">添加到主屏幕</p>
              <p className="truncate text-[10px] text-white/70">像 App 一样打开 Color Catch</p>
            </div>
            <button
              onClick={handleInstall}
              className="shrink-0 rounded-full bg-[#7c81d8] px-3.5 py-1.5 text-[11px] font-bold text-white transition-transform active:scale-95"
            >
              安装
            </button>
            <button onClick={dismiss} className="shrink-0 text-white/50 transition-transform active:scale-90" aria-label="关闭">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* iOS 图文引导：Safari 不支持自动安装提示 */}
      <AnimatePresence>
        {showIOSGuide && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/40 px-8"
            onClick={() => setShowIOSGuide(false)}
          >
            <motion.div
              initial={{ scale: 0.85, y: 30, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.85, y: 30, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[300px] rounded-[24px] bg-[#fdfbf2] p-6 text-center shadow-float"
            >
              <img src="/logo.png" alt="" className="mx-auto mb-3 h-14 w-14 rounded-[16px] object-cover shadow-sm" />
              <p className="font-round text-base font-bold text-[#3b3b3e]">添加到主屏幕</p>
              <p className="mt-2 text-[12px] leading-relaxed text-[#6b6b70]">iOS 需要 2 步操作：</p>
              <div className="mt-3 space-y-2 text-left">
                <div className="flex items-center gap-2.5 rounded-xl bg-white/60 p-2.5">
                  <Share size={16} className="shrink-0 text-[#7c81d8]" />
                  <span className="text-[11px] font-medium text-[#3b3b3e]">
                    点击 Safari 底部的「分享」按钮
                  </span>
                </div>
                <div className="flex items-center gap-2.5 rounded-xl bg-white/60 p-2.5">
                  <Plus size={16} className="shrink-0 text-[#7c81d8]" />
                  <span className="text-[11px] font-medium text-[#3b3b3e]">
                    选择「添加到主屏幕」
                  </span>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowIOSGuide(false);
                  dismiss();
                }}
                className="mt-4 w-full rounded-full bg-[#3b3b3e] py-2.5 text-[12px] font-bold text-white transition-transform active:scale-95"
              >
                知道了
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
