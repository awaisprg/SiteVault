# SiteVault - Website Downloader & Offline Studio

A full-featured website archiver that deep-crawls any domain, downloads all assets (HTML, stylesheets, scripts, images, fonts), rewrites relative links for complete offline browsing, and packages everything into an organized ZIP archive with a sandboxed live preview, asset inspector, and code viewer.

> [!IMPORTANT]
> **Summary of User-Confirmed Specifications & Critical Choices:**
> - **Crawl Depth & Domain Scope**: Deep multi-level crawling across the target domain (configurable from 1 to 5 levels with safety limits up to 100 pages per crawl to prevent runaway downloads).
> - **Delivery & Packaging**: Clean ZIP archive containing the root `index.html`, subpage HTML files, and categorized asset folders (`/css`, `/js`, `/images`, `/fonts`) with relative URL rewriting for true offline operation.
> - **Built-in Inspection & Preview**: Sandboxed offline browser preview in an isolated iframe, asset inspector data grid with MIME types and byte sizes, and syntax-highlighted source code viewer.
> - **CORS & Fetching Mechanism**: Express backend proxy service (`/api/proxy` and `/api/crawl`) to bypass browser CORS restrictions and reliably stream server-side asset downloads.

---

### 1. Overview & Core Concept

- **What It Does**: Users enter any public website URL, select crawl depth (single page, 2 levels, or full domain sweep) and asset filters, and initiate an automated crawl. The app fetches pages and assets, rewrites document hyperlinks to offline relative paths, tracks crawl progress in real time, and allows the user to inspect every asset, preview the offline site in a secure sandbox, view raw HTML/CSS/JS code, and download the entire site as a ready-to-use ZIP file.
- **Target Audience / Persona**: Web developers, archivists, designers seeking offline reference, students, penetration testers, and offline content preservers who need to capture complete web pages without external dependencies.
- **Key Value**: Eliminates CORS barriers and broken offline assets by bundling internal pages and dependencies into a fully working, self-contained offline archive with immediate in-browser verification before downloading.

---

### 2. User Experience & Visual Design

#### Key User Flows
1. **Target Input & Configuration**: User enters a target URL (with quick pre-tested demo examples for instant testing like Tailwind docs sample or static blog), configures crawl depth (1 to 5 levels), page limits, and asset inclusion toggles (images, styles, scripts, fonts).
2. **Real-Time Crawling & Discovery**: Live crawl monitor displays discovered pages, queued links, downloaded bytes, HTTP response codes, and active download tasks with immediate pause/resume/stop controls.
3. **Multi-Tab Inspection Studio**:
   - **Live Sandbox Preview**: Sandboxed `<iframe>` loaded with rewritten offline HTML blob URLs, allowing users to navigate between downloaded pages without leaving the app. Includes viewport size controls (Desktop, Tablet, Mobile) and dark/light frame styling.
   - **Asset Inspector**: Dense data grid displaying all harvested assets with columns for file path, category badge, HTTP status, content type, transfer size, and direct preview/download actions.
   - **Code Viewer**: Tabbed source code viewer displaying HTML, CSS, and JS files with line numbers, code copy, and quick search.
4. **ZIP Generation & Export**: Single-click archive generation powered by JSZip, bundling all crawled documents, rewritten assets, and a generated `README.txt` offline guide into a timestamped `.zip` file.

#### Visual Identity & Theme
- **Aesthetic Direction**: High-density engineering console with clean dark slate surfaces, subtle hairline borders, and refined utilitarian typography inspired by modern developer developer consoles (Vercel, Cloudflare, Linear).
- **Color Palette**:
  - Dominant Canvas: Neutral Deep Slate (`#0B0F19`) and Structural Card Surface (`#111827`)
  - Subtle Borders: Hairline slate edges (`border-slate-800/80`)
  - Accent Color: Emerald / Teal highlight (`#10B981` / `#14B8A6`) for primary download actions and verified status
  - Status Indicators: Emerald (200 OK), Amber (redirect / slow), Crimson (failed fetch / 404), Indigo (script/stylesheet assets)
- **Typography & Hierarchy**:
  - Display & Headings: `Plus Jakarta Sans` for titles and section navigation
  - Body & Microcopy: `DM Sans` (13px–15px) for clear scannability
  - Telemetry & Data Grid: Monospace tabular numerals (`font-mono tabular-nums`, `JetBrains Mono`) for file sizes, HTTP statuses, and line counts
- **Anti-Slop Discipline**: No decorative pulsing dots or floating cards. Unboxed metadata tags separated by `·`, single-line button controls, and single-elevation container geometry.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Server-Side Proxy vs Client-Only Scraping**
  - *Chosen Approach*: Implement an Express backend proxy (`/api/proxy` and `/api/crawl`) integrated directly within the Vite dev server and Node runtime.
  - *Why*: Browsers strictly prohibit cross-origin requests (`CORS`) to arbitrary websites. Attempting client-only `fetch()` results in silent failures for 99% of web targets. The server proxy fetches any public web URL, preserves original MIME types, handles redirects, and streams responses to the client.
  - *Alternatives Considered*: Public third-party CORS proxies (unreliable, rate-limited, and privacy risks) were rejected.
- **Decision 2: Offline Relative Link Rewriting**
  - *Chosen Approach*: Server/client link rewriter that converts absolute domain links (`href="https://example.com/about"`) into relative local paths (`href="about.html"` or `./about/index.html`) and normalizes `src` attributes for images, scripts, and stylesheets into local `./assets/...` folders.
  - *Why*: Ensures the downloaded ZIP operates seamlessly when double-clicked from Finder/Windows Explorer without a web server.
  - *Alternatives Considered*: Keeping absolute URLs (breaks when offline or disconnected).
- **Decision 3: Multi-View Inspection Studio**
  - *Chosen Approach*: Three dedicated tabs (Preview, Assets, Code) with instant switching and synchronized state.
  - *Why*: Gives users full confidence in what was captured before downloading, allowing them to verify visual fidelity, inspect asset weight, and audit HTML/JS source code.

---

### 4. Technical Architecture & Data Strategy

```
┌────────────────────────────────────────────────────────────────────────┐
│                        User Interface (React 19)                       │
├──────────────────┬─────────────────────────────┬───────────────────────┤
│ URL Input Bar    │   Crawl Control Toolbar     │   ZIP Export Action   │
│ & Depth Selector │   (Start / Pause / Cancel)  │   & Summary Stats     │
└────────┬─────────┴──────────────┬──────────────┴───────────┬───────────┘
         │                        │                          │
         ▼                        ▼                          ▼
┌────────────────────────────────────────────────────────────────────────┐
│              Crawling & Asset Orchestrator (Client State)              │
│  - URL Queue & Visited Set (Domain Boundary Check)                     │
│  - Asset Repository (Blobs, MIME types, relative path map)             │
│  - Link Rewriter Engine (DOM/Regex HTML & CSS URL resolution)          │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  │
         ┌────────────────────────┼────────────────────────┐
         ▼                        ▼                        ▼
┌──────────────────┐    ┌──────────────────┐     ┌──────────────────────┐
│ Sandboxed Preview│    │ Asset Inspector  │     │ Source Code Viewer   │
│ Iframe (Blob URL)│    │ Data Grid & Filter│    │ Syntax & Line Numbers│
└──────────────────┘    └──────────────────┘     └──────────────────────┘
                                  │
                                  ▼
┌────────────────────────────────────────────────────────────────────────┐
│             Backend Proxy & Scraping Service (Node/Express)            │
│  - GET /api/proxy?url=... : Streams raw asset buffers & headers        │
│  - POST /api/crawl-page   : Fetches, extracts linked tags & sub-pages │
│  - User-Agent spoofing & redirect resolution                           │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  │
                                  ▼
                         Target Public Website
```

#### Core Data Entities & Types
- `CrawledPage`: `{ id, url, path, title, status, sizeBytes, html, links: string[], depth }`
- `CrawledAsset`: `{ id, url, relativePath, category ('html' | 'css' | 'js' | 'image' | 'font' | 'media' | 'other'), sizeBytes, mimeType, blobUrl, dataBase64 }`
- `CrawlConfig`: `{ rootUrl, maxDepth, maxPages, includeImages, includeStyles, includeScripts, includeFonts }`
- `CrawlProgress`: `{ status: 'idle' | 'crawling' | 'paused' | 'completed' | 'error', pagesCrawled, assetsDownloaded, totalBytes, currentUrl, errorLog: string[] }`

#### Interactive Component & State Mapping
- `CrawlHeroBar`: Validates input URL, enforces protocol (`https://`), displays depth slider (1–5) and asset category toggles.
- `CrawlTelemetry`: Real-time stats row showing elapsed time, discovered URLs, downloaded assets, transfer size in MB, and progress bar with cancellation handler.
- `StudioTabs`: Segmented switcher between "Live Preview", "Asset Grid", "Code Inspector", and "Crawl Log".
- `PreviewPanel`: Sandboxed iframe with security attributes (`sandbox="allow-scripts allow-same-origin"`), responsive viewport switcher (Desktop / Tablet / Mobile), and address bar displaying simulated local file paths.
- `AssetGrid`: Searchable and filterable data table with category filters, sort by size/path/type, and quick preview modals.
- `CodeViewer`: File selector sidebar with source viewer, syntax coloring, line numbers, and file copy action.
- `ExportEngine`: Packages all in-memory assets using JSZip into a hierarchical ZIP folder structure with `index.html` at root and triggers browser download.
