import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  MessageSquare,
  Play,
  RefreshCw,
  Search,
  Send,
  Square,
  X,
} from 'lucide-react';
import type {
  Citation,
  Conversation,
  IndexingJob,
  Message,
  Repository,
  RepositoryFileDetail,
  RepositoryFileSummary,
} from '@codemind/shared';
import { AppShell } from '../components/AppShell';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import {
  ApiClientError,
  askRepositoryQuestion,
  fetchConversationMessages,
  fetchConversations,
  fetchRepositoryFile,
  fetchRepositoryFiles,
  fetchRepositoryStatus,
  triggerIndexing,
} from '../lib/api';

export function RepositoryPage() {
  const { id: repositoryId = '' } = useParams();
  const { session } = useAuth();
  const accessToken = session?.access_token ?? '';

  const [repo, setRepo] = useState<Repository | null>(null);
  const [latestJob, setLatestJob] = useState<IndexingJob | null>(null);
  const [files, setFiles] = useState<RepositoryFileSummary[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [indexBusy, setIndexBusy] = useState(false);

  const [fileFilter, setFileFilter] = useState('');
  const [selectedFile, setSelectedFile] = useState<RepositoryFileDetail | null>(null);
  const [highlightRange, setHighlightRange] = useState<{ start: number; end: number } | null>(null);
  const [fileLoading, setFileLoading] = useState(false);

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadRepositoryWorkspace = useCallback(async () => {
    if (!accessToken || !repositoryId) return;
    setLoading(true);
    setError(null);
    try {
      const [statusRes, filesRes, convRes] = await Promise.all([
        fetchRepositoryStatus(accessToken, repositoryId),
        fetchRepositoryFiles(accessToken, repositoryId),
        fetchConversations(accessToken, repositoryId),
      ]);
      setRepo(statusRes.repository);
      setLatestJob(statusRes.latestJob);
      setFiles(filesRes);
      setConversations(convRes);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to load repository';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [accessToken, repositoryId]);

  useEffect(() => {
    void loadRepositoryWorkspace();
  }, [loadRepositoryWorkspace]);

  // Poll indexing status while queued or indexing
  useEffect(() => {
    if (!repo || (repo.indexingStatus !== 'queued' && repo.indexingStatus !== 'indexing')) {
      return;
    }
    const interval = setInterval(() => {
      void fetchRepositoryStatus(accessToken, repositoryId).then((res) => {
        setRepo(res.repository);
        setLatestJob(res.latestJob);
        if (
          res.repository.indexingStatus === 'ready' ||
          res.repository.indexingStatus === 'partial'
        ) {
          void fetchRepositoryFiles(accessToken, repositoryId).then(setFiles);
        }
      });
    }, 3000);
    return () => clearInterval(interval);
  }, [accessToken, repo, repositoryId]);

  async function handleStartIndexing() {
    if (!repositoryId) return;
    setIndexBusy(true);
    setError(null);
    try {
      const job = await triggerIndexing(accessToken, repositoryId);
      setLatestJob(job);
      setRepo((prev) => (prev ? { ...prev, indexingStatus: 'queued' } : prev));
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to queue indexing';
      setError(msg);
    } finally {
      setIndexBusy(false);
    }
  }

  async function openFile(fileId: string, range?: { start: number; end: number }) {
    if (!repositoryId) return;
    setFileLoading(true);
    setHighlightRange(range ?? null);
    try {
      const detail = await fetchRepositoryFile(accessToken, repositoryId, fileId);
      setSelectedFile(detail);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to load file';
      setError(msg);
    } finally {
      setFileLoading(false);
    }
  }

  async function openCitation(citation: Citation) {
    await openFile(citation.fileId, { start: citation.startLine, end: citation.endLine });
  }

  async function selectConversation(conversationId: string) {
    setActiveConversationId(conversationId);
    setChatError(null);
    try {
      const res = await fetchConversationMessages(accessToken, conversationId);
      setMessages(res.messages);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to load conversation';
      setChatError(msg);
    }
  }

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || !repositoryId || asking) return;

    setAsking(true);
    setChatError(null);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await askRepositoryQuestion(
        accessToken,
        repositoryId,
        {
          question: trimmed,
          conversationId: activeConversationId ?? undefined,
        },
        controller.signal,
      );
      setActiveConversationId(res.conversation.id);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === res.conversation.id);
        return exists
          ? [res.conversation, ...prev.filter((c) => c.id !== res.conversation.id)]
          : [res.conversation, ...prev];
      });
      setQuestion('');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setChatError('Request cancelled.');
      } else {
        const msg = err instanceof ApiClientError ? err.message : 'Failed to generate answer';
        setChatError(msg);
      }
    } finally {
      abortRef.current = null;
      setAsking(false);
    }
  }

  const filteredFiles = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.path.toLowerCase().includes(q));
  }, [fileFilter, files]);

  const canChat = repo?.indexingStatus === 'ready' || repo?.indexingStatus === 'partial';

  return (
    <AppShell>
      <div className="flex h-[calc(100vh-3.5rem)] flex-col lg:h-screen">
        {/* Repository Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/workspace"
              aria-label="Back to repositories"
              className="rounded-md border border-[var(--border)] p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-sm font-semibold">
                  {repo?.fullName ?? 'Loading repository…'}
                </h1>
                {repo && <StatusBadge status={repo.indexingStatus} />}
              </div>
              {repo && (
                <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--muted-foreground)]">
                  <span>Branch: {repo.defaultBranch ?? '—'}</span>
                  <span>
                    Indexed commit: <code>{(repo.indexedCommitSha ?? 'none').slice(0, 7)}</code>
                  </span>
                  <span>Files: {repo.fileCount}</span>
                  <span>Chunks: {repo.chunkCount}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadRepositoryWorkspace()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              disabled={
                indexBusy ||
                !repo ||
                repo.indexingStatus === 'queued' ||
                repo.indexingStatus === 'indexing'
              }
              onClick={() => void handleStartIndexing()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>
                {repo?.indexingStatus === 'not_indexed' ? 'Index repository' : 'Re-index'}
              </span>
            </button>
          </div>
        </div>

        {error && (
          <div className="border-b border-[var(--danger)]/30 bg-[var(--danger)]/5 px-5 py-2 text-xs text-[var(--danger)]">
            {error}
          </div>
        )}

        {latestJob &&
          (latestJob.status === 'queued' ||
            latestJob.status === 'running' ||
            latestJob.status === 'failed') && (
            <div className="border-b border-[var(--border)] bg-[var(--surface-muted)] px-5 py-2 text-xs text-[var(--muted-foreground)]">
              {latestJob.status === 'failed' ? (
                <span className="text-[var(--danger)]">
                  Last indexing job failed: {latestJob.errorMessage ?? 'Unknown error'}
                </span>
              ) : (
                <span>
                  Job stage:{' '}
                  <strong className="text-[var(--foreground)]">
                    {latestJob.stage ?? latestJob.status}
                  </strong>{' '}
                  ({latestJob.filesProcessed}/{latestJob.filesDiscovered} files ·{' '}
                  {latestJob.chunksCreated} chunks)
                </span>
              )}
            </div>
          )}

        {loading ? (
          <div className="flex flex-1 items-center justify-center text-xs text-[var(--muted-foreground)]">
            Loading repository workspace…
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            {/* Repository Sidebar: Files & Conversations */}
            <aside className="flex max-h-64 w-full shrink-0 flex-col border-b border-[var(--border)] bg-[var(--surface)] lg:max-h-none lg:w-72 lg:border-r lg:border-b-0">
              <div className="border-b border-[var(--border)] p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
                  <input
                    type="search"
                    value={fileFilter}
                    onChange={(e) => setFileFilter(e.target.value)}
                    placeholder="Filter indexed files…"
                    className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] py-1 pr-2 pl-7 text-xs focus:border-[var(--primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                  Files ({filteredFiles.length})
                </div>
                {filteredFiles.length === 0 ? (
                  <div className="px-2 py-3 text-xs text-[var(--muted-foreground)]">
                    No files indexed yet.
                  </div>
                ) : (
                  <ul className="space-y-0.5">
                    {filteredFiles.map((f) => (
                      <li key={f.id}>
                        <button
                          type="button"
                          onClick={() => void openFile(f.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs hover:bg-[var(--surface-muted)] ${
                            selectedFile?.id === f.id
                              ? 'bg-[var(--surface-muted)] font-medium text-[var(--foreground)]'
                              : 'text-[var(--muted-foreground)]'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <FileText className="h-3 w-3 shrink-0" />
                            <span className="truncate">{f.path}</span>
                          </span>
                          {f.status !== 'indexed' && (
                            <span className="shrink-0 text-[10px] text-[var(--warning)]">
                              {f.status}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-4 flex items-center justify-between px-2 py-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                    Conversations
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveConversationId(null);
                      setMessages([]);
                    }}
                    className="text-[11px] font-medium text-[var(--primary)] hover:underline"
                  >
                    New chat
                  </button>
                </div>
                <ul className="space-y-0.5">
                  {conversations.map((conv) => (
                    <li key={conv.id}>
                      <button
                        type="button"
                        onClick={() => void selectConversation(conv.id)}
                        className={`flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs hover:bg-[var(--surface-muted)] ${
                          activeConversationId === conv.id
                            ? 'bg-[var(--surface-muted)] font-medium text-[var(--foreground)]'
                            : 'text-[var(--muted-foreground)]'
                        }`}
                      >
                        <MessageSquare className="h-3 w-3 shrink-0" />
                        <span className="truncate">{conv.title ?? 'Untitled conversation'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>

            {/* Main Chat + Optional File Viewer */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
              <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--background)]">
                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                  {messages.length === 0 ? (
                    <div className="mx-auto max-w-2xl rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
                      <h2 className="text-sm font-semibold">
                        Ask about {repo?.fullName ?? 'this repository'}
                      </h2>
                      <p className="mt-1 text-xs leading-5 text-[var(--muted-foreground)]">
                        {canChat
                          ? `Answers are grounded in ${repo?.fileCount ?? 0} indexed files at commit ${(repo?.indexedCommitSha ?? '').slice(0, 7)}.`
                          : 'Index this repository first so CodeMind AI can retrieve relevant source chunks and cite exact line ranges.'}
                      </p>
                      {canChat && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {[
                            `How is ${repo?.name ?? 'this project'} structured?`,
                            'Where is authentication or request validation handled?',
                            'What external APIs or databases does this codebase use?',
                          ].map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              onClick={() => setQuestion(suggestion)}
                              className="rounded-md border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-left text-xs text-[var(--foreground)] hover:border-[var(--primary)]/40"
                            >
                              {suggestion}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mx-auto max-w-3xl space-y-4">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`rounded-lg border p-4 ${
                            msg.role === 'user'
                              ? 'border-[var(--primary)]/20 bg-[var(--surface)]'
                              : 'border-[var(--border)] bg-[var(--surface)]'
                          }`}
                        >
                          <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-[var(--muted-foreground)]">
                            <span>{msg.role === 'user' ? 'You' : 'CodeMind AI'}</span>
                            {msg.modelName && <span>{msg.modelName}</span>}
                          </div>
                          <div className="whitespace-pre-wrap text-sm leading-6 text-[var(--foreground)]">
                            {msg.content}
                          </div>

                          {msg.citations.length > 0 && (
                            <div className="mt-3 border-t border-[var(--border)] pt-2.5">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                                Sources used
                              </div>
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {msg.citations.map((cit, idx) => (
                                  <button
                                    key={cit.chunkId}
                                    type="button"
                                    onClick={() => void openCitation(cit)}
                                    className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--primary)] hover:border-[var(--primary)]"
                                  >
                                    <span>[{idx + 1}]</span>
                                    <code>
                                      {cit.path}:{cit.startLine}-{cit.endLine}
                                    </code>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-[var(--border)] bg-[var(--surface)] p-4">
                  {chatError && (
                    <div className="mb-2 text-xs text-[var(--danger)]">{chatError}</div>
                  )}
                  <form onSubmit={(e) => void handleAsk(e)} className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      disabled={!canChat}
                      placeholder={
                        canChat
                          ? 'Ask a question about this codebase…'
                          : 'Index repository before asking questions'
                      }
                      className="min-h-[2.75rem] flex-1 resize-none rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--primary)] focus:outline-none disabled:bg-[var(--surface-muted)]"
                    />
                    {asking ? (
                      <button
                        type="button"
                        onClick={() => abortRef.current?.abort()}
                        className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[var(--danger)]/40 px-3 text-xs font-medium text-[var(--danger)]"
                      >
                        <Square className="h-3.5 w-3.5" />
                        <span>Stop</span>
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={!canChat || question.trim().length === 0}
                        className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[var(--primary)] px-4 text-xs font-medium text-[var(--primary-foreground)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Ask</span>
                      </button>
                    )}
                  </form>
                </div>
              </section>

              {/* File Viewer Pane */}
              {(selectedFile || fileLoading) && (
                <section className="flex max-h-80 w-full shrink-0 flex-col border-t border-[var(--border)] bg-[var(--surface)] lg:max-h-none lg:w-[44%] lg:border-t-0 lg:border-l">
                  <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">
                        {selectedFile?.path ?? 'Loading file…'}
                      </div>
                      {selectedFile && (
                        <div className="text-[11px] text-[var(--muted-foreground)]">
                          {selectedFile.language ?? 'text'} · {selectedFile.sizeBytes} bytes
                          {highlightRange
                            ? ` · lines ${highlightRange.start}-${highlightRange.end}`
                            : ''}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label="Close file viewer"
                      onClick={() => {
                        setSelectedFile(null);
                        setHighlightRange(null);
                      }}
                      className="rounded p-1 text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="min-h-0 flex-1 overflow-auto bg-[var(--code-background)] p-3 text-xs text-slate-200">
                    {fileLoading ? (
                      <div className="text-slate-400">Loading file contents…</div>
                    ) : selectedFile?.contentText ? (
                      <pre className="m-0 leading-5">
                        {selectedFile.contentText.split('\n').map((line, idx) => {
                          const lineNo = idx + 1;
                          const isHighlighted =
                            highlightRange !== null &&
                            lineNo >= highlightRange.start &&
                            lineNo <= highlightRange.end;
                          return (
                            <div
                              key={lineNo}
                              className={`flex gap-3 px-2 ${isHighlighted ? 'bg-[#3157A4]/35' : ''}`}
                            >
                              <span className="w-10 shrink-0 select-none text-right text-slate-500">
                                {lineNo}
                              </span>
                              <span className="whitespace-pre">{line || ' '}</span>
                            </div>
                          );
                        })}
                      </pre>
                    ) : (
                      <div className="text-slate-400">
                        File content is unavailable
                        {selectedFile?.skipReason ? ` (${selectedFile.skipReason})` : ''}.
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
