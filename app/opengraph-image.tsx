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
          padding: '48px 56px',
          background: 'linear-gradient(135deg, #0b1220 0%, #111c33 55%, #0f172a 100%)',
          color: '#f8fafc',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <svg width='52' height='52' viewBox='0 0 32 32' fill='none'>
              <rect width='32' height='32' rx='8' fill='#0f172a' />
              <rect x='0.75' y='0.75' width='30.5' height='30.5' rx='7.25' stroke='#334155' strokeWidth='1.5' />
              <path d='M6.5 21.5H25.5' stroke='#475569' strokeWidth='1.75' strokeLinecap='round' />
              <path d='M8.5 18C10.5 10.5 21.5 10.5 23.5 18' stroke='#38bdf8' strokeWidth='2.5' strokeLinecap='round' />
              <path d='M12.5 13.8V21.5M19.5 13.8V21.5' stroke='#38bdf8' strokeWidth='1.5' strokeLinecap='round' strokeOpacity='0.75' />
              <rect x='4.75' y='16.25' width='6' height='6' rx='1.5' fill='#f8fafc' />
              <circle cx='24' cy='19' r='3.25' fill='#34d399' />
            </svg>
            <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.02em' }}>ServiceBridge</span>
          </div>
          <div style={{ display: 'flex', padding: '8px 18px', borderRadius: '999px', border: '1px solid #334155', background: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc', fontSize: 20, fontWeight: 600 }}>
            Open Agentic Web MVP 0.3
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '40px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', width: '630px' }}>
            <div style={{ display: 'flex', fontSize: 52, fontWeight: 700, lineHeight: 1.12, letterSpacing: '-0.03em' }}>
              Verifiable Service Quotes From Ordinary Websites
            </div>
            <div style={{ display: 'flex', fontSize: 25, lineHeight: 1.38, color: '#cbd5e1' }}>
              Turns public small-business price lists into deterministic quotes with verbatim source citations, robots.txt checks, and consent-first P2P localization.
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', width: '410px', padding: '26px', borderRadius: '20px', background: 'rgba(15, 23, 42, 0.9)', border: '1.5px solid #334155' }}>
            <svg width='358' height='132' viewBox='0 0 358 132' fill='none'>
              <rect x='4' y='24' width='96' height='84' rx='12' fill='#1e293b' stroke='#475569' strokeWidth='2' />
              <rect x='18' y='40' width='44' height='9' rx='4' fill='#f8fafc' />
              <rect x='18' y='58' width='68' height='7' rx='3.5' fill='#94a3b8' />
              <rect x='18' y='73' width='52' height='7' rx='3.5' fill='#64748b' />
              <rect x='18' y='88' width='36' height='7' rx='3.5' fill='#38bdf8' />
              <path d='M104 88H252' stroke='#334155' strokeWidth='3' strokeLinecap='round' />
              <path d='M110 84C138 22 218 22 246 84' stroke='#38bdf8' strokeWidth='6' strokeLinecap='round' />
              <path d='M144 46V88M178 36V88M212 46V88' stroke='#38bdf8' strokeWidth='3' strokeLinecap='round' strokeOpacity='0.65' />
              <circle cx='298' cy='66' r='42' fill='#0f172a' stroke='#34d399' strokeWidth='2.5' />
              <path d='M280 56L298 84L316 56H280Z' stroke='#7dd3fc' strokeWidth='2.5' strokeLinejoin='round' />
              <circle cx='280' cy='56' r='8' fill='#38bdf8' />
              <circle cx='316' cy='56' r='8' fill='#38bdf8' />
              <circle cx='298' cy='84' r='10' fill='#34d399' />
            </svg>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', padding: '10px 14px', borderRadius: '10px', background: '#1e293b', border: '1px solid #334155', fontSize: 19, color: '#e2e8f0' }}>
                Zero-Key Mode + Mozilla Otari BYOK
              </div>
              <div style={{ display: 'flex', padding: '10px 14px', borderRadius: '10px', background: '#1e293b', border: '1px solid #334155', fontSize: 19, color: '#34d399' }}>
                Deterministic Math + Provenance
              </div>
              <div style={{ display: 'flex', padding: '10px 14px', borderRadius: '10px', background: '#1e293b', border: '1px solid #334155', fontSize: 19, color: '#7dd3fc' }}>
                robots.txt + Consent Card P2P
              </div>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 20, color: '#94a3b8' }}>
          <span>Open Agentic Web Challenge · MIT Open Source</span>
          <span>servicebridge-zeta.vercel.app</span>
        </div>
      </div>
    ),
    size,
  )
}
