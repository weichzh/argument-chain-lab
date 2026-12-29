export const dialoguePaths = [
  'M4 40C4 17 21 2 45 2c15 0 26 6 32 15C64 20 54 29 51 42l-7 10c-2 3-1 6 3 6h5v7c0 5 3 8 9 8h3c-7 4-14 6-23 6l-18 9 2-14C12 68 4 56 4 40Z',
  'M120 50c0 23-17 38-41 38-15 0-26-6-32-15 13-3 23-12 26-25l7-10c2-3 1-6-3-6h-5v-7c0-5-3-8-9-8h-3c7-4 14-6 23-6l18-9-2 14c13 6 21 18 21 34Z',
];

export const dialogueContours = Array.from({ length: 18 }, (_, index) => {
  const t = (index + 1) / 18;
  return [1 - 0.57 * t, 0, 0, 1 - 0.48 * t, -62 - 45 * t, -45 + 22 * t];
});
