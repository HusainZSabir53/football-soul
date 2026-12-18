export function Shirt({ size, fill, text, textFill, collar }: { size: number; fill: string; text: string; textFill: string; collar?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M22 6L11 10 3 22l8 6 5-4v34h32V24l5 4 8-6-8-12-11-4c-1.5 4.5-5 7-10 7s-8.5-2.5-10-7z" fill={fill} stroke="#17140F" strokeWidth="1.5" />
      {collar && <path d="M22 6c1.5 4.5 5 7 10 7s8.5-2.5 10-7" fill="none" stroke="#F1E9D8" strokeWidth="1.5" />}
      <text x="32" y="47" textAnchor="middle" fontFamily="var(--d), Impact, sans-serif" fontWeight="900" fontSize="24" fill={textFill}>{text}</text>
    </svg>
  )
}
