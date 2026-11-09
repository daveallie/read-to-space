import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AppShell } from '@/components/AppShell';

export const metadata: Metadata = { title: 'Read to Space · Demo' };

// The demo library is built from today's date, so it can't be prerendered.
export default function DemoPage() {
  return (
    <Suspense fallback={null}>
      <AppShell source="demo" />
    </Suspense>
  );
}
