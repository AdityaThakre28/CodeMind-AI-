# CodeMind AI — Product Design & UI Guidelines

**Document status:** Design baseline v1.0  
**Design intent:** A credible, restrained developer product—not a generic AI landing page or generated dashboard.

## 1. Design direction

CodeMind AI should feel like a mature engineering tool: calm, precise, information-dense where necessary, and easy to scan. Use visual hierarchy, typography, spacing, and useful interaction states rather than gradients, glowing borders, floating blobs, excessive rounded cards, or decorative AI motifs.

The interface should communicate that the product works with real repositories and real code. Show paths, branches, commit identifiers, indexing states, citations, and technical metadata where they help a developer make a decision.

## 2. Experience principles

1. **Utility first:** every panel must support a real task.
2. **Readable density:** show enough codebase context without crowding the screen.
3. **Stable layout:** avoid moving controls and shifting panels during loading.
4. **Evidence is visible:** citations and source paths are part of the answer, not hidden decoration.
5. **Quiet confidence:** restrained colors and consistent typography.
6. **Responsive by intent:** desktop is the primary workspace; smaller screens retain core chat and repository navigation.

## 3. Visual system

### Color tokens

Use semantic tokens so the theme can be changed without rewriting components. The values below are a starting palette; verify contrast before release.

| Token | Suggested value | Use |
|---|---|---|
| `--background` | `#F7F8FA` | App canvas |
| `--surface` | `#FFFFFF` | Main panels |
| `--surface-muted` | `#F1F3F5` | Secondary regions |
| `--foreground` | `#20242B` | Primary text |
| `--muted-foreground` | `#68717D` | Secondary text |
| `--border` | `#E2E6EA` | Dividers and outlines |
| `--primary` | `#3157A4` | Primary actions and active states |
| `--primary-foreground` | `#FFFFFF` | Text on primary |
| `--success` | `#287A55` | Completed / healthy |
| `--warning` | `#A66A16` | Attention / partial |
| `--danger` | `#B54747` | Error / destructive |
| `--code-background` | `#171B22` | Code surface (optional dark code pane) |

Dark theme should use a neutral charcoal base, not pure black. Keep semantic token names identical across themes.

### Typography

- UI: system sans stack or a restrained sans family such as Inter.
- Code: a legible monospace family such as JetBrains Mono.
- Use a consistent type scale: 12 / 13 / 14 / 16 / 20 / 24 / 30 px.
- Body copy should generally be 14–16 px with comfortable line height.
- Avoid oversized marketing headlines inside the product workspace.

### Shape, spacing, and elevation

- Use a 4 px spacing base.
- Prefer 6–10 px corner radii for controls and panels.
- Use borders and subtle surface changes before shadows.
- Reserve strong shadows for overlays and menus.
- Avoid nesting cards inside cards.
- Use consistent control heights and focus rings.

## 4. Information architecture

### Public pages
- Landing page
- Sign in / sign up
- Privacy and terms (before public launch)

### Authenticated application
- Workspace / repository list
- Connect GitHub
- Repository overview
- Codebase chat
- File explorer / file viewer
- Search
- Settings / integrations

MVP navigation should remain small. Do not add empty menu destinations merely to make the product appear larger.

## 5. Core application layout

Desktop workspace:

- **Left navigation:** product identity, workspace navigation, repository switcher, settings.
- **Repository sidebar:** repository name, branch / commit status, file tree and search.
- **Main area:** chat or selected file / analysis view.
- **Context panel (optional):** citations, retrieved files, or relevant repository metadata.

The layout should adapt to narrower screens by collapsing navigation into drawers and prioritizing the main task. Do not force three columns onto mobile.

## 6. Key screens and requirements

### Landing page
- Clear one-sentence value proposition.
- Show the workflow: connect repository → index code → ask with citations.
- Use authentic product screenshots or carefully constructed interface mockups.
- Explain read-only access and data handling accurately.
- One primary CTA; avoid fake testimonials, invented customer logos, and unsupported metrics.

### Authentication
- Simple, accessible forms.
- Explain why GitHub access is requested.
- Show validation errors beside the relevant field.
- Do not expose provider tokens or internal error traces.

### Repository import
- List repository name, owner, visibility, primary language when available, and last update.
- Provide clear selection and import confirmation.
- Explain required access and indexing scope.
- Handle empty GitHub accounts, revoked access, and rate limits.

### Repository overview
- Show repository name, default branch, indexed commit, last indexed time, file count, and indexing status.
- Show next useful actions: ask a question, browse files, search.
- Never display fabricated repository metrics.

### Codebase chat
- Distinguish user messages and assistant responses clearly.
- Support code blocks, inline code, lists, and citations.
- Citations should display file path and line range and open the relevant file.
- Show a compact “Sources used” area where useful.
- Include stop / retry behavior for long requests.
- Empty state should suggest useful example questions based on actual repository metadata, not generic filler.

### File explorer and viewer
- Preserve folder hierarchy and file names.
- Use syntax highlighting where practical.
- Display path, branch, commit, and line numbers.
- Provide a clear empty / unsupported / too-large state.
- Avoid silently truncating file content; indicate when content is partial.

### Indexing states
- `Not indexed`: explain the next action.
- `Queued`: show that work has been accepted.
- `Indexing`: show stage and progress only if progress is real.
- `Ready`: show indexed commit and timestamp.
- `Partial`: show completed and skipped/failed counts.
- `Failed`: provide a human-readable reason and retry action.

## 7. Interaction and content rules

- Use explicit verbs: “Connect GitHub”, “Index repository”, “Ask about this code”.
- Confirm destructive actions and name what will be deleted.
- Keep toast messages short and actionable.
- Use skeletons for known layout regions; do not replace the entire app with a spinner.
- Preserve chat input while a request is running where possible.
- Disable duplicate submissions and communicate why.
- Keyboard focus must be visible. All controls need accessible names.
- Empty states should explain the next useful action.
- Error messages should avoid raw stack traces and secrets.

## 8. Component inventory

Build a small, consistent component library using shadcn/ui primitives where appropriate:

- Button, IconButton, Input, Textarea, Select, DropdownMenu
- Dialog, AlertDialog, Tooltip, Popover, Tabs
- Badge / StatusIndicator, Toast, Skeleton
- Resizable panels, ScrollArea, Command palette
- FileTree, CodeViewer, ChatMessage, Citation, SourceList
- RepositoryCard, RepositoryHeader, IndexingStatus

Do not create bespoke variants for one-off screens unless the interaction genuinely differs.

## 9. Accessibility and responsive behavior

- Target WCAG 2.2 AA contrast for text and controls.
- Support keyboard navigation and logical focus order.
- Do not communicate status using color alone.
- Respect reduced-motion preferences.
- Use semantic landmarks and labels.
- At mobile widths, prioritize repository identity, chat, citations, and file viewing; secondary navigation can collapse.

## 10. Quality bar: what to avoid

- Purple/blue gradient backgrounds on every section.
- Glowing AI orbs, floating particles, glassmorphism everywhere.
- Oversized rounded cards for every item.
- Random icon usage and inconsistent icon stroke weights.
- Fake graphs, fake activity, fake testimonials, or invented user counts.
- “AI-powered” repeated in every heading.
- Generic chatbot layout that ignores repository context.
- Placeholder controls that look functional but do nothing.

A screen is ready when its hierarchy is clear, states are complete, interactions are real, and every visible metric or claim has a data source.
