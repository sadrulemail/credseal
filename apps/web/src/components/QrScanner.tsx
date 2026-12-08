import QrScannerLib from 'qr-scanner';
import { useEffect, useRef, useState } from 'react';
import { Alert } from './ui';

/** Live camera QR scanning. Calls `onResult` once with the first code it reads. */
export function QrScanner({ onResult }: { onResult: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);
  const handler = useRef(onResult);

  useEffect(() => {
    handler.current = onResult;
  }, [onResult]);

  useEffect(() => {
    if (!video.current) return;
    const scanner = new QrScannerLib(
      video.current,
      (result) => {
        if (done.current) return;
        done.current = true;
        handler.current(result.data);
      },
      {
        highlightScanRegion: true,
        highlightCodeOutline: true,
        preferredCamera: 'environment',
        returnDetailedScanResult: true,
      },
    );
    scanner
      .start()
      .catch(() =>
        setError('The camera could not be started. Allow camera access, or enter the code instead.'),
      );
    return () => {
      scanner.stop();
      scanner.destroy();
    };
  }, []);

  return (
    <div>
      <div className="relative overflow-hidden rounded-xl bg-slate-900">
        <video ref={video} className="aspect-square w-full object-cover" muted playsInline />
      </div>
      {error && (
        <Alert tone="warning" className="mt-3">
          {error}
        </Alert>
      )}
    </div>
  );
}
