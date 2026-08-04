import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const appSource = readFileSync('src/ui/App.tsx', 'utf8');
const mainSource = readFileSync('src/main/code.ts', 'utf8');
const styles = readFileSync('src/ui/styles.css', 'utf8');

describe('plugin panel layout contract', () => {
  it('uses a stable panel size without tab-dependent resize messages', () => {
    expect(mainSource).toContain('width: 380, height: 560');
    expect(mainSource).not.toContain('figma.ui.resize');
    expect(appSource).not.toContain('ResizeObserver');
    expect(appSource).not.toContain("type: 'resize-ui'");
  });

  it('keeps content scrollable and the action footer outside the scroll area', () => {
    expect(styles).toMatch(/\.appShell\s*\{[^}]*height:\s*100%[^}]*overflow:\s*hidden/s);
    expect(styles).toMatch(/\.scrollArea\s*\{[^}]*flex:\s*1 1 auto[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/s);
    expect(styles).toMatch(/\.actionBar\s*\{[^}]*flex:\s*0 0 auto/s);
  });

  it('keeps the creator LinkedIn link in the top toolbar', () => {
    expect(appSource).toContain('https://www.linkedin.com/in/nurfarhad/');
    expect(appSource).toContain('<Icon name="linkedin" />');
  });
});
