/** Whether people use a finger, so that nothing asks them to drop, to click or to press a key. */
export const hasFinger = matchMedia("(pointer: coarse)").matches;
