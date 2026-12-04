import path from 'node:path';

export const INDEXING_LIMITS = {
  maxFileBytes: 512 * 1024, // 512 KB per file
  maxFilesPerRepo: 2000,
  maxTotalBytesPerRepo: 20 * 1024 * 1024, // 20 MB
} as const;

const IGNORED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.output',
  'coverage',
  'vendor',
  '.venv',
  'venv',
  '__pycache__',
  '.turbo',
  '.cache',
  'target',
]);

const IGNORED_FILENAMES = new Set([
  '.env',
  '.env.local',
  '.env.development',
  '.env.production',
  '.env.test',
  'pnpm-lock.yaml',
  'package-lock.json',
  'yarn.lock',
  'Cargo.lock',
  'poetry.lock',
  'composer.lock',
  'id_rsa',
  'id_ed25519',
]);

const IGNORED_EXTENSIONS = new Set([
  '.pem',
  '.key',
  '.p12',
  '.pfx',
  '.crt',
  '.cer',
  '.der',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.svg',
  '.pdf',
  '.zip',
  '.tar',
  '.gz',
  '.7z',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.wasm',
  '.mp4',
  '.mp3',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.sqlite',
  '.db',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.java',
  '.go',
  '.rs',
  '.php',
  '.rb',
  '.cs',
  '.cpp',
  '.c',
  '.h',
  '.hpp',
  '.html',
  '.css',
  '.scss',
  '.json',
  '.yaml',
  '.yml',
  '.toml',
  '.md',
  '.mdx',
  '.sql',
  '.sh',
  '.bash',
  '.ps1',
  '.txt',
  '.prisma',
  '.graphql',
  '.gql',
]);

const ALLOWED_SPECIAL_FILES = new Set([
  'dockerfile',
  'makefile',
  'readme',
  'readme.md',
  'license',
  '.gitignore',
  '.env.example',
]);

const LANGUAGE_BY_EXT: Record<string, string> = {
  '.ts': 'typescript',
  '.tsx': 'tsx',
  '.js': 'javascript',
  '.jsx': 'jsx',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.py': 'python',
  '.java': 'java',
  '.go': 'go',
  '.rs': 'rust',
  '.php': 'php',
  '.rb': 'ruby',
  '.cs': 'csharp',
  '.cpp': 'cpp',
  '.c': 'c',
  '.h': 'c',
  '.hpp': 'cpp',
  '.html': 'html',
  '.css': 'css',
  '.scss': 'scss',
  '.json': 'json',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.toml': 'toml',
  '.md': 'markdown',
  '.mdx': 'mdx',
  '.sql': 'sql',
  '.sh': 'shell',
  '.bash': 'shell',
  '.ps1': 'powershell',
};

const SECRET_PATTERNS: RegExp[] = [
  /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/,
  /\bsk-[A-Za-z0-9_-]{20,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
];

export interface FileDecision {
  allowed: boolean;
  reason?: string;
  language: string | null;
  extension: string | null;
}

export function classifyRepositoryPath(filePath: string, sizeBytes: number): FileDecision {
  const normalized = filePath.replace(/\\/g, '/');
  const segments = normalized.split('/');
  const baseName = segments[segments.length - 1] ?? '';
  const baseLower = baseName.toLowerCase();
  const ext = path.posix.extname(baseLower);

  for (const seg of segments.slice(0, -1)) {
    if (IGNORED_DIRECTORIES.has(seg)) {
      return {
        allowed: false,
        reason: `ignored_directory:${seg}`,
        language: null,
        extension: ext || null,
      };
    }
  }

  if (
    IGNORED_FILENAMES.has(baseName) ||
    IGNORED_FILENAMES.has(baseLower) ||
    baseLower.startsWith('.env.local')
  ) {
    if (baseLower !== '.env.example') {
      return {
        allowed: false,
        reason: 'ignored_sensitive_or_lockfile',
        language: null,
        extension: ext || null,
      };
    }
  }

  if (baseLower.endsWith('.min.js') || baseLower.endsWith('.min.css')) {
    return { allowed: false, reason: 'minified_asset', language: null, extension: ext || null };
  }

  if (IGNORED_EXTENSIONS.has(ext)) {
    return {
      allowed: false,
      reason: 'ignored_binary_or_key_extension',
      language: null,
      extension: ext || null,
    };
  }

  if (sizeBytes > INDEXING_LIMITS.maxFileBytes) {
    return {
      allowed: false,
      reason: 'exceeds_max_file_size',
      language: null,
      extension: ext || null,
    };
  }

  const isAllowed = ALLOWED_SPECIAL_FILES.has(baseLower) || ALLOWED_EXTENSIONS.has(ext);
  if (!isAllowed) {
    return {
      allowed: false,
      reason: 'unsupported_extension',
      language: null,
      extension: ext || null,
    };
  }

  const language = LANGUAGE_BY_EXT[ext] ?? (baseLower === 'dockerfile' ? 'dockerfile' : null);
  return { allowed: true, language, extension: ext || null };
}

export function isLikelyBinary(buffer: Buffer): boolean {
  const sampleLen = Math.min(buffer.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    if (buffer[i] === 0) {
      return true;
    }
  }
  return false;
}

export function containsSecretPattern(text: string): boolean {
  return SECRET_PATTERNS.some((pattern) => pattern.test(text));
}
