export interface RawRead {
  id: number;
  finished_at: string | null;
  finished_at_precision: number | null;
  edition_id: number | null;
}

export interface RawUserBook {
  id: number;
  book_id: number;
  edition_id: number | null;
  status_id: number;
  last_read_date: string | null;
  user_book_reads: RawRead[];
}

export interface RawEdition {
  id: number;
  pages: number | null;
  reading_format_id: number | null;
  // physical_format is always null in live data; the format text lives here.
  edition_format: string | null;
  image: { url: string | null } | null;
}

export interface RawContributor {
  author?: { name?: string | null } | null;
  contribution?: string | null;
}

export interface RawTag {
  tag: string;
  tagSlug?: string;
  category?: string;
  count?: number;
}

export interface RawBook {
  id: number;
  title: string | null;
  slug: string | null;
  pages: number | null;
  cached_contributors: RawContributor[] | null;
  cached_tags: Record<string, RawTag[]> | null;
  image: { url: string | null } | null;
  default_physical_edition: { pages: number | null; edition_format: string | null } | null;
  book_series: { position: number | null; series: { name: string } | null }[];
}

export interface RawLibrary {
  me: { id: number; username: string };
  userBooks: RawUserBook[];
  editions: Record<number, RawEdition>;
  books: Record<number, RawBook>;
}
