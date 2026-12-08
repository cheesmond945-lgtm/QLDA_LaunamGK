import React from 'react';

/**
 * Vietnamese auspicious cloud (mây cát tường), drawn tone-sur-tone:
 * a deep-red body with a thin warm-gold outline and curls.
 */
export default function AuspiciousCloud({
  className = '',
  style,
  fill = '#8E0F15',
  stroke = '#E9C38A',
  flip = false,
}: {
  className?: string;
  style?: React.CSSProperties;
  fill?: string;
  stroke?: string;
  flip?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 220 110"
      className={className}
      style={{ ...style, transform: `${style?.transform || ''} ${flip ? 'scaleX(-1)' : ''}`.trim() || undefined }}
      aria-hidden
    >
      <g fill={fill} stroke={stroke} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round">
        {/* body: three soft lobes on a long flowing base */}
        <path d="M8 92 C 30 92, 30 92, 44 92 C 22 90, 18 64, 40 60 C 38 40, 62 30, 78 44 C 82 18, 124 10, 136 40 C 150 26, 184 34, 178 60 C 198 60, 206 84, 188 92 C 196 92, 206 92, 214 92" />
      </g>
      <g fill="none" stroke={stroke} strokeWidth={2.2} strokeLinecap="round">
        {/* curls */}
        <path d="M112 74 C 98 74, 92 58, 104 50 C 114 44, 126 52, 122 62 C 119 69, 110 67, 110 61" />
        <path d="M60 80 C 50 80, 47 70, 54 66 C 60 63, 66 68, 63 73" />
        <path d="M164 80 C 172 80, 176 72, 170 68 C 165 65, 160 70, 163 74" />
        {/* inner echo line */}
        <path d="M50 88 C 90 86, 140 86, 182 88" opacity={0.55} />
      </g>
    </svg>
  );
}
