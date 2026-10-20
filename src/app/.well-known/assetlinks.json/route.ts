import { NextResponse } from 'next/server';
import { buildAssetLinks } from '@/lib/asset-links';

export const dynamic = 'force-dynamic';

const CACHE_CONTROL = 'public, max-age=3600';

export async function GET(): Promise<NextResponse> {
  const statements = buildAssetLinks({
    packageName: process.env.ANDROID_PACKAGE_NAME,
    fingerprints: process.env.ANDROID_SHA256_CERT_FINGERPRINTS,
  });

  if (!statements) {
    return new NextResponse(null, { status: 404 });
  }

  return NextResponse.json(statements, {
    headers: { 'Cache-Control': CACHE_CONTROL },
  });
}
