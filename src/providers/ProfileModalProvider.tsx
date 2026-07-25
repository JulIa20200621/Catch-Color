import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import UserHomeModal from '@/components/UserHomeModal';

interface ProfileModalContextValue {
  /** 打开指定用户的主页弹窗 */
  openProfile: (userId: number) => void;
}

const ProfileModalContext = createContext<ProfileModalContextValue | null>(null);

/**
 * 全局个人主页弹窗 Provider。
 * 包裹在应用根部，使任意位置的头像都能通过 `openProfile(userId)` 打开主页。
 */
export function ProfileModalProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<number | null>(null);

  const openProfile = useCallback((id: number) => {
    setUserId(id);
  }, []);

  const close = useCallback(() => {
    setUserId(null);
  }, []);

  return (
    <ProfileModalContext.Provider value={{ openProfile }}>
      {children}
      {userId !== null && (
        <UserHomeModal userId={userId} onClose={close} />
      )}
    </ProfileModalContext.Provider>
  );
}

/** 在任意组件中调用 openProfile(userId) 打开个人主页弹窗 */
export function useProfileModal(): ProfileModalContextValue {
  const ctx = useContext(ProfileModalContext);
  if (!ctx) {
    throw new Error('useProfileModal 必须在 ProfileModalProvider 内部使用');
  }
  return ctx;
}
