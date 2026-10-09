'use client';

import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import ReferralDashboard from '@/components/ReferralDashboard';

export default function InvitePage() {
  const router = useRouter();
  const { session, isLoading } = useAuthSession();

  if (isLoading) return null;

  if (!session) {
    router.replace('/login');
    return null;
  }

  return (
    <div className="min-h-screen pb-24 lg:pb-8 lg:pl-20 bg-canvas text-ink">
      <div className="max-w-lg mx-auto px-4 pt-6 space-y-4">
        <h1 className="text-title font-semibold">Invitar</h1>
        <ReferralDashboard />
      </div>
    </div>
  );
}
