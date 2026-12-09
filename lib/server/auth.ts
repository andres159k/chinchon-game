export function tokenFromRequest(req: Request): string {
  const header = req.headers.get('authorization') ?? '';
  return header.replace(/^Bearer\s+/i, '').trim();
}
