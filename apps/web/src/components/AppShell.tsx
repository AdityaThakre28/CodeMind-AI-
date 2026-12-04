import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FileCode2, FolderGit2, LogOut, Menu, Settings, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, user, signOut } = useAuth();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navItems = [
    { to: '/workspace', label: 'Repositories', icon: FolderGit2 },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const displayName = profile?.displayName ?? user?.email ?? 'Developer';

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-14 items-center justify-between border-b border-[var(--border)] px-4">
          <Link to="/workspace" className="flex items-center gap-2 text-sm font-semibold">
            <FileCode2 className="h-4 w-4 text-[var(--primary)]" />
            <span>CodeMind AI</span>
          </Link>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
            className="rounded p-1 text-[var(--muted-foreground)] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-1 p-3" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              location.pathname === item.to ||
              (item.to === '/workspace' && location.pathname.startsWith('/repositories/'));
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileNavOpen(false)}
                className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--surface-muted)] text-[var(--foreground)]'
                    : 'text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)]/60 hover:text-[var(--foreground)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[var(--border)] p-3">
        <div className="truncate px-2 text-xs font-medium text-[var(--foreground)]">
          {displayName}
        </div>
        {user?.email && (
          <div className="truncate px-2 text-xs text-[var(--muted-foreground)]">{user.email}</div>
        )}
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-2 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <aside className="hidden w-60 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] lg:block">
        {navContent}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/25"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 border-r border-[var(--border)] bg-[var(--surface)]">
            {navContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 lg:hidden">
          <Link to="/workspace" className="flex items-center gap-2 text-sm font-semibold">
            <FileCode2 className="h-4 w-4 text-[var(--primary)]" />
            <span>CodeMind AI</span>
          </Link>
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setMobileNavOpen(true)}
            className="rounded-md border border-[var(--border)] p-1.5 text-[var(--foreground)]"
          >
            <Menu className="h-4 w-4" />
          </button>
        </header>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
