import s from './footer.module.css';

export function Footer({ className = '' }: { className?: string }) {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <footer className={`${s.footer} ${className}`}>
      Data from{' '}
      <a href="https://hardcover.app" target="_blank" rel="noopener">
        Hardcover
      </a>
      {contact && (
        <>
          {' · '}Takedown requests: <a href={`mailto:${contact}`}>{contact}</a>
        </>
      )}
      {' · '}We don&apos;t store your reading data.
    </footer>
  );
}
