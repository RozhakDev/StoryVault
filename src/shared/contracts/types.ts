export interface StoryMediaItem {
  url: string;
  type: 'image' | 'video';
  width: number;
  height: number;
  ext: string;
  id: string;
  duration?: number;
}

export interface StoryEntry {
  id: string;
  username: string;
  takenAt: number;
  items: StoryMediaItem[];
}

export interface DownloadTask {
  url: string;
  filename: string;
  saveAs?: boolean;
}
