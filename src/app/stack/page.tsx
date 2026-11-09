import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AppShell } from '@/components/AppShell';

export const metadata: Metadata = { title: 'Your stack · Read to Space' };

export default function StackPage() {
  return (
    <Suspense fallback={null}>
      <AppShell source="api" />
    </Suspense>
  );
}
