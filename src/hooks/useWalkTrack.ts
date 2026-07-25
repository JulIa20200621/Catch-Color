import { useEffect, useRef, useState } from 'react';
import { trpc } from '@/providers/trpc';

interface TrackPointInput {
  lat: number;
  lng: number;
  takenAt: Date;
}

/** 散步 GPS：watchPosition 持续记录轨迹，攒够一批就上报云端 */
export function useWalkTrack(enabled: boolean) {
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [granted, setGranted] = useState(false);
  const bufferRef = useRef<TrackPointInput[]>([]);

  const appendTrack = trpc.track.append.useMutation();
  const mutateRef = useRef(appendTrack.mutate);
  mutateRef.current = appendTrack.mutate;

  useEffect(() => {
    if (!enabled || !navigator.geolocation) return;

    const flush = () => {
      const pts = bufferRef.current;
      if (pts.length === 0) return;
      bufferRef.current = [];
      mutateRef.current({ points: pts });
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const p = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          takenAt: new Date(),
        };
        setGranted(true);
        setPosition({ lat: p.lat, lng: p.lng });
        bufferRef.current.push(p);
        if (bufferRef.current.length >= 6) flush();
      },
      () => setGranted(false),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
      flush();
    };
  }, [enabled]);

  return { position, granted };
}
