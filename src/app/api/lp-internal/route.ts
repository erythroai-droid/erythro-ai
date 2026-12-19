import { NextRequest, NextResponse } from 'next/server'
import { LP_INTERNAL_COOKIE, LP_INTERNAL_MAX_AGE, lpInternalCookieDomain } from '@/lib/lpInternalDevice'

/** Open once in each own browser: `/api/lp-internal` — stop logging this device and sending its Meta `Lead`, `?off=1` — undo. */
export async function GET(request: NextRequest) {
  const off = request.nextUrl.searchParams.has('off')
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(',')[0].trim()
  const message = off
    ? 'Метка снята: визиты с этого браузера снова попадают в Landing events, заявки — в пиксель Meta.'
    : 'Готово: визиты с этого браузера больше не попадают в Landing events, заявки — в пиксель Meta.'

  const response = new NextResponse(
    `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Landing events</title><p style="font:18px/1.5 sans-serif;max-width:32em;margin:15vh auto;padding:0 20px">${message}</p></html>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  )
  response.cookies.set(LP_INTERNAL_COOKIE, off ? '' : '1', {
    domain: lpInternalCookieDomain(host),
    path: '/',
    maxAge: off ? 0 : LP_INTERNAL_MAX_AGE,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  })
  return response
}
