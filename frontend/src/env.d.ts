interface ImportMetaEnv {
  /** Base URL of the backend API. Empty string = same origin. */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
