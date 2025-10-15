import { registerPlugin } from '@capacitor/core';

import type { CapacitorFileDownloaderPlugin } from './definitions';

const CapacitorFileDownloader = registerPlugin<CapacitorFileDownloaderPlugin>(
  'CapacitorFileDownloader',
  {
    web: () => import('./web').then(m => new m.CapacitorFileDownloaderWeb()),
  },
);

export * from './definitions';
export { CapacitorFileDownloader };

// Export wrapper and hooks for convenience
export { FileDownloaderWrapper, fileDownloader } from './wrapper';
export { useFileDownloader, useDownload } from './react-hook';
export type { DownloadState } from './react-hook';

