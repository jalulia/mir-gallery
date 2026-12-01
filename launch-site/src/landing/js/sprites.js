/* The inhabitants of the clearing, as 12 x 12 pixel sprites in one atlas.
   The first two are the mark itself: its head, on legs. */
(function () {
  const LI = (window.LI = window.LI || {});
  const S = 12, COLS = 8, ROWS = 3;

  const PAL = {
    k: [20, 20, 24], w: [244, 244, 242], c: [250, 250, 247], r: [232, 60, 48], o: [245, 140, 40],
    y: [246, 239, 34], p: [255, 122, 191], v: [122, 92, 255], b: [40, 80, 220], g: [40, 120, 60],
    l: [182, 230, 84], n: [120, 72, 30], s: [240, 190, 150], t: [60, 170, 150],
  };

  /* index -> twelve rows. A dot is empty. Rows are padded or cut to twelve. */
  const ART = {
    0: [ // the mark, walking
      '...kkkkkk...', '..kcckcckk..', '.kckcckcckk.', '.kkkkkkkkkk.', 'kkcccccccckk', 'kkckkcckkckk',
      'kkckccckcckk', 'kkccckkccckk', '.kkcccccckk.', '..kkkkkkkk..', '...k....k...', '..kk....kk..'],
    1: [
      '...kkkkkk...', '..kcckcckk..', '.kckcckcckk.', '.kkkkkkkkkk.', 'kkcccccccckk', 'kkckkcckkckk',
      'kkckccckcckk', 'kkccckkccckk', '.kkcccccckk.', '..kkkkkkkk..', '....k..k....', '...kk..kk...'],
    2: [ // a walker in a pointed hat
      '.....r......', '....rrr.....', '...rrrrr....', '....sss.....', '....sks.....', '...vvvvv....',
      '..svvvvvs...', '...vvvvv....', '...vvvvv....', '...bb.bb....', '...bb.bb....', '...kk.kk....'],
    3: [
      '.....r......', '....rrr.....', '...rrrrr....', '....sss.....', '....sks.....', '...vvvvv....',
      '..svvvvvs...', '...vvvvv....', '...vvvvv....', '..bb...bb...', '..bb...bb...', '.kk.....kk..'],
    4: [ // a bird, wings up
      '............', '............', '.k........k.', '.wk......kw.', '..ww....ww..', '...wwwwww...',
      '....wwwwo...', '.....ww.....', '............', '............', '............', '............'],
    5: [ // wings down
      '............', '............', '............', '............', '....wwww....', '..wwwwwwo...',
      '.ww..ww..w..', '.k...ww...k.', '............', '............', '............', '............'],
    6: [ // a black dog
      '............', '............', '............', '............', '.........k.k', '.k.......kkk',
      '.k..kkkkkkkk', '..kkkkkkkkk.', '..kkkkkkkk..', '..kkkkkkkk..', '..k.k..k.k..', '..k.k..k.k..'],
    7: [ // a duck
      '............', '............', '............', '............', '............', '.....ww.....',
      '....wkwoo...', '....www.....', '.wwwwwww....', '.wwwwwwww...', '..wwwwww....', '............'],
    8: [ // a rower
      '............', '............', '.....r......', '....rrr.....', '....sss.....', '....vvv..n..',
      '...svvvsn...', '....vvvn....', 'ooooooooooo.', '.ooooooooo..', '..ooooooo...', '............'],
    9: [ // an egg on legs
      '............', '....www.....', '...wwwww....', '..wwwwwww...', '..wwkwkww...', '..wwwwwww...',
      '..wwkkwww...', '..wkwwkww...', '...wwwww....', '....www.....', '...k...k....', '..kk...kk...'],
    10: [ // a fish on legs
      '............', '............', '............', '...tttt.....', '..tttttt..t.', '.ttwktttttt.',
      '.tttttttttt.', '..tttttt..t.', '...tttt.....', '...k..k.....', '...k..k.....', '..kk.kk.....'],
    11: [ // a strawberry with a door
      '....gggg....', '...gggggg...', '..rrrgrrrr..', '.rryrrrryrr.', '.rrrryrrrrr.', '.ryrrrrryrr.',
      '.rrrrkkrrrr.', '..rrykkrry..', '..rrrkkrrr..', '...rrkkrr...', '....rrrr....', '.....rr.....'],
    12: [ // a pennant
      '..k.........', '..kpppppp...', '..kppppppp..', '..kpppppp...', '..kpppp.....', '..k.........',
      '..k.........', '..k.........', '..k.........', '..k.........', '..k.........', '.kkk........'],
    13: [ // a ladder to nowhere
      '...n....n...', '...nnnnnn...', '...n....n...', '...nnnnnn...', '...n....n...', '...nnnnnn...',
      '...n....n...', '...nnnnnn...', '...n....n...', '...nnnnnn...', '...n....n...', '...n....n...'],
    14: [ // three discs, stacked
      '.....pp.....', '....pppp....', '....prpp....', '.....pp.....', '....yyyy....', '...yyyyyy...',
      '...yyryyy...', '....yyyy....', '...bbbbbb...', '..bbbbbbbb..', '..bbbrbbbb..', '...bbbbbb...'],
    15: [ // an owl
      '............', '...n....n...', '...nnnnnn...', '..nnnnnnnn..', '..nwwnnwwn..', '..nwknnkwn..',
      '..nnnoonnn..', '..nnnnnnnn..', '..nwnwnwnn..', '..nnwnwnnn..', '...nnnnnn...', '...o....o...'],
    16: [ // a figure under a funnel
      '....ww......', '....ww......', '...wwww.....', '..wwwwww....', '...ssss.....', '...sksk.....',
      '..bbbbbb....', '.sbbbbbbs...', '..bbbbbb....', '..bbbbbb....', '..bbbbbb....', '..kk..kk....'],
    17: [ // a mushroom house
      '....rrrr....', '..rrwrrrrr..', '.rrrrrrwrrr.', '.rwrrrrrrrr.', '.rrrrwrrrwr.', '..rrrrrrrr..',
      '....cccc....', '....cccc....', '....ckkc....', '....ckkc....', '....ckkc....', '............'],
    18: [ // a balloon
      '....oooo....', '...opopop...', '..opopopop..', '..opopopop..', '..opopopop..', '...opopop...',
      '....opop....', '.....kk.....', '....k..k....', '.....nn.....', '.....nn.....', '............'],
    19: [ // Mir's robot, sitting, legs out
      '.....r......', '.....k......', '.kkkkkkkkk..', '.kyyyyyyyk..', '.kykyyykyk..', '.kyykkkyyk..',
      '.kkkkkkkkk..', '...kcccck...', '.cckcyyckcc.', '...kcccck...', '...kcccccccr', '...kkkkkkkkr'],
  };

  LI.buildSprites = function () {
    const W = S * COLS, H = S * ROWS, data = new Uint8Array(W * H * 4);
    const put = (idx, x, y, rgb) => {
      const o = ((Math.floor(idx / COLS) * S + y) * W + (idx % COLS) * S + x) * 4;
      data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2]; data[o + 3] = 255;
    };
    for (const k of Object.keys(ART)) {
      ART[k].forEach((row, y) => {
        const r = (row + '............').slice(0, S);
        for (let x = 0; x < S; x++) if (PAL[r[x]]) put(+k, x, y, PAL[r[x]]);
      });
    }
    return { W, H, data };
  };
})();
