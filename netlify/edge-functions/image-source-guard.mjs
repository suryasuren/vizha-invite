const publicImage =
  /^\/assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*\.(?:avif|gif|jpe?g|png|svg|webp)$/;

// The native Netlify Image CDN does not apply Next's images.localPatterns.
export default function imageSourceGuard(request) {
  const sources = new URL(request.url).searchParams.getAll("url");
  if (sources.length === 1 && publicImage.test(sources[0])) return;
  return new Response(null, {
    status: 400,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Vizha-Image-Policy": "public-assets-only",
    },
  });
}

export const config = {
  path: [
    "/_next/image",
    "/_next/image/",
    "/.netlify/images",
    "/.netlify/images/",
  ],
};
