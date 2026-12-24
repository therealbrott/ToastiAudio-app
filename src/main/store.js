import fs from 'node:fs';
import path from 'node:path';

// Small JSON file with debounced, atomic writes.
export class JsonFile {
  constructor(file, fallback) {
    this.file = file;
    this.timer = null;
    this.data = fallback;
    try {
      this.data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      // Keep an unreadable file instead of silently overwriting it.
      if (e.code !== 'ENOENT') try { fs.copyFileSync(file, file + '.broken'); } catch {}
    }
  }
  set(data) { this.data = data; this.save(); }
  save() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 400);
  }
  flush() {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = null;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.data));
    fs.renameSync(this.file + '.tmp', this.file);
  }
}
