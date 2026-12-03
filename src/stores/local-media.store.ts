import { create } from 'zustand';

interface LocalMediaState {
  videoUrls: Record<string, string>;
  registerVideoFile: (videoId: string, file: File) => string;
  releaseVideoUrl: (videoId: string) => void;
}

export const useLocalMediaStore = create<LocalMediaState>((set, get) => ({
  videoUrls: {},
  registerVideoFile: (videoId, file) => {
    const existing = get().videoUrls[videoId];
    if (existing) {
      URL.revokeObjectURL(existing);
    }
    const url = URL.createObjectURL(file);
    set((state) => ({
      videoUrls: {
        ...state.videoUrls,
        [videoId]: url,
      },
    }));
    return url;
  },
  releaseVideoUrl: (videoId) => {
    const existing = get().videoUrls[videoId];
    if (existing) {
      URL.revokeObjectURL(existing);
    }
    set((state) => {
      const next = { ...state.videoUrls };
      delete next[videoId];
      return { videoUrls: next };
    });
  },
}));
