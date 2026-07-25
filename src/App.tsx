import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Cursor } from 'animal-island-ui';
import { Toaster } from 'sonner';
import BottomNavigation, { type TabKey } from '@/components/BottomNavigation';
import LoginPage from '@/pages/LoginPage';
import CameraPage from '@/pages/CameraPage';
import AlbumPage from '@/pages/AlbumPage';
import DiaryPage from '@/pages/DiaryPage';
import PartnerPage from '@/pages/PartnerPage';
import ProfilePage from '@/pages/ProfilePage';
import InstallPrompt from '@/components/InstallPrompt';
import { ProfileModalProvider } from '@/providers/ProfileModalProvider';
import { useAuth } from '@/hooks/useAuth';

const PAGES: Record<TabKey, React.ComponentType> = {
  camera: CameraPage,
  album: AlbumPage,
  diary: DiaryPage,
  partner: PartnerPage,
  profile: ProfilePage,
};

export default function App() {
  const { isAuthenticated, isLoading } = useAuth();
  const [tab, setTab] = useState<TabKey>('camera');
  const Page = PAGES[tab];

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#ddd3b8] py-0 sm:py-6">
      <Toaster position="top-center" richColors closeButton />
      {/* 手机外框（桌面端展示） */}
      <Cursor className="relative h-[100dvh] w-full overflow-hidden bg-[#f8f8f0] sm:h-[844px] sm:w-[390px] sm:rounded-[40px] sm:shadow-float sm:ring-1 sm:ring-black/5">

        {isLoading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 pt-9">
            <motion.img
              src="/logo.png"
              alt="Color Catch"
              animate={{ scale: [1, 1.08, 1] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
              className="h-16 w-16 rounded-[20px] object-cover shadow-float"
            />
            <p className="text-[12px] font-medium text-[#9d9da2]">正在进入 Color Catch…</p>
          </div>
        ) : !isAuthenticated ? (
          <div className="h-full pt-9">
            <LoginPage />
          </div>
        ) : (
          <ProfileModalProvider>
            <div className="relative h-full">
              <AnimatePresence mode="wait">
                <motion.div
                  key={tab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="h-full"
                >
                  <Page />
                </motion.div>
              </AnimatePresence>
            </div>
            <BottomNavigation active={tab} onChange={setTab} />
            <InstallPrompt />
          </ProfileModalProvider>
        )}
      </Cursor>
    </div>
  );
}
