import { useEffect, useRef, useState } from 'react';

/** 真相机：getUserMedia 实时取景；权限被拒或环境不支持时回退到练习模式 */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [torch, setTorch] = useState(false);
  const [resumeVersion, setResumeVersion] = useState(0);

  // Android WebView 可能在前后台切换后保留“假活”的视频轨道；恢复时重建流。
  useEffect(() => {
    let resumeTimer: number | null = null;
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (resumeTimer !== null) window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(() => {
        setResumeVersion((version) => version + 1);
        resumeTimer = null;
      }, 250);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      if (resumeTimer !== null) window.clearTimeout(resumeTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('当前环境不支持相机');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          // 3:4 竖版流：利用 4:3 传感器的更大视野（比 9:16 宽约 33%），
          // 同时与取景器容器比例接近，object-cover 裁切最小
          video: {
            facingMode: facing,
            width: { ideal: 1080 },
            height: { ideal: 1440 },
            aspectRatio: { ideal: 3 / 4 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        setReady(true);
        setError(null);
      } catch {
        if (!cancelled) {
          setReady(false);
          setError('相机不可用，进入练习模式');
        }
      }
    }

    start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setReady(false);
      setTorch(false);
    };
  }, [facing, resumeVersion]);

  const switchFacing = () =>
    setFacing((f) => (f === 'environment' ? 'user' : 'environment'));

  /** 尝试切换闪光灯（torch），不支持的设备返回 false */
  const toggleTorch = async (): Promise<boolean> => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return false;
    try {
      await track.applyConstraints({
        // @ts-expect-error torch 不在标准类型里，Chrome/Android 支持
        advanced: [{ torch: !torch }],
      });
      setTorch((t) => !t);
      return true;
    } catch {
      return false;
    }
  };

  return { videoRef, ready, error, facing, torch, switchFacing, toggleTorch };
}
