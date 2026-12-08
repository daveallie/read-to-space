import s from './footer.module.css';

export function Footer({ className = '' }: { className?: string }) {
  return (
    <footer className={`${s.footer} ${className}`}>
      Data from{' '}
      <a href="https://hardcover.app" target="_blank" rel="noopener">
        Hardcover
      </a>
      {' · '}We don&apos;t store your reading data.
    </footer>
  );
}
