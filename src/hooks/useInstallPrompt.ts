import { useEffect, useState } from 'react';

/**
 * 浏览器触发的「可安装」事件（Android Chrome / Edge）。
 * Chrome 文档未导出该类型，这里自行声明。
 */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type Platform = 'android' | 'ios' | 'other';

function detectPlatform(): Platform {
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'other';
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export interface InstallState {
  /** 是否已经以「已安装」模式运行（standalone） */
  installed: boolean;
  /** 是否可以触发原生安装弹窗（Android Chrome 捕获到 beforeinstallprompt） */
  canPrompt: boolean;
  /** 平台类型，用于决定引导文案 */
  platform: Platform;
  /** 触发原生安装弹窗；返回用户是否接受 */
  promptInstall: () => Promise<boolean>;
}

/**
 * PWA 安装引导：
 * - Android：监听 beforeinstallprompt，保存事件供用户点击「安装」时调用
 * - iOS：Safari 不支持 beforeinstallprompt，只能靠 useInstallPrompt 返回的 platform=ios
 *   让 UI 显示「分享 → 添加到主屏幕」的图文引导
 */
export function useInstallPrompt(): InstallState {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(isStandalone);
  const [platform] = useState<Platform>(detectPlatform);

  useEffect(() => {
    if (isStandalone()) {
      setInstalled(true);
      return;
    }
    const onBefore = (e: Event) => {
      e.preventDefault(); // 阻止 Chrome 自动弹小条，改由我们的按钮触发
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener('beforeinstallprompt', onBefore);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBefore);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = async (): Promise<boolean> => {
    if (!deferred) return false;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    setDeferred(null);
    return choice.outcome === 'accepted';
  };

  return {
    installed,
    canPrompt: !!deferred,
    platform,
    promptInstall,
  };
}
