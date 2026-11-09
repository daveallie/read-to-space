import { expect, test, vi } from 'vitest';
import { TextureCache } from '@/components/scene/textureCache';

const fake = () => ({ dispose: vi.fn() });

test('evicts and disposes the least recently used entry past the cap', () => {
  const c = new TextureCache<ReturnType<typeof fake>>(2);
  const a = fake();
  const b = fake();
  const d = fake();
  c.set('a', a);
  c.set('b', b);
  c.get('a');
  c.set('d', d);
  expect(c.size).toBe(2);
  expect(b.dispose).toHaveBeenCalledTimes(1);
  expect(c.get('b')).toBeUndefined();
  expect(c.get('a')).toBe(a);
  expect(a.dispose).not.toHaveBeenCalled();
  expect(d.dispose).not.toHaveBeenCalled();
});

test('clear disposes everything and the cache stays usable', () => {
  const c = new TextureCache<ReturnType<typeof fake>>(3);
  const a = fake();
  const b = fake();
  c.set('a', a);
  c.set('b', b);
  c.clear();
  expect(a.dispose).toHaveBeenCalledTimes(1);
  expect(b.dispose).toHaveBeenCalledTimes(1);
  expect(c.size).toBe(0);
  c.set('a', fake());
  expect(c.size).toBe(1);
});
