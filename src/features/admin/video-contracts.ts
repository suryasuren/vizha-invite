export const VIDEO_PART = 3 * 1024 * 1024;
export const VIDEO_LIMIT = 2 * 1024 ** 3;
export type VideoField = {
  id: string;
  label: string;
  group: string;
  type: string;
  sample: string;
  value: string;
  required: boolean;
};
export type VideoLayer = {
  id: string;
  field: string;
  start: number;
  resolved: string;
  replacement: string | null;
  override: boolean;
};
export type VideoMeta = {
  fps: number;
  frames: number;
  revision: number;
  fields: VideoField[];
  layers: VideoLayer[];
};
export type VideoDraft = {
  id: string;
  code: string | null;
  title: string;
  price: number;
  state: string;
  own: boolean;
  error: string | null;
  proof: string | null;
  publication: string | null;
  category: string | null;
  published: boolean;
  clipStart: number | null;
  clipDuration: number | null;
  clipPending: boolean;
  placements: number;
  revision: number | null;
  count: number;
  updated: string;
};
export type VideoResult = { id: string; parts: number[] };
