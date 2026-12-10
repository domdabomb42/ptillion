// Vercel does not turn files that start with an underscore into functions.
// The worker trusts CF-Connecting-IP, which Cloudflare sets itself. On Vercel
// nothing sets it, so a caller could send any value. This adapter replaces it
// with the address Vercel reports.

const TRUSTED_HEADER = 'CF-Connecting-IP';
const MAX_ADDRESS_LENGTH = 64;

/** The caller's address as Vercel reports it: x-forwarded-for's first hop, else x-real-ip, else null. */
export function clientAddress(headers) {
  const firstHop = headers.get('x-forwarded-for')?.split(',')[0].trim();
  const address = firstHop || headers.get('x-real-ip')?.trim() || '';
  return address ? address.slice(0, MAX_ADDRESS_LENGTH) : null;
}

/** A copy of the request for `url` whose CF-Connecting-IP is set here and nowhere else. */
export function withClientAddress(request, url) {
  const forwarded = new Request(url, request);
  forwarded.headers.delete(TRUSTED_HEADER);
  const address = clientAddress(forwarded.headers);
  if (address) forwarded.headers.set(TRUSTED_HEADER, address);
  return forwarded;
}
