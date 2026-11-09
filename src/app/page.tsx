import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { Landing } from '@/components/Landing';
import { getSession } from '@/lib/auth/session';

async function signedIn(): Promise<boolean> {
  if (process.env.NODE_ENV === 'development' && process.env.HARDCOVER_DEV_TOKEN) return true;
  // Skip unsealing when there's no cookie, so logged-out visits never need SESSION_SECRET.
  if (!(await cookies()).has('rts_session')) return false;
  const session = await getSession();
  return !!(session.accessToken || session.refreshToken);
}

async function Gate({ searchParams }: PageProps<'/'>) {
  if (await signedIn()) redirect('/stack');
  const { login } = await searchParams;
  return <Landing denied={login === 'denied'} />;
}

export default function Home(props: PageProps<'/'>) {
  return (
    <Suspense fallback={null}>
      <Gate {...props} />
    </Suspense>
  );
}
