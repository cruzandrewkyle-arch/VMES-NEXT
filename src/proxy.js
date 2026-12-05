// src/proxy.js
import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export async function proxy(request) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Always use getUser() here, not getSession(): it re-validates the token.
  const { data: { user } } = await supabase.auth.getUser()
  const { pathname } = request.nextUrl

  const redirect = (path) => {
    const url = request.nextUrl.clone()
    url.pathname = path
    url.search = ''
    const res = NextResponse.redirect(url)
    // keep any refreshed auth cookies on the redirect
    response.cookies.getAll().forEach((c) => res.cookies.set(c))
    return res
  }

  const isAdminRoute = pathname.startsWith('/admin')
  const isAuthRoute = pathname === '/login' || pathname === '/register'
  const isProtected = isAdminRoute || pathname === '/verify-id' || pathname.startsWith('/orders') || pathname.startsWith('/reserve')

  // Guests: allowed on public pages, blocked from protected ones
  if (!user) {
    return isProtected ? redirect('/login') : response
  }

  if (isAdminRoute) return response

  // Signed in: look up role and status
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, status')
    .eq('id', user.id)
    .single()

  // Deactivated or missing profile: sign out
  if (!profile || profile.status !== 'active') {
    await supabase.auth.signOut()
    return redirect('/login')
  }

  const isAdmin = profile.role === 'admin'

  if (isAuthRoute) return redirect(isAdmin ? '/admin' : '/')
  if (pathname === '/verify-id' && isAdmin) return redirect('/admin')
  if (isAdminRoute && !isAdmin) return redirect('/')
  if (isAdmin && pathname === '/') return redirect('/admin')

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|gif)$).*)'],
}