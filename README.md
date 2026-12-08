# Read to Space

Stack the books you have finished from your Hardcover library at true scale and see how high they reach.

## Running locally

```bash
npm ci
cp .env.example .env.local   # fill in the values you need
npm run dev
```

Open http://localhost:3000.

- `/demo` works without any secrets.
- `/stack` needs either the Hardcover OAuth variables or, in development only, `HARDCOVER_DEV_TOKEN`.
- `npm test` runs the unit tests; `npm run e2e` runs the Playwright tests.

Deployment: see [docs/deploy.md](docs/deploy.md).

## License

[MIT](LICENSE)
