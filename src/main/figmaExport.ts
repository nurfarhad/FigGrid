export async function exportSelectionToSvg(node: SceneNode): Promise<string> {
  if (!('exportAsync' in node)) {
    throw new Error('Selected node cannot be exported as SVG.');
  }

  const bytes = await node.exportAsync({ format: 'SVG' });
  return decodeUtf8(bytes);
}

function decodeUtf8(bytes: Uint8Array): string {
  const chunks: string[] = [];
  let units: number[] = [];

  const flush = () => {
    if (units.length === 0) return;
    chunks.push(String.fromCharCode(...units));
    units = [];
  };

  const pushCodePoint = (codePoint: number) => {
    if (codePoint <= 0xffff) {
      units.push(codePoint);
    } else {
      const adjusted = codePoint - 0x10000;
      units.push(0xd800 + (adjusted >> 10), 0xdc00 + (adjusted & 0x3ff));
    }

    if (units.length >= 8192) flush();
  };

  for (let index = 0; index < bytes.length; index += 1) {
    const first = bytes[index];

    if (first < 0x80) {
      pushCodePoint(first);
    } else if ((first & 0xe0) === 0xc0 && index + 1 < bytes.length) {
      const second = bytes[++index];
      pushCodePoint(((first & 0x1f) << 6) | (second & 0x3f));
    } else if ((first & 0xf0) === 0xe0 && index + 2 < bytes.length) {
      const second = bytes[++index];
      const third = bytes[++index];
      pushCodePoint(((first & 0x0f) << 12) | ((second & 0x3f) << 6) | (third & 0x3f));
    } else if ((first & 0xf8) === 0xf0 && index + 3 < bytes.length) {
      const second = bytes[++index];
      const third = bytes[++index];
      const fourth = bytes[++index];
      pushCodePoint(
        ((first & 0x07) << 18) |
          ((second & 0x3f) << 12) |
          ((third & 0x3f) << 6) |
          (fourth & 0x3f)
      );
    } else {
      pushCodePoint(0xfffd);
    }
  }

  flush();
  return chunks.join('');
}
