export type Precision = 'day' | 'month' | 'year' | 'none';
export type Format = 'hardcover' | 'paperback' | 'ebook' | 'audiobook';
export interface Finish { year: number | null; month: number | null; day: number | null; precision: Precision }
export interface StackBook {
  id: string;                 // `${userBookId}:${readId}` or `${userBookId}:ub`
  bookId: number;
  title: string; author: string; slug: string;
  pages: number; pagesEstimated: boolean;
  format: Format;             // format of the edition actually read (display)
  sizing: 'hardcover' | 'paperback';
  dims: { thickness: number; length: number; width: number }; // metres
  coverUrl: string | null;    // original Hardcover URL (proxied at render time)
  finish: Finish;
  series: { name: string; position: number | null } | null;
  genre: string | null;
  readIndex: number; readCount: number;   // "Read N×"
}
export interface Library { userId: number; username: string; fetchedAt: string; books: StackBook[] } // books sorted oldest→newest, undated first
