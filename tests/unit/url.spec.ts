import { describe, expect, it } from 'vitest';
import { getYouTubeTimestamp } from '../../src/helpers/url';

describe('getYouTubeTimestamp', () => {
  it.each([
    ['https://youtu.be/video?t=927', 927],
    ['https://www.youtube.com/watch?v=video&t=1h2m3s', 3723],
    ['https://www.youtube.com/embed/video?start=30', 30],
    ['https://youtu.be/video?t=0', undefined],
    ['https://youtu.be/video?t=1.5', undefined],
    ['https://youtube.com.example.org/watch?t=30', undefined],
    ['invalid URL', undefined],
  ])('reads an optional timestamp from %s', (url, expected) => {
    expect(getYouTubeTimestamp(url)).toBe(expected);
  });
});
