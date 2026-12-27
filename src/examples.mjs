// SPDX-License-Identifier: Apache-2.0
// Synthetic counts of objects. No real participants, customers or records.
export const examples = [
  {
    id:'bridge',k:3, rows:['North','East','South','West'],cols:['Paper','Glass','Wood','Clay'],
    values:[[8,7,6,4],[5,9,2,7],[8,4,6,7],[5,8,9,3]],
    mask:['xx..','xxp.','..xx','..xx']
  },
  {
    id:'zero',k:3, rows:['North','East','South'],cols:['Paper','Glass','Wood'],
    values:[[2,0,6],[7,3,4],[3,5,0]],
    mask:['px.','.xx','x.x']
  },
  {
    id:'pair',k:4, rows:['North','East','South'],cols:['Paper','Glass','Wood'],
    values:[[3,5,9],[7,6,9],[8,5,9]],
    mask:['p..','.p.','..x']
  },
  {
    id:'tiny',k:3, rows:['North','East','South'],cols:['Paper','Glass','Wood'],
    values:[[1,0,0],[5,7,8],[2,4,6]],
    mask:['pxx','xxx','xxx']
  }
];
