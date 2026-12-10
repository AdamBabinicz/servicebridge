import { ImageResponse } from 'next/og'

export const size = { width: 192, height: 192 }
export const contentType = 'image/png'

export default function AndroidIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent' }}>
        <svg width='192' height='192' viewBox='0 0 32 32' fill='none'>
          <rect width='32' height='32' rx='8' fill='#0f172a' />
          <rect x='0.75' y='0.75' width='30.5' height='30.5' rx='7.25' stroke='#334155' strokeWidth='1.5' />
          <path d='M6.5 21.5H25.5' stroke='#475569' strokeWidth='1.75' strokeLinecap='round' />
          <path d='M8.5 18C10.5 10.5 21.5 10.5 23.5 18' stroke='#38bdf8' strokeWidth='2.5' strokeLinecap='round' />
          <path d='M12.5 13.8V21.5M19.5 13.8V21.5' stroke='#38bdf8' strokeWidth='1.5' strokeLinecap='round' strokeOpacity='0.75' />
          <rect x='4.75' y='16.25' width='6' height='6' rx='1.5' fill='#f8fafc' />
          <circle cx='24' cy='19' r='3.25' fill='#34d399' />
        </svg>
      </div>
    ),
    size,
  )
}
