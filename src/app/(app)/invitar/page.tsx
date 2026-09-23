'use client';

import { useRouter } from 'next/navigation';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useTheme } from '@/context/ThemeContext';
import ReferralDashboard from '@/components/ReferralDashboard';

export default function InvitePage() {
  const router = useRouter();
  const { session, isLoading } = useAuthSession();
  const { isDay } = useTheme();

  if (isLoading) return null;

  if (!session) {
    router.replace('/login');
    return null;
  }

  return (
    <div className={`min-h-screen pb-24 lg:pb-8 lg:pl-20 ${isDay ? 'bg-[#F5F0E1] text-[#4A2E1B]' : 'bg-[#2D1E1A] text-[#F5F0E1]'}`}>
      <div className="max-w-lg mx-auto px-4 pt-6 space-y-4">
        <h1 className="text-xl font-bold">Invitar</h1>
        <ReferralDashboard isDay={isDay} />
      </div>
    </div>
  );
}
