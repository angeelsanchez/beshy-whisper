import dynamic from 'next/dynamic';
import { FocusSessionProvider } from '@/components/focus/FocusSessionContext';

const AdaptiveNavigation = dynamic(() => import('@/components/AdaptiveNavigation'));
const FloatingTimer = dynamic(() => import('@/components/FloatingTimer'));
const NoticeSlot = dynamic(() => import('@/components/NoticeSlot'));
const FocusPill = dynamic(() => import('@/components/focus/FocusPill'));

export default function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <FocusSessionProvider>
      <main className="lg:pl-20 pb-[calc(4rem+env(safe-area-inset-bottom,0px))] lg:pb-0 safe-area-top overflow-x-hidden">
        <FocusPill />
        {children}
      </main>
      <FloatingTimer />
      <AdaptiveNavigation />
      <NoticeSlot />
    </FocusSessionProvider>
  );
}
