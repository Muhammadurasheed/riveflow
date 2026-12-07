'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#F8F6F1',
          color: '#0B1A1F',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: '24px',
        }}
      >
        <div
          style={{
            maxWidth: '420px',
            width: '100%',
            backgroundColor: '#FFFFFF',
            border: '1px solid #E3E8EA',
            borderRadius: '24px',
            padding: '28px',
            textAlign: 'center',
          }}
        >
          <h1 style={{ fontSize: '22px', fontWeight: 700, margin: '0 0 10px' }}>
            Application error
          </h1>
          <p style={{ fontSize: '14px', color: '#3E5963', lineHeight: 1.5, margin: '0 0 20px' }}>
            We encountered an unexpected error rendering this page. All ledger balances and pending records remain unaffected.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              minHeight: '48px',
              padding: '0 24px',
              borderRadius: '9999px',
              border: 'none',
              backgroundColor: '#0B5D63',
              color: '#FFFFFF',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Reload page
          </button>
        </div>
      </body>
    </html>
  );
}
