// Chooses the picture size from the frame times: down quickly when frames come late, up again only after a long
// smooth stretch, and ever more rarely to a size that has already proved too slow. Size 0 is the largest.
export function createPace(sizes, start = 1) {
  let q = start, slow = 0, good = 0; const wait = Array(sizes).fill(9);       // smooth seconds needed before trying each size
  return {
    get q() { return q; },
    /** Takes one frame time in ms. True when the size has changed. */
    frame(ms) {
      slow = ms > 21 ? slow + 1 : Math.max(0, slow - .06); good = ms < 17.6 ? good + 1 : Math.max(0, good - 3);
      if (slow > 24 && q < sizes - 1) { wait[q] = Math.min(600, wait[q] * 5); q++; slow = good = 0; return true; }
      if (q > 0 && good > 60 * wait[q - 1]) { q--; slow = good = 0; return true; } return false;
    },
  };
}
