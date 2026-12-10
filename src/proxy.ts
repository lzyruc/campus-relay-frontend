import { type NextRequest, NextResponse, userAgent } from "next/server";

export function proxy(request: NextRequest) {
  const url = request.nextUrl;

  if (url.pathname !== "/" || url.searchParams.get("desktop") === "1") {
    return NextResponse.next();
  }

  const { device } = userAgent(request);
  if (device.type === "mobile" || device.type === "tablet") {
    const mobileUrl = url.clone();
    mobileUrl.pathname = "/mobile";
    return NextResponse.redirect(mobileUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/"],
};
