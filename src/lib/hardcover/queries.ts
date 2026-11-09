// Unverified against the live API (dev token was rejected); field names follow Hardcover's published schema.graphql.
// `me` returns a list of users; fetchLibrary reads me[0].
export const ME_QUERY = `query Me { me { id username } }`;

export const USER_BOOKS_PAGE_SIZE = 500;
export const userBooksQuery = (limit = USER_BOOKS_PAGE_SIZE) => `query UserBooks($uid: Int!, $o: Int!) {
  user_books(
    where: {user_id: {_eq: $uid}, _or: [{status_id: {_eq: 3}}, {user_book_reads: {finished_at: {_is_null: false}}}]}
    order_by: {id: asc}
    limit: ${limit}
    offset: $o
  ) {
    id book_id edition_id status_id last_read_date
    user_book_reads(where: {finished_at: {_is_null: false}}) { id finished_at finished_at_precision edition_id }
  }
}`;

export const EDITIONS_CHUNK = 1000;
export const EDITIONS_QUERY = `query Editions($ids: [Int!]) {
  editions(where: {id: {_in: $ids}}) { id pages reading_format_id physical_format image { url } }
}`;

export const BOOKS_CHUNK = 500;
export const BOOKS_QUERY = `query Books($ids: [Int!]) {
  books(where: {id: {_in: $ids}}) {
    id title slug pages cached_contributors cached_tags
    image { url }
    default_physical_edition { pages physical_format }
    book_series { position series { name } }
  }
}`;
