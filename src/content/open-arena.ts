/** 647 / D66: native integer mm; 647h adjusts the camera and adds the front band. */
export const OPEN_ARENA = {
  "hero": {
    "xMm": 0,
    "zMm": -18000
  },
  "camera": {
    "tiltDeg": 55,
    "fovDeg": 28,
    "distanceMm": 52800,
    "lookAheadMm": 6705
  },
  "front": {
    "minXMm": -80415,
    "maxXMm": 80415,
    "minZMm": -46000,
    "maxZMm": -44500
  },
  "frame": [
    {
      "xMm": -28354,
      "zMm": -44175
    },
    {
      "xMm": 28354,
      "zMm": -44175
    },
    {
      "xMm": 19925,
      "zMm": -11023
    },
    {
      "xMm": -19925,
      "zMm": -11023
    }
  ],
  "play": {
    "shrinkMm": 0,
    "widthMm": 161830,
    "depthMm": 106540,
    "vertices": [
      {
        "xMm": -80915,
        "zMm": -71270
      },
      {
        "xMm": 80915,
        "zMm": -71270
      },
      {
        "xMm": 80915,
        "zMm": 35270
      },
      {
        "xMm": -80915,
        "zMm": 35270
      }
    ],
    "insetMm": 500,
    "inset": [
      {
        "xMm": -80415,
        "zMm": -70770
      },
      {
        "xMm": 80415,
        "zMm": -70770
      },
      {
        "xMm": 80415,
        "zMm": 34770
      },
      {
        "xMm": -80415,
        "zMm": 34770
      }
    ],
    "bounds": {
      "minXMm": -80500,
      "maxXMm": 80500,
      "minZMm": -71000,
      "maxZMm": 35000
    },
    "spawns": {
      "top": [
        {
          "xMm": -80415,
          "zMm": -70770
        },
        {
          "xMm": -62545,
          "zMm": -70770
        },
        {
          "xMm": -44675,
          "zMm": -70770
        },
        {
          "xMm": -26805,
          "zMm": -70770
        },
        {
          "xMm": -8935,
          "zMm": -70770
        },
        {
          "xMm": 8935,
          "zMm": -70770
        },
        {
          "xMm": 26805,
          "zMm": -70770
        },
        {
          "xMm": 44675,
          "zMm": -70770
        },
        {
          "xMm": 62545,
          "zMm": -70770
        },
        {
          "xMm": 80415,
          "zMm": -70770
        }
      ],
      "left": [
        {
          "xMm": -80415,
          "zMm": -53180
        },
        {
          "xMm": -80415,
          "zMm": -35590
        },
        {
          "xMm": -80415,
          "zMm": -18000
        },
        {
          "xMm": -80415,
          "zMm": -410
        },
        {
          "xMm": -80415,
          "zMm": 17180
        },
        {
          "xMm": -80415,
          "zMm": 34770
        }
      ],
      "right": [
        {
          "xMm": 80415,
          "zMm": -53180
        },
        {
          "xMm": 80415,
          "zMm": -35590
        },
        {
          "xMm": 80415,
          "zMm": -18000
        },
        {
          "xMm": 80415,
          "zMm": -410
        },
        {
          "xMm": 80415,
          "zMm": 17180
        },
        {
          "xMm": 80415,
          "zMm": 34770
        }
      ]
    }
  },
  "spawnWeight": {
    "top": 2,
    "left": 1,
    "right": 1
  }
} as const;
