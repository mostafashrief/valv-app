interface Size { width: number; height: number }
export interface Rect { x: number; y: number; width: number; height: number }

/** The guide frame, centred across the screen and a little above the middle. */
export function guideFrame(view: Size, aspect: number): Rect {
  const width = Math.min(view.width - 32, view.height * 0.42 * aspect);
  const height = width / aspect;
  return { x: (view.width - width) / 2, y: Math.max(0, view.height * 0.45 - height / 2), width, height };
}

/**
 * Where the guide frame falls on the photo. The preview fills the screen ("cover"), so the photo
 * is wider or taller than what was visible. A small margin forgives a card slightly outside.
 * Returns null when the photo came out sideways: then the whole photo is safer than a wrong cut.
 */
export function cropToFrame(photo: Size, view: Size, frame: Rect, margin = 0.06): { originX: number; originY: number; width: number; height: number } | null {
  if ((photo.width > photo.height) !== (view.width > view.height)) return null;
  const scale = Math.max(view.width / photo.width, view.height / photo.height);
  const offX = (photo.width * scale - view.width) / 2;
  const offY = (photo.height * scale - view.height) / 2;
  const mx = frame.width * margin, my = frame.height * margin;
  const x0 = Math.max(0, (frame.x - mx + offX) / scale), y0 = Math.max(0, (frame.y - my + offY) / scale);
  const x1 = Math.min(photo.width, (frame.x + frame.width + mx + offX) / scale);
  const y1 = Math.min(photo.height, (frame.y + frame.height + my + offY) / scale);
  return { originX: Math.round(x0), originY: Math.round(y0), width: Math.floor(x1 - Math.round(x0)), height: Math.floor(y1 - Math.round(y0)) };
}
