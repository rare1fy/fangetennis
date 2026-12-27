// Joint and eyelid landmarks in local (620 x 845) illustration coordinates.
// Lids: left/right extents, upper edge at each end, arch and lower depth.
type Lid = [number, number, number, number, number, number];
type Rig = {
  neck: number[];
  grip: number[];
  free: number[];
  eyes: [Lid, Lid];
  skin: number[];
  lash: number[];
  period: number;
  hair: number;
};
export const rigs: Rig[] = [
  {
    neck: [303, 329],
    grip: [510, 270],
    free: [0, 0],
    period: 2.86,
    hair: 1.25,
    eyes: [
      [237, 294, 285, 283, -1, 9],
      [316, 362, 277, 260, 0, 9],
    ],
    skin: [255, 164, 111],
    lash: [62, 25, 23],
  },
  {
    neck: [373, 279],
    grip: [198, 344],
    free: [495, 359],
    period: 2.65,
    hair: 0.24,
    eyes: [
      [318, 368, 190, 211, -3, 34],
      [388, 438, 215, 203, -4, 32],
    ],
    skin: [193, 110, 70],
    lash: [51, 21, 20],
  },
  {
    neck: [334, 294],
    grip: [163, 351],
    free: [472, 354],
    period: 2.97,
    hair: 1.02,
    eyes: [
      [271, 317, 201, 221, -10, 25],
      [342, 400, 224, 211, -9, 24],
    ],
    skin: [255, 171, 128],
    lash: [42, 21, 39],
  },
  {
    neck: [344, 310],
    grip: [250, 406],
    free: [442, 382],
    period: 2.72,
    hair: 1.75,
    eyes: [
      [294, 348, 210, 238, -9, 36],
      [369, 416, 239, 220, -9, 34],
    ],
    skin: [255, 185, 132],
    lash: [53, 33, 19],
  },
  {
    neck: [323, 311],
    grip: [179, 384],
    free: [411, 357],
    period: 2.94,
    hair: 1.12,
    eyes: [
      [276, 321, 233, 250, -3, 21],
      [345, 388, 256, 249, -3, 21],
    ],
    skin: [194, 119, 169],
    lash: [88, 44, 118],
  },
  {
    neck: [282, 317],
    grip: [139, 388],
    free: [420, 370],
    period: 2.81,
    hair: 1.3,
    eyes: [
      [216, 260, 222, 248, -1, 24],
      [278, 331, 251, 250, -3, 28],
    ],
    skin: [194, 107, 57],
    lash: [62, 29, 13],
  },
];

