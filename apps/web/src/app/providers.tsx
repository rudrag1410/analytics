'use client';

import { ChakraProvider } from '@chakra-ui/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ConsentBanner } from '@/components/ConsentBanner';
import { Toaster } from '@/components/ui/toaster';
import { AnalyticsProvider } from '@/lib/analytics/react';
import { ApiError } from '@/lib/api';
import { system } from '@/theme';
import { EmotionRegistry } from './emotion-registry';

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            // Auth and validation errors will not fix themselves; only retry transient failures.
            retry: (count, error) =>
              count < 2 && !(error instanceof ApiError && error.status < 500),
          },
        },
      }),
  );
  return (
    <EmotionRegistry>
      <ChakraProvider value={system}>
        <QueryClientProvider client={queryClient}>
          <AnalyticsProvider>{children}</AnalyticsProvider>
          <ConsentBanner />
          <Toaster />
        </QueryClientProvider>
      </ChakraProvider>
    </EmotionRegistry>
  );
}
