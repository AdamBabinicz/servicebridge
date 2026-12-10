import { ImageResponse } from 'next/og'

export const alt = 'ServiceBridge - Open Agentic Web Service Broker'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
          background: 'linear-gradient(135deg, #0b1220 0%, #111c33 55%, #0f172a 100%)',
          color: '#f8fafc',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            <svg width='56' height='56' viewBox='0 0 32 32' fill='none'>
              <rect width='32' height='32' rx='8' fill='#0f172a' />
              <rect x='0.75' y='0.75' width='30.5' height='30.5' rx='7.25' stroke='#334155' strokeWidth='1.5' />
              <path d='M6.5 21.5H25.5' stroke='#475569' strokeWidth='1.75' strokeLinecap='round' />
              <path d='M8.5 18C10.5 10.5 21.5 10.5 23.5 18' stroke='#38bdf8' strokeWidth='2.5' strokeLinecap='round' />
              <path d='M12.5 13.8V21.5M19.5 13.8V21.5' stroke='#38bdf8' strokeWidth='1.5' strokeLinecap='round' strokeOpacity='0.75' />
              <rect x='4.75' y='16.25' width='6' height='6' rx='1.5' fill='#f8fafc' />
              <circle cx='24' cy='19' r='3.25' fill='#34d399' />
            </svg>
            <span style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.02em' }}>ServiceBridge</span>
          </div>
          <div style={{ display: 'flex', padding: '8px 18px', borderRadius: '999px', border: '1px solid #334155', background: 'rgba(56, 189, 248, 0.12)', color: '#7dd3fc', fontSize: 20, fontWeight: 600 }}>
            Open Agentic Web MVP 0.3
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '980px' }}>
          <div style={{ display: 'flex', fontSize: 54, fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.03em' }}>
            Verifiable Service Quotes From Ordinary Websites
          </div>
          <div style={{ display: 'flex', fontSize: 27, lineHeight: 1.4, color: '#cbd5e1' }}>
            Turns public small-business price lists into deterministic quotes with verbatim source citations, robots.txt checks, and consent-first P2P localization.
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '16px' }}>
            <div style={{ display: 'flex', padding: '10px 18px', borderRadius: '10px', background: '#1e293b', border: '1px solid #334155', fontSize: 20, color: '#e2e8f0' }}>
              Zero-Key + BYOK / Mozilla Otari
            </div>
            <div style={{ display: 'flex', padding: '10px 18px', borderRadius: '10px', background: '#1e293b', border: '1px solid #334155', fontSize: 20, color: '#34d399' }}>
              Deterministic Math + Provenance
            </div>
          </div>
          <div style={{ display: 'flex', fontSize: 20, color: '#94a3b8' }}>
            servicebridge-zeta.vercel.app
          </div>
        </div>
      </div>
    ),
    size,
  )
}
