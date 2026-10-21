'use client';

import { useState, useEffect } from 'react';
import { SessionProvider, useSession } from 'next-auth/react';
import * as Sentry from '@sentry/nextjs';
import { PostProvider } from '@/context/PostContext';
import { ThemeProvider } from '@/context/ThemeContext';
import dynamic from 'next/dynamic';
import { useAuthSession } from '@/hooks/useAuthSession';
import { logger } from '@/lib/logger';
import TwaDetector from '@/components/TwaDetector';
import { ONBOARDING_AFTER_NAME_DELAY_MS } from '@/lib/onboarding';

// Dynamically import the modal to avoid SSR issues
const NameInputModal = dynamic(() => import('@/components/NameInputModal'), {
  ssr: false,
});

const OnboardingGate = dynamic(() => import('@/components/onboarding/OnboardingGate'), {
  ssr: false,
});

function SentryUserContext({ children }: Readonly<{ children: React.ReactNode }>) {
  const { data: session } = useSession();

  useEffect(() => {
    if (session?.user?.id) {
      Sentry.setUser({
        id: session.user.id,
        username: session.user.alias,
      });
    } else {
      Sentry.setUser(null);
    }
  }, [session]);

  return <>{children}</>;
}

function AuthWrapper({ children }: { children: React.ReactNode }) {
  const { session, status } = useAuthSession();
  const [showNameModal, setShowNameModal] = useState(false);
  const [nameModalWasShown, setNameModalWasShown] = useState(false);
  const [checkedNameStatus, setCheckedNameStatus] = useState(false);

  useEffect(() => {
    // Check if user needs to set their name
    const checkNameStatus = async () => {
      if (status !== 'authenticated' || !session?.user?.id || checkedNameStatus) return;
      
      try {
        const response = await fetch('/api/user/name-status');
        
        if (!response.ok) {
          logger.error('Failed to fetch name status');
          return;
        }
        
        const data = await response.json();
        
        if (data.needsNameInput) {
          setShowNameModal(true);
          setNameModalWasShown(true);
        }
        
        setCheckedNameStatus(true);
      } catch (err) {
        logger.error('Error checking name status', { error: String(err) });
      }
    };
    
    checkNameStatus();
  }, [session, status, checkedNameStatus]);

  return (
    <>
      {children}
      {showNameModal && <NameInputModal onClose={() => setShowNameModal(false)} />}
      <OnboardingGate
        ready={checkedNameStatus && !showNameModal}
        delayMs={nameModalWasShown ? ONBOARDING_AFTER_NAME_DELAY_MS : 0}
      />
    </>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <TwaDetector />
      <SessionProvider 
        // More conservative session refetching
        refetchInterval={15 * 60} // Refetch session every 15 minutes (reduced frequency)
        refetchOnWindowFocus={false} // Disable aggressive refetch on focus
        refetchWhenOffline={false} // Don't refetch when offline
      >
        <SentryUserContext>
          <PostProvider>
            <AuthWrapper>
              {children}
            </AuthWrapper>
          </PostProvider>
        </SentryUserContext>
      </SessionProvider>
    </ThemeProvider>
  );
} 