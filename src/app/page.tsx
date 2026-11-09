import { Landing } from '@/components/Landing';

// Signed-in visitors are redirected to /stack by src/proxy.ts, so this is a static shell.
export default function Home() {
  return <Landing />;
}
