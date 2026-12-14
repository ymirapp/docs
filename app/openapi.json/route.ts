import { spec } from '@/openapi/index.mjs';

export const dynamic = 'force-static';

export function GET() {
  return Response.json(spec, { headers: { 'Content-Disposition': 'attachment; filename="ymir.openapi.json"' } });
}
