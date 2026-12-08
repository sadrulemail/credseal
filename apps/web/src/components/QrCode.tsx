import QRCode from 'qrcode';
import { useMemo } from 'react';

/** A QR code drawn as one SVG path: crisp at any size and in print. */
export function QrCode({
  value,
  className,
  color = '#0b1b3a',
  title = 'QR code',
}: {
  value: string;
  className?: string;
  color?: string;
  title?: string;
}) {
  const { size, path } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const { size: n, data } = qr.modules;
    let d = '';
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        if (data[row * n + col]) d += `M${col} ${row}h1v1h-1z`;
      }
    }
    return { size: n, path: d };
  }, [value]);
  return (
    <svg
      viewBox={`-1 -1 ${size + 2} ${size + 2}`}
      className={className}
      role="img"
      aria-label={title}
      shapeRendering="crispEdges"
    >
      <rect x="-1" y="-1" width={size + 2} height={size + 2} fill="#fff" />
      <path d={path} fill={color} />
    </svg>
  );
}
