'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useUI } from '@/lib/client/store';
import { formatFinish, formatName, formatThickness } from '@/lib/domain/format';
import type { StackBook } from '@/lib/domain/types';
import { coverSrc } from '@/lib/hardcover/coverHosts';
import { typographicCover } from '../scene/textures';
import s from './bookCard.module.css';

const pagesText = (b: StackBook) => `${b.pages}${b.pagesEstimated ? ' (estimated)' : ''}`;

function useBook(books: StackBook[], id: string | null): StackBook | null {
  return useMemo(() => (id ? (books.find((b) => b.id === id) ?? null) : null), [books, id]);
}

/** Details card for the popped-out book, inside the scene column. */
export function BookCard({ books }: { books: StackBook[] }) {
  const poppedId = useUI((st) => st.poppedId);
  const pop = useUI((st) => st.pop);
  const book = useBook(books, poppedId);

  useEffect(() => {
    if (!poppedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') pop(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [poppedId, pop]);

  if (!book) return null;
  const chips = [book.series && (book.series.position === null ? book.series.name : `${book.series.name} #${book.series.position}`), book.genre].filter(
    (c): c is string => !!c,
  );

  return (
    <section className={s.card} data-testid="book-card" aria-label={book.title}>
      <button type="button" className={s.close} title="Put back" aria-label="Put back" onClick={() => pop(null)}>
        ×
      </button>
      <h2>{book.title}</h2>
      <div className={s.muted}>{book.author}</div>
      {book.readCount > 1 && <div className={s.muted}>Read {book.readCount}×</div>}
      {chips.length > 0 && (
        <div className={s.chips}>
          {chips.map((c) => (
            <span key={c} className={s.chip}>
              {c}
            </span>
          ))}
        </div>
      )}
      <dl>
        <dt>Pages</dt>
        <dd>{pagesText(book)}</dd>
        <dt>Format</dt>
        <dd>{formatName(book.format)}</dd>
        <dt>Finished</dt>
        <dd>{formatFinish(book.finish)}</dd>
      </dl>
      <p>Adds {formatThickness(book.dims.thickness)} to your stack</p>
      {book.slug && (
        <a className={s.hc} href={`https://hardcover.app/books/${book.slug}`} target="_blank" rel="noopener">
          Open in Hardcover ↗
        </a>
      )}
    </section>
  );
}

function CoverThumb({ book }: { book: StackBook }) {
  const [failed, setFailed] = useState(false);
  const proxied = failed ? null : coverSrc(book.coverUrl);
  const fallback = useMemo(() => (proxied ? null : typographicCover(book).toDataURL()), [proxied, book]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={proxied ?? fallback!} alt="" onError={() => setFailed(true)} />;
}

/** Hover tooltip that follows the pointer within its parent (the scene column). */
export function BookTooltip({ books }: { books: StackBook[] }) {
  const hoveredId = useUI((st) => st.hoveredId);
  const poppedId = useUI((st) => st.poppedId);
  const book = useBook(books, poppedId ? null : hoveredId);
  const ref = useRef<HTMLDivElement>(null);
  const at = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const place = () => {
      const el = ref.current;
      const host = el?.parentElement;
      if (!el || !host || el.hidden) return;
      const r = host.getBoundingClientRect();
      const clamp = (v: number, max: number) => Math.max(8, Math.min(v, max));
      const x = clamp(at.current.x - r.left + 14, r.width - el.offsetWidth - 8);
      const y = clamp(at.current.y - r.top + 14, r.height - el.offsetHeight - 8);
      el.style.transform = `translate(${x}px, ${y}px)`;
    };
    const onMove = (e: PointerEvent) => {
      at.current = { x: e.clientX, y: e.clientY };
      place();
    };
    place();
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, [book]);

  if (!book) return <div ref={ref} hidden />;
  return (
    <div ref={ref} className={s.tip} data-testid="book-tooltip">
      <CoverThumb key={book.id} book={book} />
      <div>
        <b>{book.title}</b>
        {book.author}
        <br />
        <span className={s.muted}>
          {pagesText(book)} pages · {formatName(book.format)}
          <br />
          Finished {formatFinish(book.finish)}
          <br />
          {formatThickness(book.dims.thickness)} thick
        </span>
      </div>
    </div>
  );
}
