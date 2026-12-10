const names = ['01_upper_school_entrance.png','02_upper_school_hallway.png','03_media_center.png','04_ruth_lilly_science_lab.png','05_art_studio.png','06_ayres_auditorium.png','07_irsay_gym.png','08_athletic_fields.png'];
export class Panorama {
  constructor() { this.images = names.map(name => { const image = new Image(); image.src = `/assets/${name}`; return image; }); }
  draw(ctx, width, height, progress) {
    if (this.images.some(image => !image.complete || !image.naturalWidth)) return false;
    const scale = Math.max(width / 864, height / 272);
    const total = this.images.reduce((sum, image) => sum + image.naturalHeight * scale, 0);
    let y = -Math.max(0, Math.min(1, progress)) * Math.max(0, total - height);
    for (const image of this.images) {
      const panelHeight = image.naturalHeight * scale;
      if (y < height && y + panelHeight > 0) ctx.drawImage(image, (width - image.naturalWidth * scale) / 2, y, image.naturalWidth * scale, panelHeight + .5);
      y += panelHeight;
    }
    return true;
  }
}
