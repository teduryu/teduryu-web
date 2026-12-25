export const rand = (min: number, max: number): number => min + Math.random() * (max - min);

/** 雪片の形の番号 */
export const randomLook = (): number => Math.floor(Math.random() * 1000);
