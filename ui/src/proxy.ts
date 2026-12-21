import { NextResponse, type NextRequest } from "next/server"

/**
 * First line of defence for the app pages: no session cookie, no app (go to
 * the login page). It only checks that a cookie exists; the API validates it
 * on every request and answers 401 if it is stale, which also lands on /login.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has("disha_session")) return NextResponse.next()
  const login = new URL("/login", request.url)
  login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search)
  return NextResponse.redirect(login)
}

export const config = {
  matcher: ["/app/:path*"],
}
