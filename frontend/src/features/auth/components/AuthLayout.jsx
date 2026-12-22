export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-brand-50 via-surface-muted to-surface-muted px-4 py-10 sm:px-6">
      <div className="w-full max-w-md">
        {/* Auth Card */}
        <div className="rounded-2xl border border-border-subtle bg-surface p-6 shadow-sm sm:p-8">
          <div className="mb-6 space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
              {title}
            </h1>
            {subtitle && (
              <p className="text-sm text-ink-secondary">{subtitle}</p>
            )}
          </div>

          {children}

          {footer && (
            <div className="mt-6 border-t border-border-subtle pt-5 text-center text-sm text-ink-secondary">
              {footer}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
