import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Upgrade } from '@/features/plan/Upgrade';

export const metadata: Metadata = { title: 'Upgrade' };

export default function UpgradePage() {
  return (
    <Suspense>
      <Upgrade />
    </Suspense>
  );
}
