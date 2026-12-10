// ---------------------------------------------------------------------------
// The QR + code card the room scans. The QR is generated in the browser, so
// there is no third-party image service in the loop.
// ---------------------------------------------------------------------------
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { CopyCute, CheckCute } from '../icons'

export function JoinPanel({
  code,
  size = 'stage',
}: {
  code: string
  size?: 'stage' | 'panel'
}) {
  const [dataUrl, setDataUrl] = useState<string>('')
  const [copied, setCopied] = useState(false)
  const joinUrl = `${location.origin}/j/${code}`

  useEffect(() => {
    void QRCode.toDataURL(joinUrl, {
      width: 640,
      margin: 1,
      color: { dark: '#0b0a1aff', light: '#ffffffff' },
      errorCorrectionLevel: 'M',
    }).then(setDataUrl)
  }, [joinUrl])

  async function copy() {
    try {
      await navigator.clipboard.writeText(joinUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard blocked */
    }
  }

  const stage = size === 'stage'

  return (
    <div className={`glass rounded-xl2 ${stage ? 'p-6' : 'p-4'} text-center`}>
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR code to join poll ${code}`}
          className={`mx-auto rounded-2xl bg-white ${stage ? 'w-52 p-2.5' : 'w-32 p-2'}`}
        />
      ) : (
        <div className={`mx-auto animate-pulse rounded-2xl bg-white/10 ${stage ? 'h-52 w-52' : 'h-32 w-32'}`} />
      )}

      <p className={`mt-4 text-white/55 ${stage ? 'text-sm' : 'text-xs'}`}>
        Scan, or go to <span className="text-white/80">{location.host}</span> and enter
      </p>

      <div className={`code-chip mt-1 ${stage ? 'text-5xl' : 'text-2xl'}`}>{code}</div>

      <button onClick={copy} className="btn btn-ghost mt-4 w-full text-sm">
        {copied ? <CheckCute size={16} /> : <CopyCute size={16} />}
        {copied ? 'Link copied' : 'Copy join link'}
      </button>
    </div>
  )
}
